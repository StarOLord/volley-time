'use client';

import { useState } from 'react';
import { Card, Chip, EmptyState, List, ListRow, Segmented } from '@volley/design-system';
import { dayLabel } from '../../../_lib/api/format';
import { useMySubs, type MySub } from '../../../_lib/api/player';
import { CardsSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { currentSub, endedAt, isUsedUp, pastSubs } from '../../_lib/subs';
import { useGroup } from '../../mini.store';
import { MINI_ROUTES } from '../../routes';
import styles from './History.module.css';

const REASON: Record<string, string> = { debit: 'Запись на тренировку', return: 'Возврат при отмене', adjust: 'Корректировка', expire: 'Срок истёк', refund: 'Возврат денег', purchase: 'Покупка' };

type Tab = 'moves' | 'history';

/** Период прошлого абонемента: начало — окончание; бессрочный — до последней тренировки. */
function period(h: MySub) {
  const end = endedAt(h);
  if (h.startsAt && end) return `${dayLabel(h.startsAt)} — ${dayLabel(end)}${h.expiresAt ? '' : ' · без срока'}`;
  return dayLabel(h.createdAt);
}

/** Списания и история абонементов (26.11.2026; раньше — секциями внизу «Моих абонементов»).
 *  «Списания и возвраты» — движения действующего абонемента; «Прошлые» — закончившиеся (срок вышел или потрачены тренировки, в т. ч. бессрочный) и аннулированные. */
export default function SubsHistoryPage() {
  const { group } = useGroup();
  const subsQ = useMySubs(group?.id);
  const [tab, setTab] = useState<Tab>('moves');
  const subs = subsQ.data ?? [];
  const active = currentSub(subs);
  const history = pastSubs(subs);
  // Движения действующего; его нет — последнего закончившегося
  const moves = ((active ?? history.find(h => h.state !== 'cancelled'))?.movements ?? []).filter(m => m.reason !== 'purchase');

  return (
    <MiniPage title="Списания и история" sub={group?.name} back={MINI_ROUTES.subs}>
      <Segmented
        aria-label="Раздел"
        fullWidth
        value={tab}
        onChange={(v: Tab) => setTab(v)}
        options={[
          { value: 'moves', label: 'Списания и возвраты' },
          { value: 'history', label: 'Прошлые' },
        ]}
      />
      <div className={styles.body}>
        {!subsQ.data ? (
          <CardsSkeleton count={1} label="Загружаем историю" />
        ) : tab === 'moves' ? (
          moves.length ? (
            <List>
              {moves.map(m => (
                <ListRow
                  key={m.id}
                  title={REASON[m.reason] ?? m.reason}
                  sub={dayLabel(m.at)}
                  meta={<span className={[styles.num, m.delta > 0 ? styles.plus : ''].join(' ')}>{m.delta > 0 ? `+${m.delta}` : `−${Math.abs(m.delta)}`}</span>}
                />
              ))}
            </List>
          ) : (
            <Card variant="paper" className={styles.empty}>
              <EmptyState size="sm" icon="ticket" tone="orange" title="Списаний пока нет" description="Запишитесь на тренировку — сессия спишется с абонемента, а при отмене вернётся." />
            </Card>
          )
        ) : history.length ? (
          <List>
            {history.map(h => (
              <ListRow
                key={h.id}
                title={h.name}
                sub={period(h)}
                meta={<Chip tone="state">{h.state === 'cancelled' ? 'Аннулирован' : isUsedUp(h) ? 'Потрачен' : 'Завершён'}</Chip>}
              />
            ))}
          </List>
        ) : (
          <Card variant="paper" className={styles.empty}>
            <EmptyState size="sm" icon="ticket" tone="orange" title="Прошлых абонементов нет" description="Здесь появятся закончившиеся абонементы." />
          </Card>
        )}
      </div>
    </MiniPage>
  );
}
