'use client';

import { useState, type KeyboardEvent } from 'react';
import { useParams } from 'next/navigation';
import { Avatar, Button, Caption, Card, Chip, EmptyState, FileButton, Notice, Segmented, TextArea, useToast } from '@volley/design-system';
import { errorText, isApiError } from '../../../_lib/api/client';
import { initialsOf, toneOf } from '../../../_lib/api/format';
import { useSupportAction, useSupportThread, type SupportThread } from '../../../_lib/api/admin';
import { AdminPage } from '../../_components/AdminPage/AdminPage';
import { ADMIN_ROUTES, dateLabel, dateTimeLabel, SUPPORT_STATUS } from '../../admin.data';
import { SupportChat } from '../_components/SupportChat/SupportChat';
import styles from '../Support.module.css';
import admin from '../../Admin.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

const ROLE: Record<SupportThread['groups'][number]['role'], string> = { owner: 'Владелец', organizer: 'Организатор', player: 'Игрок', guest: 'Гость' };
type Mode = 'reply' | 'note';

/** Ответ или заметка: Ctrl/⌘+Enter — отправить; файл — сразу (с текстом поля как подписью). */
function Composer({ thread }: { thread: SupportThread }) {
  const toast = useToast();
  const act = useSupportAction();
  const [mode, setMode] = useState<Mode>('reply');
  const [text, setText] = useState('');
  const note = mode === 'note';

  const done = (m: { error: string | null } | undefined) => {
    setText('');
    if (m?.error) toast(`Не доставлено: ${m.error}`, { tone: 'danger' });
  };
  const send = () => {
    const t = text.trim();
    if (!t || act.isPending) return;
    act.mutate({ kind: 'reply', threadId: thread.id, text: t, note }, { onSuccess: done, onError: e => toast(errorText(e), { tone: 'danger' }) });
  };
  const sendFile = (file: File) => {
    if (file.size > 10 * 1024 * 1024) return void toast('Файл больше 10 МБ', { tone: 'danger' });
    act.mutate({ kind: 'file', threadId: thread.id, file, caption: text.trim() }, { onSuccess: done, onError: e => toast(errorText(e), { tone: 'danger' }) });
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className={styles.composer}>
      <Segmented
        aria-label="Что отправить"
        options={[
          { value: 'reply', label: 'Ответ пользователю' },
          { value: 'note', label: 'Заметка для своих' },
        ]}
        value={mode}
        onChange={v => setMode(v as Mode)}
      />
      <TextArea
        aria-label={note ? 'Заметка' : 'Ответ'}
        placeholder={note ? 'Заметку видят только админы' : 'Ответ придёт пользователю в Telegram от имени бота'}
        rows={3}
        maxLength={4000}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={onKey}
      />
      <div className={styles.composerBar}>
        {note ? null : (
          <FileButton variant="ghost" size="sm" icon="paperclip" onFile={sendFile} disabled={act.isPending}>
            Файл
          </FileButton>
        )}
        <span className={styles.hint}>Ctrl + Enter — отправить</span>
        <Button size="sm" variant={note ? 'ghost' : 'primary'} icon="send" onClick={send} disabled={!text.trim() || act.isPending}>
          {act.isPending ? 'Отправляем…' : note ? 'Сохранить заметку' : 'Отправить'}
        </Button>
      </div>
    </div>
  );
}

