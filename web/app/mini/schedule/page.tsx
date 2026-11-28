'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Caption, Card, ChipButton, EmptyState, Segmented } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useOrgEvents, type ApiEvent } from '../../_lib/api/events';
import { zoned } from '../../_lib/api/format';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { scheduleCard, scheduleStatus, weekDays } from '../_lib/schedule';
import { useScheduleView, type ScheduleMode, type ScheduleWhen } from '../_lib/scheduleView';
import { addDaysKey, dayTitle, plural, thisWeek, weekOf, weekRange, weeksBetween } from '../mini.data';
import { useGroup } from '../mini.store';
import { MINI_ROUTES, eventRoute } from '../routes';
import { ScheduleCard } from './_components/ScheduleCard/ScheduleCard';
import { WeekStrip } from './_components/WeekStrip/WeekStrip';
import styles from './Schedule.module.css';
import { ListSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

type Mode = ScheduleMode;
type When = ScheduleWhen;

/** Сколько недель вперёд можно листать, даже если событий там ещё нет. */
const MIN_WEEKS_AHEAD = 1;

/** Название недели в ленте: «Эта неделя», «Следующая неделя», «Через 2 недели». */
const weekName = (n: number) => (n === 0 ? 'Эта неделя' : n === 1 ? 'Следующая неделя' : `Через ${n} ${plural(n, ['неделю', 'недели', 'недель'])}`);

/** Расписание группы (решение 25.11.2026). «Все игры» — лента дней недели (стрелки и свайп, следующие недели)
 *  и игры выбранного дня карточками; «Мои записи» — мои предстоящие игры группы по дням, и только здесь —
 *  «Прошедшие» с отметкой о посещении. С главной — плитка «Расписание». */
export default function SchedulePage() {
  const router = useRouter();
  const { group } = useGroup();
  // Выбор вкладки, недели и дня помнится: «Назад» из игры возвращает туда же
  const [mode, setMode] = useScheduleView('mode');
  const [when, setWhen] = useScheduleView('when');
  const list = useOrgEvents(group?.id, 'upcoming');
  const pastList = useOrgEvents(mode === 'mine' && when === 'past' ? group?.id : undefined, 'past');

  const events = useMemo(() => (list.data?.items ?? []).filter(e => !e.cancelled), [list.data]);
  const tz = events[0]?.dto.timezone;
  const current = thisWeek(tz);
  const today = zoned(new Date(), tz).key;
  const todayIndex = weeksBetween(current, today) === 0 ? (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7 : 0;
  const last = events.length ? weeksBetween(current, weekOf(events[events.length - 1].dayKey)) : 0;
  const maxWeek = Math.max(MIN_WEEKS_AHEAD, last);

  const [week, setWeek] = useScheduleView('week');
  const [day, setDay] = useScheduleView('day');
  const weekKey = addDaysKey(current, week * 7);
  const days = weekDays(weekKey, today, events);
  // На этой неделе — сегодня; на другой — первый день с игрой
  const selected = day ?? (week === 0 ? todayIndex : Math.max(0, days.findIndex(d => d.mark)));
  const dayKey = days[selected].key;
  const dayEvents = events.filter(e => e.dayKey === dayKey);
  const nextGame = events.find(e => e.dayKey > dayKey);

  const pickWeek = (w: number) => {
    setWeek(w);
    setDay(null);
  };
  const jumpTo = (e: ApiEvent) => {
    const w = weeksBetween(current, weekOf(e.dayKey));
    setWeek(w);
    setDay(weekDays(addDaysKey(current, w * 7), today, events).findIndex(d => d.key === e.dayKey));
  };

  const mine =
    when === 'past'
      ? (pastList.data?.items ?? []).filter(e => e.dto.myBooking && !e.cancelled)
      : events.filter(e => e.dto.myBooking || e.dto.myWaitlist);
  const groups: { key: string; items: ApiEvent[] }[] = [];
  for (const e of mine) {
    const g = groups[groups.length - 1];
    if (g?.key === e.dayKey) g.items.push(e);
    else groups.push({ key: e.dayKey, items: [e] });
  }
  const upcomingMine = events.filter(e => e.dto.myBooking || e.dto.myWaitlist).length;

  const cards = (items: ApiEvent[]) => (
    <div className={styles.cards}>
      {items.map(e => (
        <ScheduleCard key={e.id} event={scheduleCard(e)} status={scheduleStatus(e)} onClick={() => router.push(eventRoute(e.id, 'schedule'))} />
      ))}
    </div>
  );

  return (
    <MiniPage title="Расписание" sub={group?.name} back={MINI_ROUTES.home}>
      {list.error && !list.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="calendar"
            tone="rose"
            title="Не удалось загрузить расписание"
            description={errorText(list.error)}
            actions={<Button size="sm" onClick={() => void list.refetch()}>Повторить</Button>}
          />
        </Card>
      ) : !list.data ? (
        <ListSkeleton lead="badge" rows={4} label="Загружаем расписание" />
      ) : (
        <>
          <Segmented
            aria-label="Что показать"
            fullWidth
            value={mode}
            onChange={(v: Mode) => setMode(v)}
            options={[
              { value: 'all', label: 'Все игры' },
              { value: 'mine', label: 'Мои записи', count: upcomingMine || undefined },
            ]}
          />

          {mode === 'all' ? (
            <>
              <WeekStrip
                week={week}
                min={0}
                max={maxWeek}
                day={selected}
                onWeek={pickWeek}
                onDay={setDay}
                className={styles.strip}
                title={w => ({ name: weekName(w), range: weekRange(addDaysKey(current, w * 7)) })}
                days={w => weekDays(addDaysKey(current, w * 7), today, events)}
              />
              <div className={styles.dayHead}>
                <Caption as="h2" tone="mute">
                  {dayTitle(dayKey)}
                </Caption>
                {dayEvents.length ? (
                  <span className={styles.dayCount}>
                    {dayEvents.length} {plural(dayEvents.length, ['игра', 'игры', 'игр'])}
                  </span>
                ) : null}
              </div>
              {dayEvents.length ? (
                cards(dayEvents)
              ) : (
                <Card variant="paper" className={styles.dayEmpty}>
                  <span className={styles.dayEmptyTitle}>{events.length ? 'В этот день игр нет' : 'Организатор ещё не опубликовал расписание'}</span>
                  {nextGame ? (
                    <>
                      <span className={styles.dayEmptyNext}>
                        Ближайшая — {dayTitle(nextGame.dayKey).toLowerCase()}, {nextGame.t}
                      </span>
                      <Button size="sm" variant="ghost" icon="arrowR" iconPosition="right" onClick={() => jumpTo(nextGame)} fullWidth className={styles.dayEmptyGo}>
                        Перейти к игре
                      </Button>
                    </>
                  ) : null}
                </Card>
              )}
            </>
          ) : (
            <>
              <div className={styles.chips}>
                <ChipButton selected={when === 'upcoming'} onClick={() => setWhen('upcoming')}>
                  Предстоящие
                </ChipButton>
                <ChipButton selected={when === 'past'} onClick={() => setWhen('past')}>
                  Прошедшие
                </ChipButton>
              </div>
              {when === 'past' && !pastList.data ? (
                <ListSkeleton lead="badge" rows={3} label="Загружаем прошедшие" />
              ) : groups.length ? (
                groups.map(g => (
                  <section key={g.key} className={styles.group}>
                    <Caption as="h2" tone="mute" className={styles.groupHead}>
                      {dayTitle(g.key)}
                    </Caption>
                    {cards(g.items)}
                  </section>
                ))
              ) : (
                <Card variant="paper" className={`${styles.dayEmpty} ${styles.mineEmpty}`}>
                  <span className={styles.dayEmptyTitle}>{when === 'past' ? 'Прошедших игр пока нет' : 'Вы пока никуда не записаны'}</span>
                  {when === 'upcoming' ? (
                    <Button size="sm" variant="ghost" icon="arrowR" iconPosition="right" onClick={() => setMode('all')}>
                      Выбрать игру в расписании
                    </Button>
                  ) : null}
                </Card>
              )}
            </>
          )}
        </>
      )}
    </MiniPage>
  );
}
