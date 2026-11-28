import { z } from 'zod';

/* Конфигурация — только из окружения. Бренд (имя, домен, бот) — тоже конфиг, не константы
   (BACKEND_PLAN §2: другой спорт = другой бот и домен, тот же бэкенд). */

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform(v => v === 'true' || v === '1');

/** Флаг, включённый по умолчанию: выключается только явным false / 0. */
const boolOn = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform(v => v !== 'false' && v !== '0');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Стек на сервере (ENV_NAME из deploy/.env.<env>): staging — тестовый бот с пометкой в приветствии. */
  DEPLOY_ENV: z.enum(['local', 'staging', 'prod']).default('local'),
  BRAND: z.string().default('volleytime'),
  BRAND_NAME: z.string().default('Volley Time'),
  BRAND_SPORT: z.string().default('volleyball'),
  APP_URL: z.string().url().default('http://localhost:3010'),
  API_PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().default('postgres://volley:volley@localhost:5432/volley'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  TELEGRAM_BOT_TOKEN: z.string().default('000000:dev-token'),
  TELEGRAM_BOT_USERNAME: z.string().default('volleytime_bot'),
  TELEGRAM_WEBHOOK_URL: z.string().optional().default(''),
  TELEGRAM_WEBHOOK_SECRET: z.string().default('change-me'),
  /** Не слать сообщения в Telegram (тесты, локально без бота): доставка пишется как skipped. */
  TELEGRAM_DRY_RUN: bool,
  BOT_PORT: z.coerce.number().int().default(4001),
  /** Бот поддержки (отдельный от основного): пользователи пишут ему, отвечают из админки. Пусто — поддержка
      принимается основным ботом (локально, staging без своего бота поддержки). */
  SUPPORT_BOT_TOKEN: z.string().optional().default(''),
  SUPPORT_BOT_USERNAME: z.string().default('volleytime_help_bot'),
  APP_SECRET: z.string().min(16).default('dev-secret-change-me-please-32b!'),
  AUTH_DEV_LOGIN: bool,
  SESSION_TTL_DAYS: z.coerce.number().int().default(30),
  WEBAPP_TOKEN_TTL_HOURS: z.coerce.number().int().default(12),
  CORS_ORIGINS: z.string().default('http://localhost:3010'),
  S3_ENDPOINT: z.string().optional().default(''),
  /** Адрес S3 для браузера (presigned PUT). Нет — S3_ENDPOINT. В compose api ходит в s3:9000, браузер — в localhost:9000. */
  S3_PRESIGN_ENDPOINT: z.string().optional().default(''),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('volley'),
  S3_ACCESS_KEY: z.string().default(''),
  S3_SECRET_KEY: z.string().default(''),
  S3_PUBLIC_URL: z.string().default(''),
  /** Без S3: приватные файлы (выгрузки) — в этой папке; пусто — tmp. */
  STORAGE_LOCAL_DIR: z.string().default(''),
  /** Онлайн-оплата: bePaid — настоящий провайдер; fake — локально и в тестах (без денег). */
  /** Без значения — fake, но только вне production: на проде и staging провайдер задаётся явно. */
  PAYMENTS_PROVIDER: z.enum(['bepaid', 'fake']).optional(),
  BEPAID_CHECKOUT_URL: z.string().url().default('https://checkout.bepaid.by'),
  BEPAID_GATEWAY_URL: z.string().url().default('https://gateway.bepaid.by'),
  BEPAID_API_URL: z.string().url().default('https://api.bepaid.by'),
  /** Публичный адрес API для notification_url bePaid (https). */
  API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
  /** Ключ шифрования секретов мерчантов: 32 байта в base64. В production — обязателен. */
  MERCHANT_ENC_KEY: z.string().optional().default(''),
  /** Платная публикация (credits). По умолчанию включена. BILLING_ENABLED=false — бесплатный режим
      (запуск бесплатно, решение 15.10.2026): публикация не списывает credits и не отвечает 402, покупка
      пакетов и бесплатный период закрыты, «мало credits» не шлётся. Механика и цены пакетов остаются. */
  BILLING_ENABLED: boolOn,
  /** Продажа пакетов credits (счёт → подтверждение админом). По умолчанию выключена (решение 21.10.2026):
      биллинг работает, доступ — только через бесплатный период от админа; покупка отвечает 409
      credits_sale_disabled, в интерфейсе — окно «покупка появится позже». */
  CREDITS_SALE_ENABLED: bool,
  /** Префикс номеров счетов на credits: «VT-…». */
  INVOICE_PREFIX: z.string().regex(/^[A-Z]{1,4}$/).default('VT'),
  /** Реквизиты платформы для оплаты пакетов credits (счёт; онлайн — позже). */
  PLATFORM_PAYMENT_DETAILS: z.string().default('Реквизиты для оплаты пришлёт поддержка'),
  /** Лимит запросов с одного IP в минуту (вход — отдельно, строже). Выключен в тестах. */
  RATE_LIMIT: z.coerce.number().int().default(300),
  RATE_LIMIT_AUTH: z.coerce.number().int().default(20),
  /** Bearer-токен для GET /metrics (Prometheus). В production обязателен. */
  METRICS_TOKEN: z.string().optional().default(''),
  /** Cloudflare Access перед админкой: домен команды (<team>.cloudflareaccess.com) и Audience tag приложения
      (несколько — через запятую). Задан — /admin/* и вход админа в чужую организацию требуют валидный JWT Access.
      Пусто — проверка выключена (локально, тесты). */
  CF_ACCESS_TEAM_DOMAIN: z
    .string()
    .regex(/^([a-z0-9-]+\.cloudflareaccess\.com)?$/, 'домен команды: <team>.cloudflareaccess.com')
    .optional()
    .default(''),
  CF_ACCESS_AUD: z.string().optional().default(''),
  /** IndexNow (Яндекс, Bing): ключ сайта, тот же — у web (файл /indexnow-key.txt). Задан — после создания и правки
      группы каталога её страница и страница города уходят в Яндекс на переобход. Пусто — выключено (staging, локально). */
  INDEXNOW_KEY: z
    .string()
    .regex(/^([a-zA-Z0-9-]{8,128})?$/, '8–128 символов: a-z, A-Z, 0-9, «-»')
    .optional()
    .default(''),
  INDEXNOW_ENDPOINT: z.string().url().default('https://yandex.com/indexnow'),
  /** Задержка пинга: страницы пересобираются раз в 30 с (ISR) — краулер должен получить уже новую версию. */
  INDEXNOW_DELAY_SEC: z.coerce.number().int().min(0).default(60),
  SENTRY_DSN: z.string().optional().default(''),
  LOG_LEVEL: z.string().default('info'),
});

