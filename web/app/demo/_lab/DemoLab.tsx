'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Caption, Card, Heading, IconButton, MiniHeader, MiniScreen, OverlayProvider, Phone, Segmented, TabBar, type TabBarItem } from '@volley/design-system';
import styles from './DemoLab.module.css';

/** Переключатель демо: подпись над ним и сегменты. Скрыт — `hidden`. */
export interface DemoControl<V extends string = string> {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
  hidden?: boolean;
}

export interface DemoLabProps {
  /** Экран, который показываем («Мои абонементы»). */
  title: string;
  /** Что сравниваем — одно-два предложения. */
  lead: ReactNode;
  /** Переключатели сверху вниз: состояние → вариант → данные. */
  controls: DemoControl<any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Что видно в выбранном варианте — одним абзацем. */
  note?: ReactNode;
  /** phone — Mini App в корпусе телефона; desktop — кабинет в окне на всю оставшуюся ширину. */
  device: 'phone' | 'desktop';
  /** phone — `MiniScreen` (удобно через `DemoMiniScreen`); desktop — страница кабинета (`WebShell` + контент). */
  children: ReactNode;
}

/* Свёрнутая панель — удобство одного зрителя: запоминается в браузере, без него демо просто открыто развёрнутым. */
const COLLAPSED_KEY = 'vt:demo:collapsed';
const readCollapsed = () => {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
};
const writeCollapsed = (on: boolean) => {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, on ? '1' : '0');
  } catch {
    /* приватный режим — состояние не запомнится */
  }
};

/** Оболочка всех демо (/demo/<экран>, правила — guidelines/demo-pages.md): слева панель с переключателями,
 *  справа устройство. Одинаковая раскладка, фон, подписи и поведение на узком экране.
 *  Панель сворачивается: устройство — на весь экран, переключатели — в полоске 52 по центру внизу. */
export function DemoLab({ title, lead, controls, note, device, children }: DemoLabProps) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(readCollapsed()), []);
  const toggle = (on: boolean) => {
    setCollapsed(on);
    writeCollapsed(on);
  };
  const visible = controls.filter(c => !c.hidden);

  return (
    <main className={[styles.board, styles[device], collapsed ? styles.collapsed : ''].filter(Boolean).join(' ')}>
      {collapsed ? null : (
        <aside className={styles.side}>
          <div className={styles.sideTop}>
            <Caption>Демо · моковые данные</Caption>
            <IconButton icon="chevronD" label="Свернуть панель — смотреть на весь экран" variant="ghost" size="sm" onClick={() => toggle(true)} />
          </div>
          <Heading as="h1" size="2xl" font="body" className={styles.h1}>
            {title}
          </Heading>
          <p className={styles.lead}>{lead}</p>
          {visible.map(c => (
            <div key={c.label} className={styles.control}>
              <Caption as="span" className={styles.label}>
                {c.label}
              </Caption>
              <Segmented aria-label={c.label} fullWidth value={c.value} onChange={c.onChange} options={c.options} />
            </div>
          ))}
          {note ? <p className={styles.note}>{note}</p> : null}
        </aside>
      )}
      {device === 'phone' ? (
        <Phone className={styles.phone}>
          <OverlayProvider>{children}</OverlayProvider>
        </Phone>
      ) : (
        <div className={styles.window}>
          <OverlayProvider>{children}</OverlayProvider>
        </div>
      )}
      {collapsed ? (
        <Card variant="raised" float radius="tile" className={styles.bar} role="region" aria-label={`Демо: ${title}`}>
          <IconButton icon="sliders" label="Развернуть панель демо" variant="ghost" size="md" onClick={() => toggle(false)} />
          <span className={styles.barTitle}>{title}</span>
          {visible.map(c => (
            <span key={c.label} className={styles.barControl}>
              <Caption as="span" className={styles.barLabel}>
                {c.label}
              </Caption>
              <Segmented aria-label={c.label} value={c.value} onChange={c.onChange} options={c.options} />
            </span>
          ))}
        </Card>
      ) : null}
    </main>
  );
}

const PLAYER_TABS = (active: string): TabBarItem[] => [
  { key: 'home', label: 'Главная', icon: 'home', href: '#', active: active === 'home' },
  { key: 'subs', label: 'Абонементы', icon: 'ticket', href: '#', active: active === 'subs' },
  { key: 'me', label: 'Профиль', avatar: { initials: 'ЮГ', tone: 'flame' }, href: '#', active: active === 'me' },
];
const ORG_TABS = (active: string): TabBarItem[] => [
  { key: 'home', label: 'Обзор', icon: 'home', href: '#', active: active === 'home' },
  { key: 'members', label: 'Игроки', icon: 'users', href: '#', active: active === 'members' },
  { key: 'cash', label: 'Касса', icon: 'wallet', href: '#', active: active === 'cash' },
  { key: 'menu', label: 'Меню', icon: 'menu', href: '#', active: active === 'menu' },
];

/** Экран Mini App для демо: шапка как у MiniPage и таб-бар роли (ссылки-заглушки). */
export function DemoMiniScreen({
  title,
  sub = 'Демо',
  lead,
  actions,
  back,
  tabs = 'player',
  tab,
  floatingFooter,
  children,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  /** Вместо заголовка — свой блок (переключатель группы на главной), как `lead` у MiniPage. */
  lead?: ReactNode;
  /** Кнопки справа в шапке (колокольчик на главной). */
  actions?: ReactNode;
  /** Есть — «назад» в шапке. */
  back?: () => void;
  tabs?: 'player' | 'org' | 'none';
  /** Активная вкладка: home / subs / me (игрок), home / members / cash / menu (организатор). */
  tab?: string;
  floatingFooter?: ReactNode;
  children: ReactNode;
}) {
  const items = tabs === 'player' ? PLAYER_TABS(tab ?? 'home') : tabs === 'org' ? ORG_TABS(tab ?? 'home') : null;
  return (
    <MiniScreen
      header={title || lead ? <MiniHeader title={title} sub={title ? sub : undefined} lead={lead} onBack={back} actions={actions} /> : undefined}
      tabBar={items ? <TabBar compact={tabs === 'player'} items={items} linkAs={Link} /> : undefined}
      floatingFooter={floatingFooter}
    >
      {children}
    </MiniScreen>
  );
}
