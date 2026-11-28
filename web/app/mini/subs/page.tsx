'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Card, Chip, EmptyState, List, ListRow, ToneIcon } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { dayLabel } from '../../_lib/api/format';
import { useGroupPlans, useMySubs, type MySub as SubItem } from '../../_lib/api/player';
import { EmptyTicket } from '../_components/EmptyTicket/EmptyTicket';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { Section } from '../_components/Section/Section';
import { SubPass, type PassTicket } from '../_components/SubPass/SubPass';
import { plural } from '../mini.data';
import { currentSub, endedAt, isUsedUp, pastSubs } from '../_lib/subs';
import { useGroup } from '../mini.store';
import { MINI_ROUTES } from '../routes';
import styles from './Subs.module.css';
import { CardsSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

/** Мои абонементы (GET /me/subscriptions?orgId): действующий билетом (SubPass) со следующими из очереди, ждущие
 *  подтверждения оплаты; списания и прошлые абонементы — на /mini/subs/history. Планов в продаже нет — пустое состояние. */
export default function SubsPage() {
  const router = useRouter();
  const { group, isLoading } = useGroup();
  const subsQ = useMySubs(group?.id);
  const plans = (useGroupPlans(group?.id).data ?? []).filter(p => p.status === 'sale');
  const subs = subsQ.data ?? [];
  const active = currentSub(subs);
  const pending = subs.filter(s => s.state === 'pending');
  // Оплаченные при действующем — ждут его окончания (решение 26.11.2026); по порядку покупки
  const queued = subs.filter(s => s.state === 'queued').reverse();
  const history = pastSubs(subs);
  // Действующего нет — показываем последний закончившийся (срок вышел или потрачены тренировки); аннулированный — нет
  const finished = active ? undefined : history.find(s => s.state !== 'cancelled');

  const buy = plans.length ? (
    <Button variant="primary" size="lg" fullWidth icon="ticket" iconPosition="right" onClick={() => router.push(MINI_ROUTES.subsBuy)}>
      Купить новый абонемент
    </Button>
  ) : null;

  // Без группы абонементов не бывает — их продаёт группа; «Абонементов пока нет» здесь путало бы
  if (!group) {
    return (
      <MiniPage title="Мои абонементы" tabs="player">
        {isLoading ? <CardsSkeleton count={1} label="Загружаем абонементы" /> : (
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
  const ticket = (x: SubItem): PassTicket => ({
    id: x.id,
    name: x.name,
    total: x.kind === 'sessions' ? x.sessionsTotal ?? null : null,
    left: x.kind === 'sessions' ? x.sessionsLeft ?? null : null,
  });
  const hasDetails = !!(active?.movements.length || history.length);

  return (
    <MiniPage title="Мои абонементы" sub={group?.name} tabs="player">
      {active ? (
        // Абонемент билетом (26.11.2026, вариант 1 из 5); следующие — белыми билетами под ним, покупка — внутри панели
        <SubPass
          ticket={ticket(active)}
          queued={queued.map(ticket)}
          warn={active.state === 'expiring'}
          foot={
            active.expiresAt
              ? [<>До <strong>{dayLabel(active.expiresAt)}</strong></>, `ещё ${daysLeft} ${plural(daysLeft ?? 0, ['день', 'дня', 'дней'])}`]
              : [<strong key="n">Без срока</strong>, 'пока есть тренировки']
          }
          action={buy}
        />
      ) : finished ? (
        // Закончился, новый не куплен (26.11.2026): серый билет, всё пробито. Бессрочный заканчивается тренировками
        <SubPass
          ticket={{ ...ticket(finished), left: 0 }}
          expired
          foot={[
            isUsedUp(finished) ? (
              <>Последняя тренировка <strong>{dayLabel(endedAt(finished) ?? finished.createdAt)}</strong></>
            ) : (
              <>Закончился <strong>{dayLabel(endedAt(finished) ?? finished.createdAt)}</strong></>
            ),
          ]}
          title={isUsedUp(finished) ? 'Тренировки закончились' : 'Абонемент закончился'}
          text="Купите новый — и записывайтесь без оплаты каждой тренировки. Сессия спишется при записи и вернётся при отмене."
          action={
            plans.length ? (
              <Button variant="primary" size="lg" fullWidth icon="ticket" iconPosition="right" onClick={() => router.push(MINI_ROUTES.subsBuy)}>
                Купить абонемент
              </Button>
            ) : null
          }
        />
      ) : subsQ.data ? (
        // Нет активного (26.11.2026, вариант 1 из 4): «билет» с компостером, синяя кнопка покупки — внутри панели
        <EmptyTicket
          title="Абонемента пока нет"
          description="С абонементом не нужно платить за каждую тренировку: сессия списывается при записи и возвращается при отмене."
          action={
            plans.length ? (
              <Button variant="primary" size="lg" fullWidth icon="ticket" iconPosition="right" onClick={() => router.push(MINI_ROUTES.subsBuy)}>
                Купить абонемент
              </Button>
            ) : null
          }
        />
      ) : (
        <CardsSkeleton count={1} label="Загружаем абонементы" />
      )}

      {pending.length ? (
        <Section title="Ждут подтверждения оплаты">
          <List>
            {pending.map(s => (
              <ListRow key={s.id} title={s.name} sub={`Заявка от ${dayLabel(s.createdAt)} · организатор подтвердит оплату`} meta={<Chip tone="amber">ждёт</Chip>} />
            ))}
          </List>
        </Section>
      ) : null}

      {/* Списания, возвраты и прошлые абонементы — отдельным экраном (26.11.2026) */}
      {hasDetails ? (
        <List className={styles.details}>
          <ListRow
            lead={<ToneIcon icon="clock" tone="cool" />}
            title="Списания и история"
            sub="Записи, возвраты и прошлые абонементы"
            chevron
            href={MINI_ROUTES.subsHistory}
            linkAs={Link}
          />
        </List>
      ) : null}
    </MiniPage>
  );
}
