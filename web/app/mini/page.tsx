'use client';

import { useRouter } from 'next/navigation';
import { Button, Caption, Card, EmptyState, Heading, Icon, IconButton, List, Meter, Notice, Numeral, useActionSheet } from '@volley/design-system';
import { errorText } from '../_lib/api/client';
import { useOrgEvents } from '../_lib/api/events';
import { useMe } from '../_lib/api/me';
import { useCabinetOrgs } from '../cabinet/org.store';
import { unreadOf, useFeed } from '../_lib/api/feed';
import { useMyBookings, useMySubs, useUnpaid } from '../_lib/api/player';
import { MiniPage } from './_components/MiniPage/MiniPage';
import { GroupSwitch } from './_components/GroupSwitch/GroupSwitch';
import { GroupCatalog } from './_components/GroupCatalog/GroupCatalog';
import { EventRow } from './_components/EventRow/EventRow';
import { Section } from './_components/Section/Section';
import { dateLabel, plural } from './mini.data';
import { playerStatus } from './_lib/status';
import { unpaidText } from './_lib/unpaid';
import { setGroup, useGroup } from './mini.store';
import { MINI_ROUTES, eventRoute } from './routes';
import styles from './Home.module.css';

const ROLE: Record<string, string> = { owner: 'Владелец', organizer: 'Организатор', player: 'Игрок', guest: 'Гость' };

/** Главная игрока: ближайшая игра (своя запись — первой), абонемент, мои записи, расписание группы
 *  (GET /orgs/:id/events?filter=upcoming). Группы — из /me, переключатель — шторкой. */
export default function PlayerHomePage() {
  const router = useRouter();
  const openSheet = useActionSheet();
  const me = useMe().data;
  const { group, groups, isLoading } = useGroup();
  const manages = useCabinetOrgs().orgs.length > 0;
  const list = useOrgEvents(group?.id, 'upcoming');
  const subs = useMySubs(group?.id).data ?? [];
  const mine = useMyBookings('upcoming').data;
  const unread = unreadOf(useFeed('player').data?.items).length > 0;
  const unpaid = (useUnpaid().data ?? []).filter(g => g.orgId === group?.id);

  const events = (list.data?.items ?? []).filter(e => !e.cancelled);
  const next = events.find(e => e.dto.myBooking) ?? events[0];
  const rest = events.filter(e => e !== next);
  const sub = subs.find(s => s.state === 'active' || s.state === 'expiring');
  const myCount = (mine?.bookings.length ?? 0) + (mine?.waitlist.length ?? 0);

  const switchGroup = () =>
    openSheet({
      title: 'Мои группы',
      items: [
        ...groups.map(g => ({ label: g.name, sub: ROLE[g.role] ?? g.role, checked: g.id === group?.id, onSelect: () => setGroup(g.id) })),
        'divider' as const,
        { icon: 'plus' as const, label: 'Вступить по ссылке', onSelect: () => router.push(MINI_ROUTES.join) },
        manages
          ? { icon: 'building' as const, label: 'Управление группой', sub: 'режим организатора', onSelect: () => router.push(MINI_ROUTES.org) }
          : { icon: 'building' as const, label: 'Создать свою группу', onSelect: () => router.push(MINI_ROUTES.newGroup) },
      ],
    });

  // Без группы — каталог групп города: вступить можно прямо отсюда
  if (!group) {
    return (
      <MiniPage tabs="player">
        {isLoading ? null : (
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
                    <Button size="sm" icon="building" onClick={() => router.push(MINI_ROUTES.org)}>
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
          sub={list.data ? `${list.data.counts.upcoming} ${plural(list.data.counts.upcoming, ['игра', 'игры', 'игр'])} впереди` : ROLE[group.role] ?? ''}
          onClick={switchGroup}
        />
      }
      actions={<IconButton icon="bell" label="Уведомления" badge={unread} onClick={() => router.push(MINI_ROUTES.notifications)} />}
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
      ) : !list.data ? null : !next ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="calendar"
            title="Тренировок пока нет"
            description="Организатор ещё не опубликовал расписание. Как только появится событие, бот пришлёт уведомление."
          />
        </Card>
      ) : (
        <>
          {me ? <p className={styles.hello}>Привет, {me.user.firstName}</p> : null}
          <Heading as="h2" size="2xl" font="body" className={styles.h2}>
            {next.dto.myBooking ? 'Ваша ближайшая игра' : 'Ближайшая игра'}
          </Heading>

          <div className={styles.bento}>
            <Card as="button" type="button" variant="hero" className={styles.hero} onClick={() => router.push(eventRoute(next.id))}>
              <Caption tone="onHero">{dateLabel(next)}</Caption>
              <Numeral as="div" size="6xl" className={styles.heroTime}>
                {next.t}
              </Numeral>
              <span className={styles.heroTitle}>{next.m}</span>
              <span className={styles.heroVenue}>{next.venue}</span>
              <span className={styles.heroSeats}>
                <Meter value={next.meter} onHero label="Занято мест" />
                <span className={styles.heroCount}>
                  <span>занято</span>
                  <span className={styles.heroValue}>
                    <Numeral size="md">{next.main}</Numeral>
                  </span>
                </span>
              </span>
            </Card>
            <Card as="button" type="button" variant="warm" className={styles.tile} onClick={() => router.push(MINI_ROUTES.subs)}>
              <Icon name="ticket" size={18} className={styles.tileIconWarm} />
              <span>
                <Numeral as="div" size="3xl">
                  {!sub ? '—' : sub.kind === 'unlimited' ? '∞' : `${sub.sessionsLeft}/${sub.sessionsTotal}`}
                </Numeral>
                <span className={styles.tileLabel}>{sub ? (sub.kind === 'unlimited' ? 'безлимит' : 'сессий осталось') : 'нет абонемента'}</span>
              </span>
            </Card>
            <Card as="button" type="button" variant="paper" className={styles.tile} onClick={() => router.push(MINI_ROUTES.bookings)}>
              <Icon name="calendar" size={18} className={styles.tileIcon} />
              <span>
                <Numeral as="div" size="3xl">
                  {mine ? myCount : '—'}
                </Numeral>
                <span className={styles.tileLabel}>{plural(myCount, ['моя запись', 'мои записи', 'моих записей'])}</span>
              </span>
            </Card>
          </div>

          {rest.length ? (
            <Section title="Расписание">
              <List>
                {rest.map(e => (
                  <EventRow key={e.id} event={e} status={playerStatus(e)} onClick={() => router.push(eventRoute(e.id))} />
                ))}
              </List>
            </Section>
          ) : null}
        </>
      )}
    </MiniPage>
  );
}
