/* Клиент API Volley Time: типы — из OpenAPI бэкенда (src/schema.d.ts, генерируется:
   `npm run api:generate` в корне). Веб, Mini App и бот ходят через него. */
import createClient, { type Middleware } from 'openapi-fetch';
import type { components, paths } from './schema';

export type { components, paths };
export type Schemas = components['schemas'];

/** Ошибка API — единый формат { code, message, details }. */
export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiClientOptions {
  /** Базовый адрес API без /api/v1, например http://localhost:4000. */
  baseUrl: string;
  /** Mini App: Bearer-токен из POST /auth/telegram/webapp. Кабинет — cookie, токен не нужен. */
  getToken?: () => string | null | undefined;
  fetch?: typeof fetch;
}

export function createApiClient({ baseUrl, getToken, fetch: f }: ApiClientOptions) {
  const client = createClient<paths>({ baseUrl, credentials: 'include', fetch: f });
  const auth: Middleware = {
    onRequest({ request }) {
      const token = getToken?.();
      if (token) request.headers.set('Authorization', `Bearer ${token}`);
      return request;
    },
  };
  client.use(auth);
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** Ключ идемпотентности для мутаций (двойной тап в Mini App). */
export const idempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
