'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Caption, Card, EmptyState, Heading, Icon, IconButton, List, Numeral, Skeleton, ToneIcon, useToast, type IconName } from '@volley/design-system';
import { useInviteLink } from '../../cabinet/members/members.api';
import { useCabinetOrgs } from '../../cabinet/org.store';
import type { EntryKind } from '../../cabinet/ledger/ledger.data';
import { errorText } from '../../_lib/api/client';
import { useOrgEvents } from '../../_lib/api/events';
import { unreadOf, useFeed } from '../../_lib/api/feed';
import { useLedger, usePayments } from '../../_lib/api/money';
import { isUnlimited, useBilling, useBillingEnabled } from '../../_lib/api/billing';
import { EventRow } from '../_components/EventRow/EventRow';
import { GroupSwitch } from '../_components/GroupSwitch/GroupSwitch';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { Section } from '../_components/Section/Section';
import { orgPlayersLabel, plural } from '../mini.data';
import { MINI_ROUTES, orgEventRoute } from '../routes';
import { EntryDialog } from './_components/EntryDialog/EntryDialog';
import { orgStatus, useOrgSwitch } from './_lib/org';
import styles from './OrgHome.module.css';
import { ListSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

/** «+248,50» — сумма кассы со знаком, без валюты. */
const signed = (kop: number) => {
  const n = kop / 100;
  return `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(2).replace('.', ',')}`;
};

/** Главная организатора (OrgHome): касса, оплаты на подтверждение, credits, быстрые действия, события.
 *  Биллинг выключен (запуск бесплатно) — плитки credits нет, «ждут подтверждения» — на всю высоту. */
export default function OrgHomePage() {
  const router = useRouter();
  const toast = useToast();
  const switchOrg = useOrgSwitch();
  const { current } = useCabinetOrgs();
  const orgId = current?.id;
  const invite = useInviteLink(orgId);
  const [entry, setEntry] = useState<EntryKind | null>(null);
  const billingEnabled = useBillingEnabled();
  const billing = useBilling(billingEnabled ? orgId : undefined).data;
  const unlimited = isUnlimited(billing?.access);
  const list = useOrgEvents(orgId, 'upcoming');
  const events = list.data?.items ?? [];
  const ledger = useLedger(orgId, { view: 'all', sort: 'new' }).data;
  const pendingQ = usePayments(orgId, 'pending');
  const pendingPayments = pendingQ.data ?? [];
  const unread = unreadOf(useFeed('organizer', orgId).data?.items).length > 0;
  const month = new Date().toLocaleDateString('ru-RU', { month: 'long' });

  const copyInvite = async () => {
    try {
      const link = await invite.get();
      navigator.clipboard?.writeText(link).catch(() => undefined);
      toast(`Ссылка-приглашение скопирована · ${link.replace(/^https:\/\//, '')}`);
    } catch (e) {
      toast(errorText(e), { tone: 'danger' });
    }
  };

  const quick: [IconName, string, () => void][] = [
    ['plus', 'Тренировка', () => router.push(MINI_ROUTES.orgEventNew)],
    ['users', 'Пригласить', copyInvite],
    ['arrowU', 'Расход', () => setEntry('expense')],
    ['chart', 'Отчёт', () => router.push(MINI_ROUTES.orgReports)],
  ];

  return (
    <MiniPage
      tabs="org"
      lead={
        <GroupSwitch
          org={{ id: current?.id ?? '', name: current?.name ?? '', logo: current?.logoUrl ?? undefined }}
          sub={current ? orgPlayersLabel(current.role, current.players) : ''}
          onClick={switchOrg}
        />
      }
      actions={<IconButton icon="bell" label="Уведомления" badge={unread} size="lg" onClick={() => router.push(MINI_ROUTES.orgNotifications)} />}
    >
      <p className={styles.hello}>{list.data ? `${list.data.counts.upcoming} ${plural(list.data.counts.upcoming, ['событие', 'события', 'событий'])} впереди` : ''}</p>
      <Heading as="h2" size="2xl" font="body" className={styles.h2}>
        Обзор группы
      </Heading>

      <div className={styles.bento}>
        <Card as="button" type="button" variant="hero" className={styles.hero} onClick={() => router.push(MINI_ROUTES.orgLedger)}>
          <Caption tone="onHero">Касса · {month}</Caption>
          {ledger ? (
            <Numeral as="div" size="4xl" className={styles.balance}>
              {signed(ledger.balanceKop)}
            </Numeral>
          ) : (
            <Skeleton shape="block" width={140} height={34} className={styles.balance} />
          )}
          <span className={styles.heroSub}>Br на балансе</span>
          <span className={styles.flow}>
            <span>
              <Caption tone="onHero">пришло</Caption>
              <span className={styles.flowIn}>{ledger ? signed(ledger.totals.incomeKop) : <Skeleton width={56} />}</span>
            </span>
            <span>
              <Caption tone="onHero">ушло</Caption>
              <span className={styles.flowOut}>{ledger ? signed(-ledger.totals.expenseKop) : <Skeleton width={56} />}</span>
            </span>
          </span>
        </Card>
        <Card as="button" type="button" variant="warm" className={billingEnabled ? styles.tile : `${styles.tile} ${styles.tileTall}`} onClick={() => router.push(MINI_ROUTES.orgPayments)}>
          <Icon name="wallet" size={18} className={styles.tileIconWarm} />
          <span>
            {pendingQ.data ? (
              <Numeral as="div" size="3xl">
                {pendingPayments.length}
              </Numeral>
            ) : (
              <Skeleton shape="block" width={40} height={28} />
            )}
            <span className={styles.tileLabel}>ждут подтверждения</span>
          </span>
        </Card>
        {billingEnabled ? (
          <Card as="button" type="button" variant="paper" className={styles.tile} onClick={() => toast('Credits и бесплатный период — в веб-кабинете')}>
            <Icon name="card" size={18} className={styles.tileIcon} />
            <span>
              {billing ? (
                <Numeral as="div" size="3xl">
                  {unlimited ? '∞' : billing.balance}
                </Numeral>
              ) : (
                <Skeleton shape="block" width={40} height={28} />
              )}
              <span className={styles.tileLabel}>{unlimited ? 'бесплатный период' : 'credits на балансе'}</span>
            </span>
          </Card>
        ) : null}
      </div>

      <div className={styles.quick}>
        {quick.map(([icon, label, fn]) => (
          <Card key={label} as="button" type="button" variant="paper" radius="tile" className={styles.action} onClick={fn}>
            <ToneIcon icon={icon} tone="ink" />
            <span className={styles.actionLabel}>{label}</span>
          </Card>
        ))}
      </div>

      <Section
        title="События"
        aside={
          <Button size="sm" variant="ghost" onClick={() => router.push(MINI_ROUTES.orgEvents)}>
            Все события
          </Button>
        }
      >
        {!list.data ? (
          <ListSkeleton lead="badge" rows={3} label="Загружаем события" />
        ) : events.length ? (
          <List>
            {events.map(e => (
              <EventRow key={e.id} event={e} status={orgStatus(e)} onClick={() => router.push(orgEventRoute(e.id))} />
            ))}
          </List>
        ) : (
          <Card variant="paper" className={styles.empty}>
            <EmptyState
              size="sm"
              icon="calendar"
              title="Событий пока нет"
              description="Создайте первую тренировку — игроки увидят её в Mini App и смогут записаться."
              actions={
                <Button size="sm" icon="plus" onClick={() => router.push(MINI_ROUTES.orgEventNew)}>
                  Новая тренировка
                </Button>
              }
            />
          </Card>
        )}
      </Section>
      <EntryDialog kind={entry} onClose={() => setEntry(null)} />
    </MiniPage>
  );
}