/** Кто пишет: Telegram, статусы, группы с ролями, ссылки в админку. */
function UserPanel({ thread }: { thread: SupportThread }) {
  const u = thread.user;
  return (
    <Card variant="paper" className={styles.side}>
      <div className={styles.person}>
        <Avatar size="lg" tone={toneOf(u.id)} src={u.photoUrl ?? undefined} aria-label={u.name}>
          {initialsOf(u.name)}
        </Avatar>
        <div className={admin.cell}>
          <span className={admin.name}>{u.name}</span>
          {u.tg ? (
            <a href={`https://t.me/${u.tg}`} target="_blank" rel="noreferrer" className={styles.link}>
              @{u.tg}
            </a>
          ) : (
            <span className={admin.muted}>без ника</span>
          )}
        </div>
      </div>
      {u.isAdmin || u.blockedAt || u.botBlockedAt ? (
        <div className={admin.chips}>
          {u.isAdmin ? <Chip tone="solid">админ</Chip> : null}
          {u.blockedAt ? <Chip tone="rose">заблокирован с {dateLabel(u.blockedAt)}</Chip> : null}
          {u.botBlockedAt ? <Chip tone="amber">бот остановлен</Chip> : null}
        </div>
      ) : null}
      <dl className={styles.facts}>
        <dt>Telegram id</dt>
        <dd>{u.tgId}</dd>
        <dt>С нами с</dt>
        <dd>{dateLabel(u.createdAt)}</dd>
        <dt>Обращение</dt>
        <dd>с {dateLabel(thread.createdAt)}</dd>
        <dt>Бот</dt>
        <dd>{thread.bot === 'support' ? 'поддержки' : 'основной'}</dd>
        {thread.source ? (
          <>
            <dt>Откуда</dt>
            <dd>{thread.source}</dd>
          </>
        ) : null}
        {thread.resolvedAt ? (
          <>
            <dt>Решено</dt>
            <dd>{dateTimeLabel(thread.resolvedAt)}</dd>
          </>
        ) : null}
      </dl>
      <div className={styles.groups}>
        <Caption tone="mute">Группы</Caption>
        {thread.groups.length ? (
          thread.groups.map(g => (
            <Card key={g.orgId} variant="tone" radius="btn" className={styles.group}>
              <a href={`/${g.slug}`} target="_blank" rel="noreferrer" className={styles.groupName}>
                {g.name}
              </a>
              <span className={admin.muted}>
                {ROLE[g.role]} · {g.city}
                {g.blocked ? ' · заблокирована' : ''}
              </span>
            </Card>
          ))
        ) : (
          <span className={admin.muted}>Не состоит в группах</span>
        )}
      </div>
      <Button variant="ghost" size="sm" icon="clock" href={`${ADMIN_ROUTES.audit}?actor=${u.id}`}>
        Действия в журнале
      </Button>
    </Card>
  );
}

/** Обращение — GET /admin/support/threads/:id: переписка (обновляется раз в 5 с), ответ / заметка / файл,
 *  статус «Решено» ↔ «В работе», справа — кто пишет. */
export default function AdminSupportThreadPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const thread = useSupportThread(id);
  const act = useSupportAction();
  const back = { href: ADMIN_ROUTES.support, label: 'Все обращения' };
  const t = thread.data;

  if (!t && thread.isLoading) {
    return (
      <AdminPage title="Обращение" back={back}>
        <ListSkeleton rows={5} label="Загружаем обращение" />
      </AdminPage>
    );
  }

  if (!t) {
    return (
      <AdminPage title="Обращение" back={back}>
        <Card variant="paper" className={admin.emptyCard}>
          <EmptyState
            icon="chat"
            tone={thread.error ? 'rose' : undefined}
            title={isApiError(thread.error, 404) ? 'Обращение не найдено' : 'Не удалось загрузить обращение'}
            description={thread.error && !isApiError(thread.error, 404) ? errorText(thread.error) : undefined}
            actions={
              thread.error && !isApiError(thread.error, 404) ? (
                <Button size="sm" onClick={() => void thread.refetch()}>
                  Повторить
                </Button>
              ) : undefined
            }
          />
        </Card>
      </AdminPage>
    );
  }

  const st = SUPPORT_STATUS[t.status];
  const setStatus = (status: SupportThread['status']) =>
    act.mutate(
      { kind: 'status', threadId: t.id, status },
      { onSuccess: () => toast(status === 'resolved' ? 'Обращение решено' : 'Обращение снова в работе'), onError: e => toast(errorText(e), { tone: 'danger' }) },
    );

  return (
    <AdminPage
      title={t.user.name}
      sub={
        <>
          {st.label}
          {t.waiting ? ' · ждёт ответа' : ''}
        </>
      }
      back={back}
      className={styles.threadPage}
      actions={
        t.status === 'resolved' ? (
          <Button size="sm" variant="ghost" onClick={() => setStatus('in_progress')} disabled={act.isPending}>
            Вернуть в работу
          </Button>
        ) : (
          <Button size="sm" icon="check" onClick={() => setStatus('resolved')} disabled={act.isPending}>
            Решено
          </Button>
        )
      }
    >
      <div className={styles.layout}>
        <Card variant="paper" className={styles.chat}>
          <SupportChat messages={t.messages} />
          {t.bot === 'main' && t.user.botBlockedAt ? (
            <Notice icon="bell" tone="amber" title="Пользователь остановил бота" className={styles.notice}>
              Ответ, скорее всего, не дойдёт — пока он снова не запустит бота.
            </Notice>
          ) : null}
          <Composer thread={t} />
        </Card>
        <UserPanel thread={t} />
      </div>
    </AdminPage>
  );
}
