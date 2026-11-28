'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Avatar, Button, Card, Chip, EmptyState, Field, Segmented } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useSupportThreads, type SupportCounts, type SupportFilter, type SupportThreadItem } from '../../_lib/api/admin';
import { AdminPage } from '../_components/AdminPage/AdminPage';
import { agoLabel, initialsOf, toneOf } from '../../_lib/api/format';
import { ADMIN_ROUTES, ATTACHMENT_LABEL, dateTimeLabel, SUPPORT_STATUS } from '../admin.data';
import styles from './Support.module.css';
import admin from '../Admin.module.css';
import { CardsSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

const tabs = (c: SupportCounts | undefined): { value: SupportFilter; label: string }[] => {
  const n = (v: number | undefined) => (v ? ` · ${v}` : '');
  return [
    { value: 'open', label: `Открытые${n(c && c.new + c.inProgress)}` },
    { value: 'new', label: `Новые${n(c?.new)}` },
    { value: 'in_progress', label: `В работе${n(c?.inProgress)}` },
    { value: 'resolved', label: 'Решённые' },
    { value: 'all', label: 'Все' },
  ];
};

/** Превью последнего сообщения: «Поддержка: …», вложение — словом. */
function preview(t: SupportThreadItem) {
  const l = t.last;
  if (!l) return '';
  const body = l.text || (l.attachment ? ATTACHMENT_LABEL[l.attachment] : '');
  return `${l.kind === 'agent' ? 'Поддержка: ' : ''}${l.attachment && l.text ? `${ATTACHMENT_LABEL[l.attachment]} · ` : ''}${body}`;
}

function ThreadCard({ t }: { t: SupportThreadItem }) {
  const st = SUPPORT_STATUS[t.status];
  return (
    <Link href={`${ADMIN_ROUTES.support}/${t.id}`} className={styles.cardLink}>
      <Card variant="paper" className={styles.card}>
        <div className={styles.cardHead}>
          <Avatar size="md" tone={toneOf(t.user.id)} src={t.user.photoUrl ?? undefined} aria-label={t.user.name}>
            {initialsOf(t.user.name)}
          </Avatar>
          <div className={admin.cell}>
            <span className={admin.name}>{t.user.name}</span>
            <span className={admin.muted}>{t.user.tg ? `@${t.user.tg}` : 'без ника'}</span>
          </div>
          <Chip tone={st.tone} className={styles.status}>
            {st.label}
          </Chip>
        </div>
        <p className={styles.preview}>{preview(t) || '—'}</p>
        <div className={styles.cardFoot}>
          {t.waiting && t.lastUserAt ? <Chip tone="amber">Ждёт ответа · {agoLabel(t.lastUserAt)}</Chip> : null}
          {t.user.blocked ? <Chip tone="rose">заблокирован</Chip> : null}
          <span className={admin.muted}>
            {t.last ? dateTimeLabel(t.last.createdAt) : dateTimeLabel(t.createdAt)}
            {t.source ? ` · ${t.source}` : ''}
          </span>
        </div>
      </Card>
    </Link>
  );
}

/** Поддержка — GET /admin/support/threads: обращения карточками, ждущие ответа — сверху.
 *  Пользователь пишет боту в личку; карточка ведёт в переписку (/admin/support/<id>). */
export default function AdminSupportPage() {
  const [status, setStatus] = useState<SupportFilter>('open');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const list = useSupportThreads(status, query);
  const rows = list.data?.items ?? [];

  return (
    <AdminPage title="Поддержка" sub="Пользователи пишут боту — отвечайте здесь, ответ придёт им в Telegram">
      <div className={admin.toolbar}>
        <Segmented aria-label="Статус обращений" options={tabs(list.data?.counts)} value={status} onChange={v => setStatus(v as SupportFilter)} />
        <Field size="sm" icon="search" aria-label="Поиск по имени и нику" placeholder="Имя или @ник" value={q} onChange={e => setQ(e.target.value)} className={admin.search} />
      </div>
      {list.error && !list.data ? (
        <Card variant="paper" className={admin.emptyCard}>
          <EmptyState
            icon="chat"
            tone="rose"
            title="Не удалось загрузить обращения"
            description={errorText(list.error)}
            actions={
              <Button size="sm" onClick={() => void list.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : rows.length ? (
        <div className={styles.grid}>
          {rows.map(t => (
            <ThreadCard key={t.id} t={t} />
          ))}
        </div>
      ) : list.isLoading ? (
        <CardsSkeleton count={4} columns={2} label="Загружаем обращения" />
      ) : (
        <Card variant="paper" className={admin.emptyCard}>
          <EmptyState
            icon="chat"
            title={query ? 'Никого не нашли' : status === 'open' ? 'Открытых обращений нет' : 'Обращений нет'}
            description={query ? undefined : 'Когда пользователь напишет боту, обращение появится здесь, а вам придёт уведомление в Telegram.'}
          />
        </Card>
      )}
    </AdminPage>
  );
}
