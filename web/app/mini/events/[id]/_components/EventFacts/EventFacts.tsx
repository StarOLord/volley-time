'use client';

import type { ReactNode } from 'react';
import { Button, Card, Icon, type IconName } from '@volley/design-system';
import styles from './EventFacts.module.css';

export interface EventFact {
  icon: IconName;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  /** Подсказка-ссылка в шапке плитки («Карта ›»): видна, нажимается вся плитка. */
  action?: string;
  /** Подпись-ссылка цвета акцента вместо серой (`sub`): «С абонементом дешевле». */
  subLink?: boolean;
  onClick?: () => void;
}

function Tile({ icon, label, value, sub, action, subLink, onClick }: EventFact) {
  const body = (
    <>
      <span className={styles.top}>
        <Icon name={icon} size={16} className={styles.icon} />
        <span className={styles.label}>{label}</span>
        {action ? (
          <span className={styles.action}>
            <Button variant="link" size="sm" icon="chevronR" iconPosition="right" decorative>
              {action}
            </Button>
          </span>
        ) : null}
      </span>
      <span className={styles.value}>{value}</span>
      {sub ? (
        <span className={styles.sub}>
          {subLink ? (
            <Button variant="link" size="sm" decorative>
              {sub}
            </Button>
          ) : (
            sub
          )}
        </span>
      ) : null}
    </>
  );
  return onClick ? (
    <Card as="button" type="button" variant="paper" radius="tile" className={styles.tile} onClick={onClick}>
      {body}
    </Card>
  ) : (
    <Card variant="paper" radius="tile" className={styles.tile}>
      {body}
    </Card>
  );
}

/** Факты события плитками 2 × 2 (решение 25.11.2026): зал (вся плитка — карта), время, тренер, стоимость.
 *  Плитка с переходом — кнопка целиком; «Карта ›» и «С абонементом дешевле» — подсказки, куда она ведёт. */
export function EventFacts({ facts }: { facts: EventFact[] }) {
  return (
    <div className={styles.grid}>
      {facts.map(f => (
        <Tile key={f.label} {...f} />
      ))}
    </div>
  );
}
