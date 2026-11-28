'use client';

import type { ReactNode } from 'react';
import { Card, Numeral } from '@volley/design-system';
import styles from './SubPass.module.css';

/** Билет абонемента. `total` / `left` — null: безлимит на срок. */
export interface PassTicket {
  id: string;
  name: string;
  total: number | null;
  left: number | null;
}

type Kind = 'current' | 'next' | 'expired';

function Ticket({ t, kind }: { t: PassTicket; kind: Kind }) {
  const unlimited = t.total === null;
  const left = t.left ?? 0;
  const label =
    kind === 'next' ? `Следующий: ${t.name}` : kind === 'expired' ? `${t.name}: закончился` : unlimited ? `${t.name}: безлимит` : `${t.name}: осталось ${left} из ${t.total}`;
  return (
    <div className={[styles.ticket, kind !== 'current' ? styles[kind] : ''].join(' ')} role="img" aria-label={label}>
      <div className={styles.main}>
        <span className={styles.name}>{t.name}</span>
        {unlimited ? (
          <span className={styles.unlimited}>Все тренировки группы</span>
        ) : (
          <span className={styles.holes}>
            {Array.from({ length: t.total ?? 0 }, (_, i) => (
              <span key={i} className={kind === 'expired' || i < (t.total ?? 0) - left ? styles.punched : ''} />
            ))}
          </span>
        )}
      </div>
      <div className={styles.stub}>
        <Numeral size={kind === 'next' ? '2xl' : '4xl'}>{kind === 'expired' ? 0 : unlimited ? '∞' : kind === 'next' ? t.total : left}</Numeral>
        <span className={styles.stubText}>{kind === 'next' ? 'следующий' : kind === 'expired' ? 'закончился' : unlimited ? 'безлимит' : 'осталось'}</span>
      </div>
      <span className={[styles.notch, styles.notchTop].join(' ')} />
      <span className={[styles.notch, styles.notchBottom].join(' ')} />
    </div>
  );
}

export interface SubPassProps {
  /** Действующий абонемент или последний закончившийся (`expired`). */
  ticket: PassTicket;
  expired?: boolean;
  /** Оплаченные при действующем — в очереди, по порядку покупки (белые билеты под текущим). */
  queued?: PassTicket[];
  /** Строка под билетами: слева срок («До **20 декабря**»), справа остаток дней. */
  foot?: [ReactNode, ReactNode?];
  /** Срок скоро выйдет или осталась одна сессия — срок оранжевым. */
  warn?: boolean;
  /** Закончился: заголовок и пояснение под строкой срока. */
  title?: ReactNode;
  text?: ReactNode;
  /** Кнопка внутри панели («Купить новый абонемент»). */
  action?: ReactNode;
}

/** Абонемент игрока билетом на «Моих абонементах» (решение 26.11.2026): тот же билет, что в пустом
 *  состоянии `EmptyTicket`, — потраченные тренировки пробиты, остаток крупно на корешке. Следующие (очередь) —
 *  белыми целыми билетами под текущим; закончившийся — серым, всё пробито. */
export function SubPass({ ticket, expired, queued = [], foot, warn, title, text, action }: SubPassProps) {
  return (
    <Card variant="paper" className={styles.panel}>
      <div className={styles.floor}>
        <Ticket t={ticket} kind={expired ? 'expired' : 'current'} />
        {queued.map(q => (
          <Ticket key={q.id} t={q} kind="next" />
        ))}
      </div>
      {foot ? (
        <div className={[styles.foot, warn ? styles.warn : ''].join(' ')}>
          <span>{foot[0]}</span>
          {foot[1] ? <span>{foot[1]}</span> : null}
        </div>
      ) : null}
      {queued.length ? (
        <div className={styles.note}>
          {queued.length > 1 ? 'Следующие начнут действовать по очереди, когда закончится текущий' : 'Следующий начнёт действовать, когда закончится текущий'}
        </div>
      ) : null}
      {title ? <h2 className={styles.title}>{title}</h2> : null}
      {text ? <p className={styles.text}>{text}</p> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </Card>
  );
}
