import { NextResponse, type NextRequest } from 'next/server';
import { PRIVATE_PATHS, isIndexableHost } from './app/_lib/site';

/** Кабинет и админка платформы — только после входа. Здесь проверяется лишь наличие cookie-сессии (её ставит
 *  POST /api/v1/auth/telegram/widget через прокси /api/v1); истёкшую сессию ловит кабинет по 401 от /me. */
const SESSION_COOKIE = 'vt_session';
const AUTH_ONLY = ['/cabinet', '/admin'];

const under = (path: string, prefixes: string[]) =>
  prefixes.some(p => path === p.replace(/\/$/, '') || path.startsWith(p.endsWith('/') ? p : `${p}/`));

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (under(path, AUTH_ONLY) && !req.cookies.has(SESSION_COOKIE)) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(path + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  // Индексируется только боевой домен и только публичные страницы (pages/seo.md)
  if (!isIndexableHost(req.headers.get('host')) || under(path, PRIVATE_PATHS)) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return res;
}

/** Все страницы, кроме статики сборки: X-Robots-Tag нужен и публичным страницам staging. */
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
