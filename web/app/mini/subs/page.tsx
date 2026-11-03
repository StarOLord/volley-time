'use client';

import { useRouter } from 'next/navigation';
import { Button, Caption, Card, Chip, EmptyState, Heading, List, ListRow, Numeral } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { dayLabel } from '../../_lib/api/format';
import { useGroupPlans, useMySubs } from '../../_lib/api/player';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { Section } from '../_components/Section/Section';
import { SessionBar } from '../_components/SessionBar/SessionBar';
import { plural, sessionsLeftWord } from '../mini.data';
import { useGroup } from '../mini.store';
import { MINI_ROUTES } from '../routes';
import styles from './Subs.module.css';

const REASON: Record<string, string> = { debit: 'Запись на тренировку', return: 'Возврат при отмене', adjust: 'Корректировка', expire: 'Срок истёк', refund: 'Возврат денег', purchase: 'Покупка' };

/** Мои абонементы (GET /me/subscriptions?orgId): активный, ждущие подтверждения оплаты, история;
 *  движения — списания при записи и возвраты при отмене. Планов в продаже нет — пустое состояние. */
export default function SubsPage() {
  const router = useRouter();
  const { group, isLoading } = useGroup();
  const subsQ = useMySubs(group?.id);
  const plans = (useGroupPlans(group?.id).data ?? []).filter(p => p.status === 'sale');
  const subs = subsQ.data ?? [];
  const active = subs.find(s => s.state === 'active' || s.state === 'expiring');
  const pending = subs.filter(s => s.state === 'pending');
  const history = subs.filter(s => s.state === 'expired' || s.state === 'cancelled');
  const moves = (active?.movements ?? []).filter(m => m.reason !== 'purchase').slice(0, 10);

  const buy = plans.length ? (
    <Button variant="ink" size="lg" fullWidth icon="arrowR" iconPosition="right" onClick={() => router.push(MINI_ROUTES.subsBuy)}>
      {active ? 'Купить новый абонемент' : 'Купить абонемент'}
    </Button>
  ) : null;

  // Без группы абонементов не бывает — их продаёт группа; «Абонементов пока нет» здесь путало бы
  if (!group) {
    return (
      <MiniPage title="Мои абонементы" tabs="player">
        {isLoading ? null : (
          <Card variant="paper" className={styles.empty}>
            <EmptyState
              icon="ticket"
              tone="orange"
              title="Сначала вступите в группу"
              description="Абонементы продаёт группа. Вступите в группу — здесь появятся её абонементы и ваши сессии."
              actions={<Button size="sm" icon="search" onClick={() => router.push(MINI_ROUTES.home)}>Найти группу</Button>}
            />
          </Card>
        )}
      </MiniPage>
    );
  }

  if (subsQ.error && !subsQ.data) {
    return (
      <MiniPage title="Мои абонементы" sub={group?.name} tabs="player">
        <Card variant="paper" className={styles.empty}>
          <EmptyState icon="ticket" tone="rose" title="Не удалось загрузить абонементы" description={errorText(subsQ.error)} actions={<Button size="sm" onClick={() => void subsQ.refetch()}>Повторить</Button>} />
        </Card>
      </MiniPage>
    );
  }

  if (subsQ.data && subs.length === 0 && plans.length === 0) {
    return (
      <MiniPage title="Мои абонементы" sub={group?.name} tabs="player">
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="ticket"
            tone="orange"
            title="Абонементов пока нет"
            description="В этой группе платят за каждую тренировку. Когда организатор откроет продажу абонементов, они появятся здесь."
          />
        </Card>
      </MiniPage>
    );
  }

  const daysLeft = active?.expiresAt ? Math.max(0, Math.ceil((new Date(active.expiresAt).getTime() - Date.now()) / 86_400_000)) : null;

  return (
    <MiniPage title="Мои абонементы" sub={group?.name} tabs="player">
      {active ? (
        <Card variant="hero" className={styles.hero}>
          <Caption tone="onHero">{active.state === 'expiring' ? 'Скоро закончится' : 'Активный'}</Caption>
          <Heading as="h2" size="2xl" font="body" className={styles.plan}>
            {active.name}
          </Heading>
          {active.kind === 'sessions' && active.sessionsTotal ? (
            <>
              <div className={styles.left}>
                <Numeral size="5xl">{active.sessionsLeft ?? 0}</Numeral>
                <span className={styles.leftText}>
                  {sessionsLeftWord(active.sessionsLeft ?? 0)} осталось из {active.sessionsTotal}
                </span>
              </div>
              <SessionBar total={active.sessionsTotal} left={active.sessionsLeft ?? 0} onHero label={`Осталось ${active.sessionsLeft} из ${active.sessionsTotal}`} />
            </>
          ) : (
            <div className={styles.left}>
              <Numeral size="5xl">∞</Numeral>
              <span className={styles.leftText}>безлимит на период</span>
            </div>
          )}
          <div className={styles.foot}>
            <span>{active.expiresAt ? `До ${dayLabel(active.expiresAt)} · ${daysLeft} ${plural(daysLeft ?? 0, ['день', 'дня', 'дней'])}` : 'Без срока'}</span>
          </div>
        </Card>
      ) : subsQ.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="ticket" tone="orange" title="Активного абонемента нет" description="С абонементом сессия списывается при записи и возвращается при отмене." />
        </Card>
      ) : null}

      {buy ? <div className={styles.buy}>{buy}</div> : null}

      {pending.length ? (
        <Section title="Ждут подтверждения оплаты">
          <List>
            {pending.map(s => (
              <ListRow key={s.id} title={s.name} sub={`Заявка от ${dayLabel(s.createdAt)} · организатор подтвердит оплату`} meta={<Chip tone="amber">ждёт</Chip>} />
            ))}
          </List>
        </Section>
      ) : null}

      {moves.length ? (
        <Section title="Списания и возвраты">
          <List>
            {moves.map(m => (
              <ListRow key={m.id} title={REASON[m.reason] ?? m.reason} sub={dayLabel(m.at)} meta={<span className={styles.num}>{m.delta > 0 ? `+${m.delta}` : `−${Math.abs(m.delta)}`}</span>} />
            ))}
          </List>
        </Section>
      ) : null}

      {history.length ? (
        <Section title="История">
          <List>
            {history.map(h => (
              <ListRow
                key={h.id}
                title={h.name}
                sub={h.startsAt && h.expiresAt ? `${dayLabel(h.startsAt)} — ${dayLabel(h.expiresAt)}` : dayLabel(h.createdAt)}
                meta={<Chip tone="state">{h.state === 'cancelled' ? 'Аннулирован' : 'Завершён'}</Chip>}
              />
            ))}
          </List>
        </Section>
      ) : null}
    </MiniPage>
  );
}
