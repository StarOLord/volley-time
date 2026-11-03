import fastifyCookie from '@fastify/cookie';
import fastifyHelmet from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import IORedis from 'ioredis';
import { httpDuration } from './modules/metrics/metrics';
import { AppError } from './shared/errors';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { ApiModule } from './app.module';
import { loadConfig, type AppConfig } from './config/config';

export const API_PREFIX = 'api/v1';

export async function createApiApp(config: AppConfig = loadConfig(), opts: { logger?: boolean } = {}) {
  const app = await NestFactory.create<NestFastifyApplication>(
    ApiModule.forRoot(config),
    new FastifyAdapter({ trustProxy: true, bodyLimit: 1_000_000 }),
    { bufferLogs: true, bodyParser: false, logger: opts.logger === false ? false : undefined },
  );
  if (opts.logger !== false) app.useLogger(app.get(Logger));
  await app.register(fastifyCookie);
  // Пустое тело с Content-Type: application/json — норма для действий (approve, join): не 400
  const fastify = app.getHttpAdapter().getInstance();
  // Свой JSON-парсер вместо парсера Nest (bodyParser: false)
  fastify.removeContentTypeParser('application/json');
  fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    // Сырое тело — для проверки подписи webhook-ов (подпись считается по байтам, не по JSON)
    (req as unknown as { rawBody?: string }).rawBody = body as string;
    if (!body) return done(null, undefined);
    try {
      done(null, JSON.parse(body as string));
    } catch (e) {
      (e as { statusCode?: number }).statusCode = 400;
      done(e as Error, undefined);
    }
  });
  // Файлы ответов поддержки (POST /admin/support/threads/:id/files) — сырым телом, до 10 МБ
  fastify.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: 10 * 1024 * 1024 + 1 }, (_req, body, done) => done(null, body));
  // Заголовки безопасности: API отдаёт только JSON / файлы — CSP запрещает всё (Swagger UI — только не в production)
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: config.isProd ? { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } : false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
  // Rate limit по IP, счётчики в Redis (несколько экземпляров api). Вход — строже; webhook-и и health — без лимита
  if (config.NODE_ENV !== 'test') {
    await app.register(fastifyRateLimit, {
      redis: new IORedis(config.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false }),
      nameSpace: 'rl:',
      timeWindow: '1 minute',
      max: (req: { url: string }) => (req.url.startsWith(`/${API_PREFIX}/auth/`) ? config.RATE_LIMIT_AUTH : config.RATE_LIMIT),
      allowList: (req: { url: string }) => req.url.startsWith(`/${API_PREFIX}/payments/webhooks/`) || req.url === '/health' || req.url === '/metrics',
      // Redis недоступен — не роняем API
      skipOnError: true,
      // Ошибку плагина ловит фильтр Nest — отдаём AppError, чтобы ответ был 429 в общем формате
      errorResponseBuilder: (_req, ctx) => new AppError('rate_limited', `Слишком много запросов — попробуйте через ${Math.ceil(ctx.ttl / 1000)} с`, 429, { retryAfterSec: Math.ceil(ctx.ttl / 1000) }),
    });
  }
  const fastify0 = app.getHttpAdapter().getInstance();
  fastify0.addHook('onResponse', async (req, reply) => {
    httpDuration.observe({ method: req.method, route: req.routeOptions?.url ?? 'unknown', status: String(reply.statusCode) }, reply.elapsedTime / 1000);
  });
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  app.setGlobalPrefix(API_PREFIX, { exclude: ['health', 'metrics'] });
  app.enableShutdownHooks();
  return app;
}

export function buildOpenApi(app: NestFastifyApplication): OpenAPIObject {
  const doc = new DocumentBuilder()
    // 3.1: nullable-поля — type: [T, 'null'] → в клиенте `T | null`
    .setOpenAPIVersion('3.1.0')
    .setTitle('Volley Time API')
    .setVersion('1')
    .setDescription('REST API: веб-кабинет, Mini App, бот. Ошибки — { code, message, details }.')
    .addBearerAuth()
    .addCookieAuth('vt_session')
    .build();
  return cleanupOpenApiDoc(SwaggerModule.createDocument(app, doc), { version: '3.1' });
}
