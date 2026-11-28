'use client';

import { Avatar, Button, Card, IconButton } from '@volley/design-system';
import type { Member } from '../../members.data';
import styles from './MemberRequests.module.css';

interface MemberRequestsProps {
  /** Заявки на вступление (status = request). Пусто — блока нет. */
  requests: Member[];
  onApprove: (m: Member) => void;
  /** Отклонить — страница сначала спрашивает подтверждение окном. */
  onDecline: (m: Member) => void;
  /** «Принять все» — справа в шапке блока. */
  onApproveAll: () => void;
  /** Идёт «Принять все» — кнопка неактивна. */
  approvingAll?: boolean;
  /** Только раскладка: отступ до вкладок. */
  className?: string;
}

/** «Заявки на вступление» — над вкладками и таблицей (26.11.2026): ещё не принятые в таблицу не попадают.
 *  Блок — на белой панели (`Card paper`), каждая заявка внутри — серая (`tone`) горизонтальная карточка (фото, имя, ник и когда подана, справа зелёная «Принять» и красная
 *  «Отклонить»); карточки идут слева направо, пока есть место, затем переносятся. */
export function MemberRequests({ requests, onApprove, onDecline, onApproveAll, approvingAll, className }: MemberRequestsProps) {
  if (!requests.length) return null;
  return (
    <Card as="section" variant="paper" className={[styles.root, className].filter(Boolean).join(' ')} aria-labelledby="member-requests">
      {/* Заголовок панели — как у «Платежей» на обзоре: 16 / 700, не спорит с заголовком страницы */}
      <div className={styles.head}>
        <h2 id="member-requests" className={styles.title}>
          Заявки на вступление <span className={styles.count}>{requests.length}</span>
        </h2>
        <Button variant="ghost" size="sm" icon="check" onClick={onApproveAll} disabled={approvingAll}>
          {approvingAll ? 'Принимаем…' : 'Принять все'}
        </Button>
      </div>
      <ul className={styles.grid}>
        {requests.map(m => (
          <li key={m.id}>
            <Card variant="tone" className={styles.card}>
              <Avatar size="lg" tone={m.tone} src={m.photo} aria-hidden>
                {m.init}
              </Avatar>
              <div className={styles.text}>
                <div className={styles.name}>{m.name}</div>
                <div className={styles.sub}>
                  {[m.tg ? `@${m.tg}` : null, m.lastSeen === 'только что' ? 'только что' : `${m.lastSeen} назад`].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div className={styles.actions}>
                <IconButton icon="check" label={`Принять: ${m.name}`} variant="success" size="md" onClick={() => onApprove(m)} />
                <IconButton icon="close" label={`Отклонить: ${m.name}`} variant="danger" size="md" onClick={() => onDecline(m)} />
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </Card>
  );
}
