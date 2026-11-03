import { createApiClient, type ApiError } from '@volley/api-client';

/* ---------- Клиент API Volley Time для веба и Mini App ----------
   Браузер ходит на свой origin: /api/v1/* проксирует Next (next.config.mjs → API_URL),
   поэтому cookie-сессия кабинета (vt_session) живёт на домене сайта и её видит middleware.
   NEXT_PUBLIC_API_URL — прямой адрес API, если прокси не нужен (cookie тогда — на домене API).
   На сервере (ISR каталога и страницы группы) — API_URL, например http://api:4000 в Docker. */

const browserBase = process.env.NEXT_PUBLIC_API_URL ?? '';
const serverBase = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Адрес API для ссылок браузера (скачивание файла): `/api/v1/…` на своём origin или на NEXT_PUBLIC_API_URL. */
export const apiUrl = (path: string) => `${browserBase}${path}`;

/** Bearer-токен Mini App — только в памяти вкладки (POST /auth/telegram/webapp). Кабинет — cookie. */
let token: string | null = null;
export const setApiToken = (t: string | null) => void (token = t);

export const api = createApiClient({
  baseUrl: typeof window === 'undefined' ? serverBase : browserBase,
  getToken: () => token,
});

/** Клиент для серверных компонентов: ответ кешируется на `revalidate` секунд (ISR). */
export const serverApi = (revalidate: number) =>
  createApiClient({
    baseUrl: serverBase,
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, next: { revalidate } } as RequestInit),
  });

/** Ошибка API с кодом из единого формата { code, message, details }. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** 422 validation_error: [{ path, message }] по полям. */
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Запрос с файлом (тело — сам файл, ответ — файл): openapi-fetch шлёт и читает только JSON. Вход — тот же,
 *  что у api: Bearer Mini App или cookie кабинета. Ошибка — ApiRequestError, как у unwrap. */
export async function apiRaw(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      ...init,
      credentials: 'include',
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers as Record<string, string> | undefined) },
    });
  } catch {
    throw new ApiRequestError(0, 'network', 'Нет связи с сервером');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiRequestError(res.status, body.code ?? 'error', body.message ?? res.statusText, body.details);
  }
  return res;
}

/** Ответ openapi-fetch → данные или ApiRequestError (для queryFn / mutationFn). */
export async function unwrap<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let r: Awaited<typeof p>;
  try {
    r = await p;
  } catch {
    throw new ApiRequestError(0, 'network', 'Нет связи с сервером');
  }
  if (r.error !== undefined || !r.response.ok) {
    const e = (r.error ?? {}) as Partial<ApiError>;
    throw new ApiRequestError(r.response.status, e.code ?? 'error', e.message ?? r.response.statusText, e.details);
  }
  return r.data as T;
}

/** Ошибки по полям из 422: { name: 'Введите название' }. Первое сообщение на поле. */
export function fieldErrors(e: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!(e instanceof ApiRequestError) || !Array.isArray(e.details)) return out;
  for (const d of e.details as { path?: unknown; message?: unknown }[]) {
    if (typeof d?.path === 'string' && typeof d.message === 'string' && !(d.path in out)) out[d.path] = d.message;
  }
  return out;
}

export const isApiError = (e: unknown, status?: number): e is ApiRequestError =>
  e instanceof ApiRequestError && (status === undefined || e.status === status);

/** Текст для тоста: что пошло не так, человеческими словами. */
export function errorText(e: unknown): string {
  if (!(e instanceof ApiRequestError)) return 'Что-то пошло не так. Попробуйте ещё раз';
  if (e.code === 'network') return 'Нет связи с сервером — проверьте интернет';
  if (e.status === 401) return 'Сессия истекла — войдите снова';
  if (e.status === 403) return e.code === 'forbidden' ? 'Недостаточно прав для этого действия' : e.message;
  return e.message || 'Что-то пошло не так. Попробуйте ещё раз';
}
