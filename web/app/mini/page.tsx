'use client';

import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, Heading, IconButton, Notice, Skeleton, SkeletonGroup, useActionSheet } from '@volley/design-system';
import { errorText } from '../_lib/api/client';
import { useOrgEvents, type ApiEvent } from '../_lib/api/events';
import { useMe } from '../_lib/api/me';
import { setCurrentOrg, useCabinetOrgs } from '../cabinet/org.store';
import { unreadOf, useFeed } from '../_lib/api/feed';
import { useMySubs, useUnpaid, type MySub } from '../_lib/api/player';
import { dayLabel, zoned } from '../_lib/api/format';
import { MiniPage } from './_components/MiniPage/MiniPage';
import { GroupSwitch } from './_components/GroupSwitch/GroupSwitch';
import { GroupCatalog } from './_components/GroupCatalog/GroupCatalog';
import { EmptyCourt } from './_components/EmptyCourt/EmptyCourt';
import { OrgAvatar } from '../_components/OrgAvatar/OrgAvatar';
import { NextGameHero, type NextGameStatus } from './_components/NextGameHero/NextGameHero';
import { ScheduleTile } from './_components/ScheduleTile/ScheduleTile';
import { SubTile, type SubTileProps } from './_components/SubTile/SubTile';
import { dateLabel, plural, roleLabel, thisWeek } from './mini.data';
import { weekDays } from './_lib/schedule';
import { resetScheduleView } from './_lib/scheduleView';
import { unpaidText } from './_lib/unpaid';
import { currentSub, pastSubs, useSubsVisible } from './_lib/subs';
import { setGroup, useGroup } from './mini.store';
import { MINI_ROUTES, eventRoute } from './routes';
import styles from './Home.module.css';

/** Главная игрока: ближайшая игра (своя запись — первой), справа — абонемент (если группа их продаёт) и плитка
 *  «Расписание» с днями текущей недели (GET /orgs/:id/events?filter=upcoming). Группы — из /me, переключатель — шторкой. */
