import type { HTMLAttributes, ReactNode } from 'react';
import { Card, type CardVariant } from '../Card/Card';
import { Caption, Numeral, type NumeralSize } from '../Typography/Typography';
import { Skeleton } from '../Skeleton/Skeleton';
import styles from './Stat.module.css';

export type StatTone = 'default' | 'grass' | 'rose' | 'amber';
export type StatSize = 'md' | 'lg' | 'xl';

export interface StatProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Подпись метрики («Касса», «Событий за месяц»). */
  label: ReactNode;
  /** Значение («+248,50 Br», «12»). При `loading` не показывается. */
  value?: ReactNode;
  /** Строка под значением: изменение или пояснение («+3 к апрелю»). */
  delta?: ReactNode;
  /** Цвет значения: grass — приход, rose — расход, amber — долг / «истекает». */
  tone?: StatTone;
  /** Поверхность плитки (как у Card): tone по умолчанию; hero — главная метрика экрана. */
  variant?: CardVariant;
  /** md — значение 24, lg — 34, xl — 56 и прижато к низу (высокий герой). */
  size?: StatSize;
  /** Декоративный оранжевый круг в правом верхнем углу (герой «Касса» на обзоре). */
  orb?: boolean;
  /** Действие плитки справа по центру высоты («Добавить запись» в «Балансе кассы»): обычно `Button`,
   *  на `hero` — `variant="white"`. Подпись, значение и строка изменения остаются слева. */
  action?: ReactNode;
  /** Данные ещё грузятся: вместо значения и строки изменения — болванки `Skeleton`, подпись остаётся. */
  loading?: boolean;
}

const VALUE_SIZE: Record<StatSize, NumeralSize> = { md: '2xl', lg: '4xl', xl: '6xl' };
/** Высота болванки значения — высота строки цифр размера (line-height 1). */
const VALUE_H: Record<StatSize, number> = { md: 24, lg: 34, xl: 56 };

/** Плитка-метрика кабинета: подпись, крупное число, строка изменения. */
export function Stat({ label, value, delta, tone = 'default', variant = 'tone', size = 'md', orb, action, loading, className, ...rest }: StatProps) {
  const onDark = variant === 'hero' || variant === 'night';
  const cls = [styles.stat, styles[size], tone !== 'default' ? styles[tone] : '', onDark ? styles.onDark : '', action ? styles.withAction : '', className]
    .filter(Boolean)
    .join(' ');
  const metric = (
    <>
      <Caption tone={onDark ? 'onHero' : 'mute'} className={styles.label}>
        {label}
      </Caption>
      {loading ? (
        <>
          <Skeleton shape="block" width="50%" height={VALUE_H[size]} className={styles.value} />
          <Skeleton size="sm" width="70%" className={styles.delta} />
        </>
      ) : (
        <>
          <Numeral as="div" size={VALUE_SIZE[size]} className={styles.value}>
            {value}
          </Numeral>
          {delta ? <div className={styles.delta}>{delta}</div> : null}
        </>
      )}
    </>
  );
  return (
    <Card variant={variant} className={cls} aria-busy={loading || undefined} {...rest}>
      {orb ? <span className={styles.orb} aria-hidden /> : null}
      {action ? (
        <>
          <div className={styles.main}>{metric}</div>
          <div className={styles.action}>{action}</div>
        </>
      ) : (
        metric
      )}
    </Card>
  );
}
