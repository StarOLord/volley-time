import { createPublicKey, verify, type JsonWebKey, type KeyObject } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { CONFIG, type AppConfig } from '../../config/config';

/* Второй фактор админа — Cloudflare Access (deploy/README.md → «Админка за Cloudflare Access»).
   Cloudflare пускает на /admin и /api/v1/admin только после входа по политике Access и кладёт подписанный JWT
   в заголовок Cf-Access-Jwt-Assertion (на защищённых путях) и в cookie CF_Authorization (на весь домен).
   Здесь JWT проверяется по ключам команды — без этого origin можно было бы позвать в обход Cloudflare.
   CF_ACCESS_TEAM_DOMAIN не задан (локально, тесты) — проверка выключена, права админа — только is_admin. */

const HEADER = 'cf-access-jwt-assertion';
const COOKIE = 'CF_Authorization';
const KEYS_TTL_MS = 3600_000;
/** Неизвестный kid (Cloudflare сменил ключ) — перечитать ключи не чаще раза в минуту. */
const REFETCH_MIN_MS = 60_000;
const SKEW_S = 60;

export interface AccessIdentity {
  email: string | null;
}

@Injectable()
export class AccessService {
  private readonly log = new Logger('Access');
  private keys = new Map<string, KeyObject>();
  private keysAt = 0;
  private loading?: Promise<void>;

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  get enabled() {
    return this.config.accessTeamDomain !== null;
  }

  /** Валидный JWT Access из запроса → кто вошёл; нет или не прошёл проверку → null. */
  async identify(req: FastifyRequest): Promise<AccessIdentity | null> {
    const raw = req.headers[HEADER];
    const token = (Array.isArray(raw) ? raw[0] : raw) || req.cookies?.[COOKIE];
    if (!token) return null;
    try {
      return await this.verifyToken(token);
    } catch (e) {
      this.log.warn(`Access JWT отклонён: ${(e as Error).message}`);
      return null;
    }
  }

  async verifyToken(token: string): Promise<AccessIdentity> {
    const team = this.config.accessTeamDomain;
    if (!team) throw new Error('Access выключен');
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('не JWT');
    const [h, p, s] = parts;
    const header = json(h);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error(`alg ${String(header.alg)}`);
    const key = await this.key(header.kid);
    if (!key) throw new Error(`неизвестный kid ${header.kid}`);
    if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))) throw new Error('подпись');

    const claims = json(p);
    const now = Math.floor(Date.now() / 1000);
    if (typeof claims.exp !== 'number' || claims.exp + SKEW_S < now) throw new Error('истёк');
    if (typeof claims.nbf === 'number' && claims.nbf - SKEW_S > now) throw new Error('ещё не действует');
    if (claims.iss !== `https://${team}`) throw new Error(`iss ${String(claims.iss)}`);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.some(a => this.config.accessAud.includes(a as string))) throw new Error('aud');
    return { email: typeof claims.email === 'string' ? claims.email : null };
  }

  private async key(kid: string): Promise<KeyObject | undefined> {
    const age = Date.now() - this.keysAt;
    if (age > KEYS_TTL_MS || (!this.keys.has(kid) && age > REFETCH_MIN_MS)) {
      this.loading ??= this.load().finally(() => (this.loading = undefined));
      await this.loading;
    }
    return this.keys.get(kid);
  }

  private async load() {
    try {
      await this.fetchKeys();
    } catch (e) {
      // Cloudflare недоступен — старые ключи остаются, повтор не раньше чем через минуту
      this.keysAt = Date.now() - KEYS_TTL_MS + REFETCH_MIN_MS;
      throw e;
    }
  }

  private async fetchKeys() {
    const res = await fetch(`https://${this.config.accessTeamDomain}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`ключи Access: HTTP ${res.status}`);
    const body = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
    const keys = new Map<string, KeyObject>();
    for (const jwk of body.keys ?? []) if (jwk.kid) keys.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }));
    this.keys = keys;
    this.keysAt = Date.now();
  }
}

function json(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
}
