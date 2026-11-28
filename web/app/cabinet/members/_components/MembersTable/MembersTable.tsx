'use client';

import type { ReactNode } from 'react';
import { Chip, Menu, Table, type MenuEntry, type TableColumn, type TableSort } from '@volley/design-system';
import { brKop } from '../../../../_lib/api/format';
import { plural } from '../../../cabinet.data';
import { ROLE_LABEL, ROLE_ORDER, ROLE_TONE, type Member } from '../../members.data';
import { MemberCell } from '../MemberCell/MemberCell';
import styles from './MembersTable.module.css';

interface MembersTableProps {
  rows: Member[];
  /** Данные грузятся — строки-болванки. */
  loading?: boolean;
  /** Пункты меню «⋯» игрока. */
  menuFor: (m: Member) => MenuEntry[];
  /** Клик по ячейке «Игрок» — окно игрока. */
  onOpen: (m: Member) => void;
  /** Сортировка по умолчанию — по ролям: владелец, администратор, тренер, игрок; заблокированные — внизу. */
  defaultSort?: TableSort | null;
  /** Слева в шапке таблицы — вкладки (MemberTabs). */
  toolbar?: ReactNode;
  /** Справа, слева от поиска — «Пригласить» иконкой. */
  actions?: ReactNode;
}

/** «осталось / всего» → осталось, для сортировки. */
const subLeft = (sub: string | null) => (sub ? Number(sub.split('/')[0]) : null);

/** Баланс в копейках: долг — минус, предоплата — плюс. */
const balanceKop = (m: Member) => (m.debt > 0 ? -m.debt * 100 : m.creditKop || null);

/** Активность для сортировки: больше тренировок — выше; без тренировок — кто раньше вступил. */
const activityValue = (m: Member) =>
  m.trainings > 0 ? 1e15 + m.trainings : m.joinedAt ? -new Date(m.joinedAt).getTime() : null;

/** Таблица игроков кабинета (26.11.2026): шрифт строк 14, «Роль» — цветным бейджем, ник Telegram — под именем,
 *  сортировка по любой колонке с данными; заблокированные — серые и всегда внизу. Заявок в таблице нет. */
export function MembersTable({ rows, loading, menuFor, onOpen, toolbar, actions, defaultSort = { key: 'role', dir: 'asc' } }: MembersTableProps) {
  const columns: TableColumn<Member>[] = [
    { key: 'name', header: 'Игрок', width: 'minmax(200px, 2fr)', sortValue: m => m.name, onClick: onOpen, clickLabel: m => `Карточка игрока: ${m.name}`, render: m => <MemberCell member={m} /> },
    {
      key: 'role',
      header: 'Роль',
      width: '130px',
      // Блокировка — не роль, а положение в группе: бейджем на месте роли (колонку «Статус» убрали 26.11.2026)
      // При равной роли — по имени: «0|Анна» (сравнение строк с числами — numeric)
      sortValue: m => `${ROLE_ORDER[m.role]}|${m.name}`,
      render: m =>
        m.status === 'blocked' ? (
          <Chip tone="rose">Заблокирован</Chip>
        ) : (
          <Chip tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Chip>
        ),
    },
    {
      key: 'activity',
      header: 'Активность',
      width: '150px',
      sortFirst: 'desc',
      sortValue: activityValue,
      // Последнее посещение хранится в API, но не показывается (26.11.2026); «тренировок» — полным словом
      render: m =>
        m.trainings > 0 ? (
          <span>
            <span className={styles.num}>{m.trainings}</span> {plural(m.trainings, ['тренировка', 'тренировки', 'тренировок'])}
          </span>
        ) : (
          <span className={styles.muted}>{m.joined ? `в группе с ${m.joined}` : '—'}</span>
        ),
    },
    {
      key: 'sub',
      header: 'Абонемент',
      width: '140px',
      sortFirst: 'desc',
      sortValue: m => subLeft(m.sub),
      // Нет абонемента — «Без абонемента» (26.11.2026, вместо прочерка)
      render: m => (m.sub ? <span className={styles.num}>{m.sub}</span> : <span className={styles.none}>Без абонемента</span>),
    },
    {
      key: 'balance',
      header: 'Баланс',
      width: '110px',
      align: 'right',
      sortFirst: 'desc',
      sortValue: balanceKop,
      // Оплачено вперёд — оплаченная и отменённая игроком запись (26.11.2026): спишется при его следующей оплате
      render: m =>
        m.debt > 0 ? (
          <span className={styles.debt}>−{m.debt} Br</span>
        ) : m.creditKop ? (
          <span className={styles.credit} title="Оплачено вперёд: игрок оплатил запись и отменил её. Спишется при следующей оплате">
            +{brKop(m.creditKop)}
          </span>
        ) : (
          <span className={styles.none}>—</span>
        ),
    },
    { key: 'menu', header: '', width: '40px', align: 'right', render: m => <Menu align="right" label={`Действия: ${m.name}`} items={menuFor(m)} /> },
  ];

  return (
    <Table
      variant="paper"
      aria-label="Участники группы"
      columns={columns}
      rows={rows}
      rowKey={m => m.id}
      loading={loading ? 6 : undefined}
      defaultSort={defaultSort}
      dimRow={m => m.status === 'blocked'}
      // Заблокированные — в самом низу «Всех» при любой сортировке
      sinkRow={m => m.status === 'blocked'}
      empty="В этой вкладке никого нет"
      toolbar={toolbar}
      actions={actions}
      search={{ text: m => `${m.name} ${m.tg}` }}
      pageSize="fill"
      countLabel={n => `${n} ${plural(n, ['игрок', 'игрока', 'игроков'])}`}
    />
  );
}
