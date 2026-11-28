'use client';

import { Card, List, ListRow, Skeleton, SkeletonGroup } from '@volley/design-system';
import styles from './LoadingBlocks.module.css';

/** Ширины строк чередуются, чтобы болванки не сливались в сетку одинаковых плашек. */
const TITLE_W = ['62%', '48%', '70%', '54%'];
/** Заголовок строки списка — в px: ячейка заголовка ListRow ужимается по содержимому, и ширина в % схлопнулась бы в 0. */
const ROW_TITLE_PX = [180, 140, 204, 160];
const SUB_W = ['36%', '44%', '30%', '40%'];

export interface ListSkeletonProps {
  /** Сколько строк-болванок. */
  rows?: number;
  /** Что слева в строке: circle — аватар / тоновая иконка; badge — плашка даты события; none — ничего. */
  lead?: 'circle' | 'badge' | 'none';
  /** Справа — короткое значение (сумма, время). */
  value?: boolean;
  /** Поверхность панели — как у списка, который заменяется. */
  variant?: 'paper' | 'tone';
  /** Что грузится — для скринридера. */
  label?: string;
  className?: string;
}

/** Болванка списка (`List` + `ListRow`): состав, события, уведомления, платежи. */
export function ListSkeleton({ rows = 4, lead = 'circle', value, variant = 'paper', label, className }: ListSkeletonProps) {
  return (
    <SkeletonGroup label={label} className={className}>
      <List variant={variant}>
        {Array.from({ length: rows }, (_, i) => (
          <ListRow
            key={i}
            lead={lead === 'circle' ? <Skeleton shape="circle" height={40} /> : lead === 'badge' ? <Skeleton shape="block" width={44} height={48} /> : undefined}
            title={<Skeleton width={ROW_TITLE_PX[i % ROW_TITLE_PX.length]} />}
            sub={<Skeleton size="sm" width={SUB_W[i % SUB_W.length]} className={styles.sub} />}
            value={value ? <Skeleton width={56} /> : undefined}
          />
        ))}
      </List>
    </SkeletonGroup>
  );
}

export interface CardsSkeletonProps {
  /** Сколько карточек. */
  count?: number;
  /** Сетка: колонок на широком экране (1 — столбиком, как в Mini App). */
  columns?: 1 | 2 | 3;
  variant?: 'paper' | 'tone';
  /** Карточки встают ячейками сетки страницы (своей сетки нет) — рядом с настоящими карточками и «Новый план». */
  inline?: boolean;
  label?: string;
  className?: string;
}

/** Болванка карточек: заголовок, крупное число, две строки (абонементы, планы, платежи на проверке). */
export function CardsSkeleton({ count = 2, columns = 1, variant = 'paper', inline, label, className }: CardsSkeletonProps) {
  return (
    <SkeletonGroup label={label} className={[inline ? styles.inline : `${styles.cards} ${styles[`c${columns}`]}`, className].filter(Boolean).join(' ')}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} variant={variant} className={styles.card}>
          <Skeleton size="lg" width={TITLE_W[i % TITLE_W.length]} />
          <Skeleton shape="block" width={96} height={34} />
          <Skeleton width="80%" />
          <Skeleton size="sm" width={SUB_W[i % SUB_W.length]} />
        </Card>
      ))}
    </SkeletonGroup>
  );
}

/** Болванка текстового блока внутри панели: заголовок и несколько строк (параметры события, настройки). */
export function TextSkeleton({ lines = 3, title = true, label }: { lines?: number; title?: boolean; label?: string }) {
  return (
    <SkeletonGroup label={label} className={styles.text}>
      {title ? <Skeleton size="lg" width="40%" /> : null}
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={TITLE_W[(i + 1) % TITLE_W.length]} />
      ))}
    </SkeletonGroup>
  );
}
