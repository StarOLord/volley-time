import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Table, type TableColumn } from './Table';
import { Chip } from '../Chip/Chip';
import { Meter } from '../Meter/Meter';
import { Numeral } from '../Typography/Typography';
import { Avatar } from '../Avatar/Avatar';
import { Button } from '../Button/Button';

const meta: Meta = {
  title: 'Данные/Table',
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj;

interface EventRow {
  id: string;
  dow: string;
  dnum: string;
  month: string;
  time: string;
  title: string;
  venue: string;
  main: string;
  meter: number;
  paid: number;
  pending: number;
  status: { label: string; tone: 'grass' | 'rose' | 'neutral' };
  past?: boolean;
}

const EVENTS: EventRow[] = [
  { id: 'e1', dow: 'Ср', dnum: '28', month: 'мая', time: '19:00', title: 'Вечерняя тренировка', venue: 'СК «Олимп»', main: '12/14', meter: 86, paid: 10, pending: 2, status: { label: 'Сбор', tone: 'neutral' } },
  { id: 'e2', dow: 'Пт', dnum: '30', month: 'мая', time: '20:00', title: 'Игровой вечер', venue: 'Школа №51', main: '14/14', meter: 100, paid: 14, pending: 0, status: { label: 'OK', tone: 'grass' } },
  { id: 'e3', dow: 'Вс', dnum: '01', month: 'июн', time: '11:00', title: 'Утро для новичков', venue: 'СК «Олимп»', main: '16/14', meter: 100, paid: 12, pending: 1, status: { label: 'Очередь', tone: 'rose' } },
  { id: 'e4', dow: 'Пн', dnum: '19', month: 'мая', time: '19:00', title: 'Вечерняя тренировка', venue: 'СК «Олимп»', main: '13/14', meter: 93, paid: 13, pending: 0, status: { label: 'Прошло', tone: 'neutral' }, past: true },
];

const columns: TableColumn<EventRow>[] = [
  {
    key: 'date',
    header: 'Дата',
    width: '90px',
    render: e => (
      <>
        <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 600 }}>
          {e.dow} {e.dnum}
        </div>
        <div style={{ fontSize: 'var(--fs-2xs)', color: 'var(--vt-mute-2)' }}>
          {e.month} · {e.time}
        </div>
      </>
    ),
  },
  { key: 'title', header: 'Тренировка', width: '1.6fr', render: e => <div style={{ fontWeight: 600 }}>{e.title}</div> },
  { key: 'venue', header: 'Зал', width: '160px', render: e => <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--vt-mute-2)' }}>{e.venue}</span> },
  {
    key: 'main',
    header: 'Состав',
    width: '140px',
    render: e => (
      <>
        <Numeral size="md">{e.main}</Numeral>
        <Meter value={e.meter} tone="capacity" label="Основной состав" style={{ marginTop: 4, width: 90 }} />
      </>
    ),
  },
  { key: 'paid', header: 'Оплаты', width: '110px', align: 'right', render: e => <Numeral size="md">{e.paid}{e.pending ? ` +${e.pending}` : ''}</Numeral> },
  { key: 'status', header: 'Статус', width: '110px', render: e => <Chip tone={e.status.tone} size="sm">{e.status.label}</Chip> },
  {
    key: 'more',
    header: '',
    width: '40px',
    align: 'right',
    render: e => <Button variant="ghost" size="sm" icon="more" aria-label={`Действия: ${e.title}`} onClick={() => alert(`Меню: ${e.title}`)} />,
  },
];

/** События: кликабельные строки, прошедшее — погашено, меню в строке не открывает событие. */
export const Events: Story = {
  render: () => {
    const [opened, setOpened] = useState<string>('—');
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Table
          aria-label="События"
          columns={columns}
          rows={EVENTS}
          rowKey={e => e.id}
          onRowClick={e => setOpened(e.title)}
          rowLabel={e => `Открыть: ${e.title}, ${e.dow} ${e.dnum} ${e.month}`}
          dimRow={e => Boolean(e.past)}
        />
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--vt-mute-2)' }}>Открыто: {opened}</div>
      </div>
    );
  },
};

interface Member {
  id: string;
  name: string;
  init: string;
  role: string;
  debt: number;
}

const MEMBERS: Member[] = [
  { id: 'm1', name: 'Иван Петров', init: 'ИП', role: 'owner', debt: 0 },
  { id: 'm2', name: 'Анна Ким', init: 'АК', role: 'organizer', debt: 0 },
  { id: 'm3', name: 'Олег Сидоров', init: 'ОС', role: 'player', debt: 15 },
];

/** Статичная таблица (без клика по строке): игроки. */
export const Static: Story = {
  render: () => (
    <Table<Member>
      aria-label="Игроки"
      rows={MEMBERS}
      rowKey={m => m.id}
      columns={[
        {
          key: 'name',
          header: 'Игрок',
          width: '2fr',
          render: m => (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar size="md">{m.init}</Avatar>
              <span style={{ fontWeight: 600 }}>{m.name}</span>
            </div>
          ),
        },
        { key: 'role', header: 'Роль', width: '1fr', render: m => <Chip size="sm">{m.role}</Chip> },
        {
          key: 'debt',
          header: 'Задолж.',
          width: '100px',
          align: 'right',
          render: m => (m.debt ? <Numeral size="md" style={{ color: 'var(--vt-rose)' }}>{m.debt} Br</Numeral> : '—'),
        },
      ]}
    />
  ),
};

/** variant="paper" — белая таблица на сером холсте кабинета; наведение на строку — --vt-bone-2 (не цвет холста). ⚑ нет в макете. */
export const OnGrayCanvas: Story = {
  render: () => (
    <div style={{ background: 'var(--vt-bone)', padding: 24 }}>
      <Table variant="paper" aria-label="События" columns={columns} rows={EVENTS} rowKey={e => e.id} onRowClick={() => {}} />
    </div>
  ),
};

/** Пустая таблица. */
export const Empty: Story = {
  render: () => (
    <Table<EventRow>
      aria-label="События"
      columns={columns}
      rows={[]}
      rowKey={e => e.id}
      empty="Событий пока нет — создайте первую тренировку"
    />
  ),
};

/** Узкий контейнер: горизонтальная прокрутка внутри плитки. */
export const Narrow: Story = {
  render: () => (
    <div style={{ width: 360 }}>
      <Table aria-label="События" columns={columns} rows={EVENTS} rowKey={e => e.id} dimRow={e => Boolean(e.past)} />
    </div>
  ),
};
