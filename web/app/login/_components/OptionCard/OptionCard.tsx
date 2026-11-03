import type { ReactNode } from 'react';
import { Card, Icon } from '@volley/design-system';
import { cx } from '../../../_components/cx';
import styles from './OptionCard.module.css';

interface OptionCardProps {
  /** Слева: аватар организации или иконка. */
  lead: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  onClick?: () => void;
  href?: string;
  /** md — строка списка (14 × 16); lg — крупный выбор на экране Mini App (16). */
  size?: 'md' | 'lg';
  /** Поверхность: raised — белая карточка с тенью, при наведении приподнимается (Mini App);
   *  tone — серая, как ghost-кнопка: при наведении темнеет (веб). */
  variant?: 'raised' | 'tone';
  /** Иллюстрация (доска состояний): не реагирует. */
  decorative?: boolean;
  className?: string;
}

/** Строка-выбор: организация, «у меня есть приглашение». */
export function OptionCard({ lead, title, sub, onClick, href, size = 'md', variant = 'raised', decorative, className }: OptionCardProps) {
  const as = decorative ? 'div' : href !== undefined ? 'a' : 'button';
  const extra = decorative ? {} : href !== undefined ? { href } : { type: 'button' as const, onClick };
  const content = (
    <>
      <span className={styles.lead}>{lead}</span>
      <span className={styles.text}>
        <span className={styles.title}>{title}</span>
        {sub ? <span className={styles.sub}>{sub}</span> : null}
      </span>
      <Icon name="chevronR" size={16} className={styles.chevron} />
    </>
  );

  // tone — поверхность контрола, как у ghost-кнопки: заливка --vt-ctl, при наведении --vt-ctl-hover.
  if (variant === 'tone') {
    const Tag = as;
    return (
      <Tag className={cx(styles.option, styles.control, styles[size], !decorative && styles.controlInteractive, className)} {...extra}>
        {content}
      </Tag>
    );
  }

  return (
    <Card as={as} variant="raised" radius="card" className={cx(styles.option, styles[size], !decorative && styles.interactive, className)} {...extra}>
      {content}
    </Card>
  );
}