export default function PlayerHomePage() {
  const router = useRouter();
  const openSheet = useActionSheet();
  const me = useMe().data;
  const { group, groups, isLoading } = useGroup();
  const managed = useCabinetOrgs().orgs;
  // Своя группа есть хоть где-то — для карточки «Вы пока не в группе»
  const manages = managed.length > 0;
  // Активная группа под управлением (владелец / организатор, не заблокирован) — только тогда строка «Управление группой»
  const managedCurrent = managed.find(o => o.id === group?.id);
  const list = useOrgEvents(group?.id, 'upcoming');
  const subs = useMySubs(group?.id).data ?? [];
  // Плитка абонемента — по тому же правилу, что вкладка «Абонементы»: группа продаёт хотя бы один план
  const subsVisible = useSubsVisible();
  const unread = unreadOf(useFeed('player').data?.items).length > 0;
  const unpaid = (useUnpaid().data ?? []).filter(g => g.orgId === group?.id);

  const events = (list.data?.items ?? []).filter(e => !e.cancelled);
  const next = events.find(e => e.dto.myBooking) ?? events[0];
  // Плитка «Расписание» (решение 25.11.2026): дни текущей недели — игры группы и мои записи; «На этой неделе» убран
  const tz = events[0]?.dto.timezone;
  const week = thisWeek(tz);
  const days = weekDays(week, zoned(new Date(), tz).key, events);
  const myWeek = events.filter(e => e.dto.myBooking && !e.past && days.some(d => d.key === e.dayKey)).length;
  const scheduleSub = myWeek ? `${myWeek} ${plural(myWeek, ['запись', 'записи', 'записей'])} на неделе` : 'нет записей';
  const subTile = subTileOf(subs);

  // «Мои группы» (решение 25.11.2026, вариант 1 + B): логотип и роль у каждой группы,
  // текущая — светло-синей плашкой; «Управление группой» — серой строкой-ссылкой под списком (25.11.2026: как
  // «Перейти в режим игрока» в «Меню группы», иконка sliders); «Вступить по ссылке» убрана
  const upcoming = list.data?.counts.upcoming;
  const switchGroup = () =>
    openSheet({
      title: 'Мои группы',
      cancelLabel: 'Закрыть',
      items: [
        ...groups.map(g => {
          const role = roleLabel(g.role);
          const current = g.id === group?.id;
          return {
            lead: <OrgAvatar org={{ id: g.id, name: g.name, logo: g.logoUrl ?? undefined }} size="lg" label={false} />,
            label: g.name,
            description: current && upcoming !== undefined ? `${role} · ${upcoming} ${plural(upcoming, ['игра', 'игры', 'игр'])} впереди` : role,
            checked: current,
            onSelect: () => setGroup(g.id),
          };
        }),
        // Плитка — только если человек администратор АКТИВНОЙ группы, и ведёт в неё же, а не в последнюю
        // открытую в режиме организатора (25.11.2026). Игроку «Создать свою группу» здесь не показываем.
        ...(managedCurrent
          ? [{
              variant: 'link' as const,
              icon: 'sliders' as const,
              label: 'Управление группой',
              onSelect: () => {
                setCurrentOrg(managedCurrent);
                router.push(MINI_ROUTES.org);
              },
            }]
          : []),
      ],
    });

  // Без группы — каталог групп города: вступить можно прямо отсюда
  if (!group) {
    return (
      <MiniPage tabs="player" lead={isLoading ? <GroupSwitchSkeleton /> : undefined}>
        {isLoading ? <HomeSkeleton /> : (
          <>
            <Card variant="paper" className={styles.intro}>
              <EmptyState
                size="sm"
                icon="users"
                title="Вы пока не в группе"
                description="Выберите группу в своём городе или откройте ссылку-приглашение организатора."
                actions={
                  // Своя группа есть, а в чужих не состоит — сразу в режим организатора
                  manages ? (
                    <Button size="sm" icon="sliders" onClick={() => router.push(MINI_ROUTES.org)}>
                      Управление группой
                    </Button>
                  ) : undefined
                }
              />
            </Card>
            <GroupCatalog />
          </>
        )}
      </MiniPage>
    );
  }

  return (
    <MiniPage
      tabs="player"
      lead={
        <GroupSwitch
          org={{ id: group.id, name: group.name, logo: group.logoUrl ?? undefined }}
          sub={list.data ? `${list.data.counts.upcoming} ${plural(list.data.counts.upcoming, ['игра', 'игры', 'игр'])} впереди` : roleLabel(group.role)}
          onClick={switchGroup}
        />
      }
      actions={<IconButton icon="bell" label="Уведомления" badge={unread} size="lg" onClick={() => router.push(MINI_ROUTES.notifications)} />}
    >
      {unpaid.length ? (
        <Notice
          tone="amber"
          icon="wallet"
          title={unpaid.length > 1 ? 'Оплатите прошлые игры' : 'Оплатите прошлую игру'}
          actions={
            <Button size="sm" onClick={() => router.push(eventRoute(unpaid[0].eventId))}>
              К оплате
            </Button>
          }
          className={styles.unpaid}
        >
          {unpaidText(unpaid)}. Пока не оплатите, записаться на новые игры нельзя.
        </Notice>
      ) : null}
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
        <HomeSkeleton />
      ) : !next ? (
        <EmptyCourt title="Расписания ещё нет" description="Организатор ещё не опубликовал расписание." />
      ) : (
        <>
          {me ? <p className={styles.hello}>Привет, {me.user.firstName}</p> : null}
          <Heading as="h2" size="2xl" font="body" className={styles.h2}>
            {next.dto.myBooking ? 'Ваша ближайшая игра' : 'Ближайшая игра'}
          </Heading>

          <div className={styles.bento}>
            <NextGameHero
              game={{ date: dateLabel(next), time: next.t, title: next.m, venue: next.venue, taken: next.dto.seatsTaken, capacity: next.dto.capacity }}
              status={heroStatus(next)}
              onClick={() => router.push(eventRoute(next.id))}
            />
            {subsVisible ? (
              <SubTile {...subTile} onClick={() => router.push(MINI_ROUTES.subs)} />
            ) : null}
            <ScheduleTile days={days} sub={scheduleSub} compact={subsVisible} onOpen={() => {
                resetScheduleView();
                router.push(MINI_ROUTES.schedule);
              }} />
          </div>
        </>
      )}
    </MiniPage>
  );
}

