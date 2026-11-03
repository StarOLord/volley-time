'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, EmptyState } from '@volley/design-system';
import { api, isApiError, setApiToken, unwrap } from '../../_lib/api/client';
import { ME_KEY, fetchMe } from '../../_lib/api/me';
import { DEV_LOGIN_TG_ID } from '../../login/login.data';
import { MiniError, MiniSplash } from '../../login/_screens/MiniScreens';
import { telegram } from './telegram';

/* Вход в Mini App: логина нет — личность приходит из подписанного initData.
   При старте POST /api/v1/auth/telegram/webapp → Bearer-токен, он живёт только в памяти вкладки
   (setApiToken): закрыли Mini App — токена нет, при следующем запуске initData снова свежий.
   Вне Telegram (браузер) — cookie-сессия сайта (вход на /login); нет сессии — экран «Откройте в Telegram».
   Локально (NEXT_PUBLIC_DEV_LOGIN_TG_ID) — ?devTg=<id> входит этим игроком: POST /auth/dev с Bearer. */

type State = 'pending' | 'ok' | 'error' | 'signin';

const devTgFromUrl = () => {
  if (!DEV_LOGIN_TG_ID || typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('devTg');
  try {
    if (v) window.sessionStorage.setItem('vt-dev-tg', v);
    return v ?? window.sessionStorage.getItem('vt-dev-tg');
  } catch {
    return v;
  }
};

export function MiniAuth({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [state, setState] = useState<State>('pending');
  const [code, setCode] = useState<string>();
  // Вход — один на запуск: повтор эффекта (StrictMode) не должен второй раз чистить кеш посреди запросов
  const started = useRef(false);

  const signIn = useCallback(async () => {
    setState('pending');
    try {
      const tg = telegram();
      const devTg = tg ? null : devTgFromUrl();
      if (tg) {
        const s = await unwrap(api.POST('/api/v1/auth/telegram/webapp', { body: { initData: tg.initData } }));
        setApiToken(s.token);
        qc.clear(); // данные до входа (если были) — чужие
      } else if (devTg) {
        const s = await unwrap(api.POST('/api/v1/auth/dev', { body: { tgId: Number(devTg), firstName: 'Игрок', kind: 'bearer' } }));
        setApiToken(s.token);
        qc.clear();
      } else {
        // Браузер: cookie-сессия сайта; нет — просим войти
        qc.setQueryData(ME_KEY, await fetchMe());
      }
      setState('ok');
    } catch (e) {
      if (!telegram() && isApiError(e, 401)) return setState('signin');
      setCode(isApiError(e, 401) ? 'AUTH_INITDATA_INVALID' : isApiError(e) ? e.code.toUpperCase() : 'NETWORK');
      setState('error');
    }
  }, [qc]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void signIn();
  }, [signIn]);

  if (state === 'pending') return <MiniSplash />;
  if (state === 'error') return <MiniError code={code} onRetry={() => void signIn()} />;
  // Возврат со страницы оплаты во внешнем браузере: сессии Mini App там нет — статус покажет Telegram
  if (state === 'signin' && typeof window !== 'undefined' && window.location.pathname.startsWith('/mini/pay/'))
    return (
      <EmptyState
        icon="tg"
        title="Вернитесь в Telegram"
        description="Банк обработал оплату. Статус обновится в Mini App — откройте его в Telegram, где вы начинали оплату."
      />
    );
  if (state === 'signin')
    return (
      <EmptyState
        icon="tg"
        title="Откройте Mini App в Telegram"
        description="Расписание, запись и оплата работают внутри Telegram. В браузере — войдите на сайте через Telegram."
        actions={
          <Button size="sm" href="/login">
            Войти
          </Button>
        }
      />
    );
  return <>{children}</>;
}
