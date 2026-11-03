'use client';

import { useState } from 'react';
import type { HTMLAttributes, ReactNode } from 'react';
import { PortalTargetContext } from '../Overlay/modal';
import styles from './MiniApp.module.css';

export interface PhoneProps extends HTMLAttributes<HTMLDivElement> {
  /** Время в строке состояния. */
  time?: string;
  /** Экран Mini App — обычно MiniScreen. */
  children?: ReactNode;
}

/** Строка состояния iOS: время, сеть, Wi-Fi, батарея. Иллюстрация — скрыта от скринридера. */
function StatusBar({ time }: { time: string }) {
  return (
    <div className={styles.status} aria-hidden>
      <span>{time}</span>
      <span className={styles.statusRight}>
        <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor">
          <rect x="0" y="6" width="3" height="4" />
          <rect x="4" y="4" width="3" height="6" />
          <rect x="8" y="2" width="3" height="8" />
          <rect x="12" y="0" width="3" height="10" />
        </svg>
        <svg width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M1 5c2-3 10-3 12 0M3 7c1.5-2 5.5-2 8 0M5.5 9c.8-1 2.2-1 3 0" />
        </svg>
        <svg width="22" height="11" viewBox="0 0 22 11" fill="none" stroke="currentColor" strokeWidth="1">
          <rect x=".5" y=".5" width="18" height="10" rx="2.5" />
          <rect x="2" y="2" width="13" height="7" fill="currentColor" />
          <rect x="19.5" y="3.5" width="1.5" height="4" fill="currentColor" />
        </svg>
      </span>
    </div>
  );
}

/** Оболочка Mini App: на широком экране — корпус телефона со строкой состояния, на телефоне (≤ 480px)
 *  — экран во всю высоту окна без корпуса, как внутри Telegram.
 *  Шторки, диалоги и тосты OverlayProvider внутри рендерятся в экран телефона, а не в body. */
export function Phone({ time = '19:24', children, className, ...rest }: PhoneProps) {
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  return (
    <div className={[styles.phone, className].filter(Boolean).join(' ')} {...rest}>
      <div ref={setScreen} className={styles.screen}>
        <StatusBar time={time} />
        <PortalTargetContext.Provider value={screen}>{children}</PortalTargetContext.Provider>
      </div>
    </div>
  );
}