export type AppConfig = z.infer<typeof schema> & {
  isProd: boolean;
  corsOrigins: string[];
  devLogin: boolean;
  accessTeamDomain: string | null;
  accessAud: string[];
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  const c = parsed.data;
  const isProd = c.NODE_ENV === 'production';
  if (isProd && c.APP_SECRET.startsWith('dev-secret')) throw new Error('APP_SECRET must be set in production');
  if (isProd && c.METRICS_TOKEN.length < 16) throw new Error('METRICS_TOKEN (16+ chars) must be set in production');
  if (isProd && Buffer.from(c.MERCHANT_ENC_KEY, 'base64').length !== 32) throw new Error('MERCHANT_ENC_KEY (32 bytes, base64) must be set in production');
  // Тестовый провайдер «оплачивает» без денег — на проде не должен включиться молча из-за забытой переменной
  if (isProd && !c.PAYMENTS_PROVIDER) throw new Error('PAYMENTS_PROVIDER must be set in production: bepaid (prod) or fake (staging)');
  const accessAud = c.CF_ACCESS_AUD.split(',').map(s => s.trim()).filter(Boolean);
  if (c.CF_ACCESS_TEAM_DOMAIN && !accessAud.length) throw new Error('CF_ACCESS_AUD must be set with CF_ACCESS_TEAM_DOMAIN');
  return {
    ...c,
    PAYMENTS_PROVIDER: c.PAYMENTS_PROVIDER ?? 'fake',
    accessTeamDomain: c.CF_ACCESS_TEAM_DOMAIN || null,
    accessAud,
    isProd,
    corsOrigins: c.CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean),
    // Вход без Telegram — никогда в production
    devLogin: c.AUTH_DEV_LOGIN && !isProd,
  };
}

export const CONFIG = Symbol('CONFIG');
