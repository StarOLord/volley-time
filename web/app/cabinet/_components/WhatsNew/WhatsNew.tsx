'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Caption, Chip, Drawer, EmptyState, Segmented, type ChipTone } from '@volley/design-system';
import type { Schemas } from '@volley/api-client';
import { api, unwrap } from '../../../_lib/api/client';
import { TextSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';
import styles from './WhatsNew.module.css';

/* «Что нового» — кнопка в шапке кабинета и боковая панель со списком изменений после выкаток в прод.
   Список пишет CI после деплоя (scripts/changelog → GET /changelog). Прочитанное — в браузере: время
   последней просмотренной выкатки; новее — точка на кнопке и у даты. Описание — pages/cabinet.md → «Что нового». */

type Release = Schemas['ChangelogDto']['items'][number];
type Kind = Release['notes'][number]['kind'];
type Filter = 'all' | Kind;

const KINDS: { kind: Kind; label: string; tone: ChipTone }[] = [
  { kind: 'new', label: 'Новое', tone: 'grass' },
  { kind: 'improved', label: 'Улучшили', tone: 'flame' },
  { kind: 'fixed', label: 'Исправили', tone: 'amber' },
];

const SEEN_KEY = 'vt:whats-new:seen';
const readSeen = () => {
  try {
    return Number(window.localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
};
const writeSeen = (at: number) => {
  try {
    window.localStorage.setItem(SEEN_KEY, String(at));
  } catch {
    /* приватный режим — точка просто останется до перезагрузки */
  }
};

function useChangelog() {
  return useQuery({
    queryKey: ['changelog'],
    queryFn: () => unwrap(api.GET('/api/v1/changelog', { params: { query: { limit: 20 } } })),
    staleTime: 10 * 60_000,
  });
}

const DAY = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const DAY_YEAR = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return (d.getFullYear() === new Date().getFullYear() ? DAY : DAY_YEAR).format(d);
};

/** Выкатки одного дня — одним блоком: дата, затем разделы «Новое / Улучшили / Исправили». */
function groupByDay(items: Release[]) {
  const days: { day: string; at: number; versions: string[]; notes: Release['notes'] }[] = [];
  for (const r of items) {
    const day = dayOf(r.publishedAt);
    const at = Date.parse(r.publishedAt);
    const last = days[days.length - 1];
    if (last?.day === day) {
      last.notes = [...last.notes, ...r.notes];
      last.at = Math.max(last.at, at);
      if (r.version) last.versions.push(r.version);
    } else days.push({ day, at, versions: r.version ? [r.version] : [], notes: r.notes });
  }
  return days;
}

/** Кнопка «Что нового» + панель. Точка на кнопке — есть выкатка новее просмотренной. */
export function WhatsNew() {
  const { data, isLoading, error, refetch } = useChangelog();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  // Время просмотра читается после монтирования (на сервере localStorage нет)
  const [seenAt, setSeenAt] = useState<number | null>(null);
  // Что было непрочитанным в момент открытия — точки у дат держатся, пока панель открыта
  const [unreadSince, setUnreadSince] = useState(0);
  useEffect(() => setSeenAt(readSeen()), []);

  const items = data?.items ?? [];
  const latest = items[0] ? Date.parse(items[0].publishedAt) : 0;
  const hasNew = seenAt !== null && latest > seenAt;

  const openPanel = () => {
    setUnreadSince(seenAt ?? 0);
    setOpen(true);
    if (latest) {
      writeSeen(latest);
      setSeenAt(latest);
    }
  };

  const days = useMemo(() => groupByDay(items), [items]);
  const visible = days
    .map(d => ({ ...d, notes: filter === 'all' ? d.notes : d.notes.filter(n => n.kind === filter) }))
    .filter(d => d.notes.length);

  return (
    <>
      <Button variant="ghost" icon="sparkle" badge={hasNew} onClick={openPanel} aria-haspopup="dialog">
        Что нового
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Что нового"
        toolbar={
          items.length ? (
            <Segmented<Filter>
              aria-label="Какие изменения показать"
              fullWidth
              options={[{ value: 'all', label: 'Все' }, ...KINDS.map(k => ({ value: k.kind, label: k.label }))]}
              value={filter}
              onChange={setFilter}
            />
          ) : undefined
        }
      >
        {isLoading ? (
          <TextSkeleton lines={6} label="Загружаем список изменений" />
        ) : error && !data ? (
          <EmptyState
            icon="sparkle"
            tone="rose"
            title="Не удалось загрузить"
            description="Проверьте соединение и попробуйте ещё раз."
            actions={<Button size="sm" onClick={() => void refetch()}>Повторить</Button>}
          />
        ) : !items.length ? (
          <EmptyState
            icon="sparkle"
            title="Пока пусто"
            description="После следующего обновления Volley Time здесь появится, что изменилось — простыми словами."
          />
        ) : !visible.length ? (
          <EmptyState icon="sparkle" title="Таких изменений пока нет" description="Выберите «Все», чтобы увидеть весь список." />
        ) : (
          <div className={styles.days}>
            {visible.map(d => (
              <section key={d.day} className={styles.day} aria-label={d.day}>
                <Caption as="h3" tone="mute" className={styles.date}>
                  {d.day}
                  {d.versions.length ? ` · версия ${d.versions.join(', ')}` : ''}
                  {d.at > unreadSince ? <span className={styles.unread} aria-label="новое" /> : null}
                </Caption>
                {KINDS.map(k => {
                  const notes = d.notes.filter(n => n.kind === k.kind);
                  if (!notes.length) return null;
                  return (
                    <Fragment key={k.kind}>
                      <div className={styles.kind}>
                        <Chip tone={k.tone} pill>{k.label}</Chip>
                      </div>
                      <ul className={styles.notes}>
                        {notes.map((n, i) => (
                          <li key={i} className={styles.note}>
                            <span className={styles.title}>{n.title}</span>
                            {n.text ? <span className={styles.text}>{n.text}</span> : null}
                            {n.points?.length ? (
                              <ul className={styles.points}>
                                {n.points.map((p, j) => <li key={j}>{p}</li>)}
                              </ul>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </Fragment>
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </Drawer>
    </>
  );
}
