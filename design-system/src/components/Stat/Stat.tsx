import type { HTMLAttributes, ReactNode } from 'react';
import { Card, type CardVariant } from '../Card/Card';
import { Caption, Numeral, type NumeralSize } from '../Typography/Typography';
import styles from './Stat.module.css';

export type StatTone = 'default' | 'grass' | 'rose' | 'amber';
export type StatSize = 'md' | 'lg' | 'xl';

export interface StatProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Подпись метрики («Касса», «Событий за месяц»). */
  label: ReactNode;
  /** Значение («+248,50 Br», «12»). */
  value: ReactNode;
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
}

const VALUE_SIZE: Record<StatSize, NumeralSize> = { md: '2xl', lg: '4xl', xl: '6xl' };

/** Плитка-метрика кабинета: подпись, крупное число, строка изменения. */
export function Stat({ label, value, delta, tone = 'default', variant = 'tone', size = 'md', orb, className, ...rest }: StatProps) {
  const onDark = variant === 'hero' || variant === 'night';
  const cls = [styles.stat, styles[size], tone !== 'default' ? styles[tone] : '', onDark ? styles.onDark : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <Card variant={variant} className={cls} {...rest}>
      {orb ? <span className={styles.orb} aria-hidden /> : null}
      <Caption tone={onDark ? 'onHero' : 'mute'} className={styles.label}>
        {label}
      </Caption>
      <Numeral as="div" size={VALUE_SIZE[size]} className={styles.value}>
        {value}
      </Numeral>
      {delta ? <div className={styles.delta}>{delta}</div> : null}
    </Card>
  );
}
