'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { HTMLAttributes, ReactNode } from 'react';
import { Portal } from '../Overlay/modal';
import styles from './Toast.module.css';

export type ToastTone = 'default' | 'danger';

export interface ToastProps extends HTMLAttributes<HTMLDivElement> {
  /** Короткое сообщение в одну строку: «Событие дублировано». */
  message: ReactNode;
  /** default — тёмная плашка; danger — красная (ошибка, не удалось). */
  tone?: ToastTone;
}

/** Плашка-тост Volley Time (Toast из app-nav.jsx). Только вид: показ и скрытие — ToastProvider / useToast. */
export function Toast({ message, tone = 'default', className, ...rest }: ToastProps) {
  return (
    <div className={[styles.toast, styles[tone], className].filter(Boolean).join(' ')} {...rest}>
      {message}
    </div>
  );
}

export interface ToastOptions {
  tone?: ToastTone;
}

/** Показать тост: новый заменяет текущий, скрывается сам через 2,4 с. */
export type ToastFn = (message: string, options?: ToastOptions) => void;

/** Сколько тост висит на экране, мс (как в макете). */
export const TOAST_DURATION = 2400;

const ToastContext = createContext<ToastFn | null>(null);

/** Провайдер тостов: один тост за раз внизу по центру + постоянная live-область для скринридера.
 *  Входит в OverlayProvider; отдельно нужен, только если страница использует лишь тосты. */
export function ToastProvider({ children }: { children?: ReactNode }) {
  const [current, setCurrent] = useState<{ id: number; message: string; tone: ToastTone } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const seq = useRef(0);

  const toast = useCallback<ToastFn>((message, options) => {
    clearTimeout(timer.current);
    seq.current += 1;
    setCurrent({ id: seq.current, message, tone: options?.tone ?? 'default' });
    timer.current = setTimeout(() => setCurrent(null), TOAST_DURATION);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <Portal>
        <div className={styles.viewport} role="status" aria-live="polite" aria-atomic="true">
          {current ? <Toast key={current.id} message={current.message} tone={current.tone} className={styles.floating} /> : null}
        </div>
      </Portal>
    </ToastContext.Provider>
  );
}

/** toast(message, { tone }) — внутри ToastProvider или OverlayProvider. */
export function useToast(): ToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast: компонент должен быть внутри <OverlayProvider> (или <ToastProvider>) из @volley/design-system.');
  return ctx;
}
