'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button, Logo } from '@volley/design-system';
import { BOT_USERNAME } from '../../_lib/site';
import styles from './MobileGate.module.css';

/** Mini App организатора: та же роль, что у ссылки «startapp=organizer» из бота. */
const MINI_APP_URL = `https://t.me/${BOT_USERNAME}/app?startapp=organizer`;
/** «Продолжить тут» запоминается в браузере: заглушка больше не показывается. */
const STAY_KEY = 'vt:mobile-gate:stay';
/** Телефон — та же граница, ниже которой кабинет складывается в одну колонку. */
const PHONE_QUERY = '(max-width: 720px)';

const readStay = () => {
  try {
    return window.localStorage.getItem(STAY_KEY) === '1';
  } catch {
    return false;
  }
};
const writeStay = () => {
  try {
    window.localStorage.setItem(STAY_KEY, '1');
  } catch {
    /* приватный режим — спросим ещё раз в следующий раз */
  }
};
/** Внутри Telegram (веб-вью с initData) заглушка не нужна. */
const inTelegram = () => Boolean((window as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData);

/** Заглушка мобильной версии сайта (решение 29.11.2026, pages/login.md, pages/cabinet.md): на телефоне перед
 *  входом и кабинетом — логотип, предупреждение и две кнопки: «Перейти в Mini App» (бот, роль организатора)
 *  и «Продолжить тут» (запоминается). До гидрации заглушка лежит поверх страницы и видна только на узком экране,
 *  после — остаётся одно из двух. */
export function MobileGate({ children }: { children: ReactNode }) {
  /** null — ещё не знаем (сервер и первый кадр); true — заглушка; false — страница. */
  const [gate, setGate] = useState<boolean | null>(null);

  useEffect(() => {
    setGate(window.matchMedia(PHONE_QUERY).matches && !readStay() && !inTelegram());
  }, []);

  const stay = () => {
    writeStay();
    setGate(false);
  };

  const screen = (
    <main className={styles.gate} data-pending={gate === null ? '' : undefined}>
      <div className={styles.logo}>
        <Logo href="/" />
      </div>
      <p className={styles.text}>Volley Time может нестабильно работать в мобильной версии сайта. Перейдите в Mini App.</p>
      <div className={styles.actions}>
        <Button variant="telegram" size="lg" fullWidth icon="tg" href={MINI_APP_URL}>
          Перейти в Mini App
        </Button>
        <Button variant="ghost" size="lg" fullWidth onClick={stay}>
          Продолжить тут
        </Button>
      </div>
    </main>
  );

  if (gate === true) return screen;
  if (gate === false) return <>{children}</>;
  return (
    <>
      {children}
      {screen}
    </>
  );
}
