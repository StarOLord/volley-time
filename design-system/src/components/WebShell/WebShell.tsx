'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { HTMLAttributes, MouseEvent, ReactNode } from 'react';
import { Icon } from '../../icons';
import styles from './WebShell.module.css';

/** Ширина, с которой боковая панель стоит колонкой; уже — шторка. */
const DESKTOP_QUERY = '(min-width: 1024px)';
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export interface WebShellProps extends HTMLAttributes<HTMLDivElement> {
  /** Содержимое боковой панели: логотип, переключатель организации, SideNav, карточка кредитов. */
  sidebar: ReactNode;
  /** Подпись боковой панели для скринридера. */
  sidebarLabel?: string;
  /** Что показать рядом с кнопкой «Меню» в компактной полосе (< 1024px), обычно `<Logo />`. */
  compactBrand?: ReactNode;
  /** Основная колонка: TopBar + содержимое страницы. */
  children?: ReactNode;
}

/** Каркас кабинета (.vt-web макета кабинета): боковая панель 240 + основная колонка.
 *  Уже 1024px панель становится шторкой слева, открывается кнопкой «Меню». */
export function WebShell({ sidebar, sidebarLabel = 'Боковая панель', compactBrand, className, children, ...rest }: WebShellProps) {
  const [open, setOpen] = useState(false);
  const sidebarId = useId();
  const sidebarRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const close = useCallback(() => setOpen(false), []);

  // Открыта шторка: Escape закрывает, фокус уходит внутрь, фон недоступен и не скроллится.
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) {
        wasOpen.current = false;
        menuRef.current?.focus();
      }
      return;
    }
    wasOpen.current = true;
    const panel = sidebarRef.current;
    const main = mainRef.current;
    (panel?.querySelector<HTMLElement>(FOCUSABLE) ?? panel)?.focus();
    main?.setAttribute('inert', '');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      main?.removeAttribute('inert');
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Окно расширилось до десктопа — шторки больше нет, состояние сбрасывается.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => {
      if (mq.matches) setOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Переход по ссылке внутри шторки закрывает её (работает и с next/link).
  const onSidebarClick = (e: MouseEvent<HTMLElement>) => {
    if (!open) return;
    const link = (e.target as Element).closest('a[href]');
    if (link && e.currentTarget.contains(link)) setOpen(false);
  };

  return (
    <div className={[styles.shell, className].filter(Boolean).join(' ')} data-open={open ? 'true' : 'false'} {...rest}>
      <aside
        ref={sidebarRef}
        id={sidebarId}
        className={styles.sidebar}
        aria-label={sidebarLabel}
        tabIndex={-1}
        onClick={onSidebarClick}
      >
        {sidebar}
      </aside>
      {open ? <div className={styles.backdrop} onClick={close} aria-hidden /> : null}
      <div ref={mainRef} className={styles.main}>
        <div className={styles.strip}>
          <button
            ref={menuRef}
            type="button"
            className={styles.menuBtn}
            aria-label="Меню"
            aria-expanded={open}
            aria-controls={sidebarId}
            onClick={() => setOpen(v => !v)}
          >
            <Icon name="menu" size={18} />
          </button>
          {compactBrand ? <div className={styles.stripBrand}>{compactBrand}</div> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
