'use client';

import { forwardRef } from 'react';
import type { ElementType, HTMLAttributes, ReactNode, Ref } from 'react';
import { Card, type CardVariant } from '../Card/Card';
import { Icon } from '../../icons';
import styles from './List.module.css';

export interface ListProps extends HTMLAttributes<HTMLElement> {
  /** Поверхность панели: paper — белая (по умолчанию, продуктовые экраны); tone — серая группа внутри белой. */
  variant?: CardVariant;
  /** Строки — ListRow. Разделитель между ними рисует список. */
  children?: ReactNode;
}

/** Панель-список: строки ListRow на одной поверхности, между строками — тонкий разделитель. */
export function List({ variant = 'paper', className, children, ...rest }: ListProps) {
  return (
    <Card variant={variant} className={[styles.list, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Card>
  );
}

export interface ListRowProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Слева: Avatar, ToneIcon, DateBadge, Icon, номер. */
  lead?: ReactNode;
  /** Главная строка — 600, одна строка с многоточием. */
  title: ReactNode;
  /** Рядом с заголовком: Chip («+1», «Владелец»). */
  titleAside?: ReactNode;
  /** Вторая строка — пояснение, --vt-mute-2. */
  sub?: ReactNode;
  /** Справа: сумма, Chip, кнопка, IconButton. */
  meta?: ReactNode;
  /** Значение настройки справа, как в iOS / Telegram («Русский», «За 2 часа»): обычный вес, --vt-mute-2. */
  value?: ReactNode;
  /** Шеврон справа — строка ведёт на другой экран. */
  chevron?: boolean;
  /** Опасное действие («Выйти из аккаунта»): заголовок в --vt-rose. */
  tone?: 'danger';
  /** Строка — ссылка… */
  href?: string;
  /** …компонентом ссылки (Link из next/link). */
  linkAs?: ElementType;
  /** …или кнопка. Без href и onClick строка статична. */
  onClick?: () => void;
  /** Плотность: md — 12 × 16 (по умолчанию), sm — 10 × 14 для длинных списков (состав, журнал). */
  size?: 'sm' | 'md';
}

/** Строка списка Mini App: ведущий элемент, заголовок с пояснением, значение справа.
 *  Кликабельная строка — кнопка или ссылка во всю ширину, hover — заливка контрола. */
export const ListRow = forwardRef<HTMLElement, ListRowProps>(function ListRow(
  { lead, title, titleAside, sub, meta, value, chevron, tone, href, linkAs: LinkTag = 'a', onClick, size = 'md', className, ...rest },
  ref,
) {
  const interactive = href !== undefined || onClick !== undefined;
  const cls = [styles.row, styles[size], interactive ? styles.interactive : '', tone === 'danger' ? styles.danger : '', className]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      {lead != null ? <span className={styles.lead}>{lead}</span> : null}
      <span className={styles.text}>
        <span className={styles.titleLine}>
          <span className={styles.title}>{title}</span>
          {titleAside}
        </span>
        {sub != null ? <span className={styles.sub}>{sub}</span> : null}
      </span>
      {value != null ? <span className={styles.value}>{value}</span> : null}
      {meta != null ? <span className={styles.meta}>{meta}</span> : null}
      {chevron ? <Icon name="chevronR" size={16} className={styles.chevron} /> : null}
    </>
  );
  if (href !== undefined) {
    return (
      <LinkTag ref={ref} href={href} className={cls} {...rest}>
        {content}
      </LinkTag>
    );
  }
  if (onClick) {
    return (
      <button ref={ref as Ref<HTMLButtonElement>} type="button" className={cls} onClick={onClick} {...rest}>
        {content}
      </button>
    );
  }
  return (
    <div ref={ref as Ref<HTMLDivElement>} className={cls} {...rest}>
      {content}
    </div>
  );
});