/** Плитка абонемента (решение 26.11.2026, вариант A) — по тем же правилам, что «Мои абонементы»: действующий
 *  (+ очередь) → ждёт подтверждения оплаты → последний закончившийся (аннулированный не считается) → нет. */
function subTileOf(subs: MySub[]): Omit<SubTileProps, 'onClick'> {
  const sessions = (s: MySub) => (s.kind === 'unlimited' ? null : s.sessionsTotal);
  const current = currentSub(subs);
  // Оплаченные при действующем — по порядку покупки
  const queued = subs.filter(s => s.state === 'queued').reverse();
  if (current) {
    const n = queued.length;
    const foot = n > 1
      ? `ещё ${n} ${plural(n, ['абонемент', 'абонемента', 'абонементов'])}`
      : n === 1
        ? (queued[0].kind === 'unlimited' ? 'дальше безлимит' : `ещё ${queued[0].sessionsTotal} в следующем`)
        : current.expiresAt ? `до ${dayLabel(current.expiresAt)}` : 'без срока';
    return { kind: 'current', total: sessions(current), left: current.sessionsLeft, next: n ? { total: sessions(queued[0]) } : undefined, foot };
  }
  const pending = subs.find(s => s.state === 'pending');
  if (pending) return { kind: 'pending', total: sessions(pending), foot: 'ждёт оплаты' };
  const ended = pastSubs(subs).find(s => s.state !== 'cancelled');
  if (ended) return { kind: 'ended', total: sessions(ended), foot: 'закончился' };
  return { kind: 'empty', total: 8, foot: 'купить абонемент' };
}

/** Участие игрока в ближайшей игре → состояние карточки (синяя / жёлтая / белая). */
function heroStatus(e: ApiEvent): NextGameStatus {
  const w = e.dto.myWaitlist;
  if (e.dto.myBooking) return { kind: 'booked' };
  if (w?.status === 'offered') return { kind: 'offered' };
  if (w) return { kind: 'waitlist', ahead: w.ahead };
  return { kind: 'open' };
}

/** Болванка переключателя группы в шапке: логотип и две строки. */
function GroupSwitchSkeleton() {
  return (
    <span className={styles.skHead} aria-hidden>
      <Skeleton shape="circle" height={40} />
      <span className={styles.skLines}>
        <Skeleton width={140} />
        <Skeleton size="sm" width={80} />
      </span>
    </span>
  );
}

/** Болванка главной: приветствие, заголовок и бенто (ближайшая игра + две плитки) — по раскладке экрана. */
function HomeSkeleton() {
  return (
    <SkeletonGroup label="Загружаем главную">
      <Skeleton size="sm" width={96} className={styles.skHello} />
      <Skeleton size="xl" width={220} className={styles.skH2} />
      <div className={styles.bento}>
        <Card variant="paper" className={styles.skHero}>
          <Skeleton size="sm" width={80} />
          <Skeleton shape="block" width={88} height={34} />
          <Skeleton width="80%" />
          <span className={styles.skGrow} />
          <Skeleton shape="block" height={6} />
          <Skeleton shape="block" height={36} />
        </Card>
        {[0, 1].map(i => (
          <Card key={i} variant="paper" className={styles.skTile}>
            <Skeleton shape="block" width={18} height={18} />
            <Skeleton shape="block" width={56} height={28} className={styles.skNum} />
            <Skeleton size="sm" width={80} />
          </Card>
        ))}
      </div>
    </SkeletonGroup>
  );
}
