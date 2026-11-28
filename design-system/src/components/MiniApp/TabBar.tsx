'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties, type ElementType, type HTMLAttributes } from 'react';
import { Icon, type IconName } from '../../icons';
import { Avatar, type AvatarTone } from '../Avatar/Avatar';
import { SPRING_DURATION, reducedMotion, springEasing } from '../../internal/spring';
import { useUnderFade } from '../../internal/underFade';
import styles from './MiniApp.module.css';

export interface TabBarItem {
  /** Стабильный ключ вкладки. */
  key: string;
  /** Подпись под иконкой — одно короткое слово. */
  label: string;
  /** Иконка из набора, 24px, всегда залитая (`Icon filled`). Нет — нужен `avatar`. */
  icon?: IconName;
  /** Вместо иконки — аватар пользователя (вкладка «Профиль», как «Настройки» в Telegram):
   *  фото; нет фото — монограмма `initials` цветом `tone`. */
  avatar?: { src?: string; initials: string; tone: AvatarTone };
  /** Раздел: вкладка — ссылка… */
  href?: string;
  /** …или кнопка (меню, шторка). Без href и onSelect вкладка не рендерится. */
  onSelect?: () => void;
  /** Текущий раздел: капсула под вкладкой и aria-current="page". */
  active?: boolean;
  /** Точка «есть новое». */
  badge?: boolean;
}

export interface TabBarProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** 3–5 вкладок. */
  items: TabBarItem[];
  /** Узкая панель по центру (288), как в Telegram, — когда вкладок мало и место есть (игрок).
   *  По умолчанию — во всю ширину экрана с полями 16 (организатор: 4–5 вкладок). */
  compact?: boolean;
  /** Компонент ссылки — например, Link из next/link. По умолчанию a. */
  linkAs?: ElementType;
  'aria-label'?: string;
}

/* ---------- Анимация капсулы ----------
   Пружина — общая с Segmented (internal/spring). Экраны приложения монтируют каждый свой таб-бар,
   поэтому начатый переезд запоминается на уровне модуля (по набору вкладок): новый экран
   подхватывает его с того же места. */
const DURATION = SPRING_DURATION;

let pending: { set: string; from: number; to: number; start: number } | null = null;

function animate(pill: HTMLElement, row: HTMLElement, n: number, from: number, to: number, elapsed = 0) {
  if (from === to || reducedMotion()) return;
  const opts: KeyframeAnimationOptions = { duration: DURATION, easing: springEasing() };
  const a = pill.animate([{ transform: `translateX(${from * 100}%)` }, { transform: `translateX(${to * 100}%)` }], opts);
  const b = row.animate([{ transform: `translateX(${(-from * 100) / n}%)` }, { transform: `translateX(${(-to * 100) / n}%)` }], opts);
  if (elapsed > 0) {
    a.currentTime = elapsed;
    b.currentTime = elapsed;
  }
}

function TabContent({ item }: { item: TabBarItem }) {
  return (
    <>
      <span className={styles.tabIcon}>
        {item.avatar ? (
          <Avatar size="sm" tone={item.avatar.tone} src={item.avatar.src}>
            {item.avatar.initials}
          </Avatar>
        ) : item.icon ? (
          <Icon name={item.icon} size={24} filled />
        ) : null}
        {item.badge ? <span className={styles.tabBadge} aria-hidden /> : null}
      </span>
      <span className={styles.tabLabel}>{item.label}</span>
    </>
  );
}

/** Таб-бар Mini App: светлая парящая панель разделов внизу экрана. Активный пункт — серая капсула,
 *  иконка и подпись цвета акцента; капсула переезжает между пунктами пружиной. Контент, уходящий
 *  под панель, растворяется в холсте. */
export function TabBar({ items, compact, linkAs: LinkTag = 'a', className, style, 'aria-label': ariaLabel = 'Разделы', ...rest }: TabBarProps) {
  const n = items.length;
  const set = items.map(i => i.key).join('|');
  const routeIndex = items.findIndex(i => i.active);
  const pillRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLUListElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  // Выбранная вкладка: сразу по нажатию, не дожидаясь перехода
  const [shown, setShown] = useState(routeIndex);
  const shownRef = useRef(routeIndex);
  // Растворение под панелью: видно, только пока под ней есть контент (не долистали до конца)
  const under = useUnderFade(fadeRef);

  // Новый экран: подхватить переезд, начатый на предыдущем
  useLayoutEffect(() => {
    const p = pending;
    if (!p || p.set !== set || p.to !== routeIndex || !pillRef.current || !rowRef.current) return;
    const elapsed = performance.now() - p.start;
    if (elapsed < DURATION) animate(pillRef.current, rowRef.current, n, p.from, p.to, elapsed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Адрес сменился без нажатия на таб-бар (назад, ссылка на экране) — догнать
  useLayoutEffect(() => {
    if (routeIndex === shownRef.current) return;
    go(routeIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeIndex]);

  function go(to: number) {
    const from = shownRef.current;
    if (to === from) return;
    shownRef.current = to;
    setShown(to);
    if (from < 0 || to < 0) return;
    pending = { set, from, to, start: performance.now() };
    if (pillRef.current && rowRef.current) animate(pillRef.current, rowRef.current, n, from, to);
  }

  const vars = { ...style, '--tabs-n': n, '--tabs-i': Math.max(shown, 0) } as CSSProperties;

  return (
    <>
      <div ref={fadeRef} className={[styles.tabFade, under ? styles.tabFadeOn : ''].filter(Boolean).join(' ')} aria-hidden />
      <nav
        className={[styles.tabbar, compact ? styles.tabbarCompact : '', className].filter(Boolean).join(' ')}
        aria-label={ariaLabel}
        style={vars}
        {...rest}
      >
        <ul className={styles.tabs}>
          {items.map((item, index) => (
            <li key={item.key} className={styles.tabCell}>
              {item.href !== undefined ? (
                <LinkTag href={item.href} className={styles.tab} aria-current={item.active ? 'page' : undefined} onClick={() => go(index)}>
                  <TabContent item={item} />
                </LinkTag>
              ) : (
                <button type="button" className={styles.tab} onClick={item.onSelect} aria-haspopup={item.onSelect ? 'dialog' : undefined}>
                  <TabContent item={item} />
                </button>
              )}
            </li>
          ))}
        </ul>

        {/* Капсула активного пункта: внутри — копия вкладок в активном виде, сдвинутая навстречу,
            поэтому цвет акцента виден ровно там, где сейчас капсула */}
        {shown >= 0 ? (
          <div ref={pillRef} className={styles.tabPill} aria-hidden>
            <ul ref={rowRef} className={styles.tabRow}>
              {items.map(item => (
                <li key={item.key} className={styles.tabCell}>
                  <span className={`${styles.tab} ${styles.tabActive}`}>
                    <TabContent item={item} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </nav>
    </>
  );
}
