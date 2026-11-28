'use client';

import { Button, Caption, Card, ToneIcon, type IconName, type ToneIconTone } from '@volley/design-system';
import styles from './NotifFeed.module.css';

export interface FeedItem {
  id: string;
  icon: IconName;
  tone: ToneIconTone;
  title: string;
  body?: string;
  time: string;
  day: string;
  read?: boolean;
  actions?: { label: string; primary?: boolean; href?: string }[];
}

/** Лента уведомлений по дням: новые — с синей точкой на углу иконки, прочитанные приглушены.
 *  Заголовок может быть в две строки («…»\nдата) — перенос из шаблона сохраняется. */
export function NotifFeed({ items, days, onAction }: { items: FeedItem[]; days: readonly string[]; onAction: (item: FeedItem, label: string, href?: string) => void }) {
  return (
    <>
      {days.map(day => {
        const group = items.filter(n => n.day === day);
        if (!group.length) return null;
        return (
          <section key={day} className={styles.group}>
            <Caption as="h2" tone="mute" className={styles.day}>
              {day}
            </Caption>
            <div className={styles.list}>
              {group.map(n => (
                <Card key={n.id} variant="paper" className={[styles.item, n.read ? styles.read : ''].filter(Boolean).join(' ')}>
                  {/* Новое — синяя точка бейджем на углу иконки, как счётчик на колокольчике */}
                  <span className={styles.lead}>
                    <ToneIcon icon={n.icon} tone={n.tone} />
                    {!n.read ? <span className={styles.unread} aria-label="Новое" /> : null}
                  </span>
                  <div className={styles.text}>
                    <div className={styles.titleRow}>
                      <span className={styles.title}>{n.title}</span>
                      <span className={styles.time}>{n.time}</span>
                    </div>
                    {n.body ? <p className={styles.body}>{n.body}</p> : null}
                    {n.actions ? (
                      <div className={styles.actions}>
                        {n.actions.map(a => (
                          <Button key={a.label} size="sm" variant={a.primary ? 'primary' : 'ghost'} onClick={() => onAction(n, a.label, a.href)}>
                            {a.label}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
