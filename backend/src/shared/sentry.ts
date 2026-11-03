import * as Sentry from '@sentry/node';
import type { AppConfig } from '../config/config';

export function initSentry(config: AppConfig, process: 'api' | 'worker' | 'bot') {
  if (!config.SENTRY_DSN) return;
  Sentry.init({ dsn: config.SENTRY_DSN, environment: config.NODE_ENV, initialScope: { tags: { process, brand: config.BRAND } } });
}
