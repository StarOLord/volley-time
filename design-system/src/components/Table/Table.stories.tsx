import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Table, type TableColumn } from './Table';
import { Chip } from '../Chip/Chip';
import { Meter } from '../Meter/Meter';
import { Numeral } from '../Typography/Typography';
import { Avatar } from '../Avatar/Avatar';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';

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

/** Загрузка: заголовки колонок на месте, строки — болванками (loading={4} — четыре строки). */
export const Loading: Story = {
  render: () => <Table<EventRow> variant="paper" aria-label="События" columns={columns} rows={[]} rowKey={e => e.id} loading={4} />,
};

/** Сортировка: колонки с `sortValue` — заголовок-кнопка со стрелкой. Клик: первое направление → обратное → без сортировки.
 *  «Задолж.» начинает с убывания (`sortFirst="desc"`), пустые значения — всегда в конце.
 *  `sinkRow` — строка всегда внизу при любой сортировке (здесь для примера — погашенный владелец). */
export const Sortable: Story = {
  render: () => (
    <div style={{ background: 'var(--vt-bone)', padding: 24 }}>
      <Table<Member>
        variant="paper"
        aria-label="Игроки"
        rows={MEMBERS}
        rowKey={m => m.id}
        defaultSort={{ key: 'name', dir: 'asc' }}
        sinkRow={m => m.role === 'owner'}
        dimRow={m => m.role === 'owner'}
        columns={[
          {
            key: 'name',
            header: 'Игрок',
            width: '2fr',
            sortValue: m => m.name,
            // Ячейка-кнопка: серая подложка при наведении, клик — открыть игрока
            onClick: m => alert(`Окно игрока: ${m.name}`),
            clickLabel: m => `Открыть: ${m.name}`,
            render: m => <span style={{ fontWeight: 600 }}>{m.name}</span>,
          },
          { key: 'role', header: 'Роль', width: '1fr', sortValue: m => m.role, render: m => m.role },
          {
            key: 'debt',
            header: 'Задолж.',
            width: '120px',
            align: 'right',
            sortValue: m => m.debt || null,
            sortFirst: 'desc',
            render: m => (m.debt ? `${m.debt} Br` : '—'),
          },
        ]}
      />
    </div>
  ),
};

const MANY: EventRow[] = Array.from({ length: 46 }, (_, i) => {
  const base = EVENTS[i % EVENTS.length];
  return { ...base, id: `m${i}`, dnum: String((i % 28) + 1).padStart(2, '0'), title: i % 5 === 0 ? 'Новички' : base.title };
});

/** Шапка и страницы (28.11.2026): фильтры слева (`toolbar`), поиск в правом верхнем углу (`search.text` — таблица
 *  фильтрует сама), внизу итог и номера страниц (`pageSize`, `countLabel`). */
export const SearchAndPages: Story = {
  render: () => {
    const Demo = () => {
      const [past, setPast] = useState(false);
      return (
        <div style={{ background: 'var(--vt-bone)', padding: 24 }}>
          <Table<EventRow>
            variant="paper"
            aria-label="События"
            columns={columns}
            rows={MANY.filter(e => Boolean(e.past) === past)}
            rowKey={e => e.id}
            pageSize={8}
            countLabel={n => `${n} событий`}
            search={{ text: e => `${e.title} ${e.venue}` }}
            actions={<IconButton variant="primary" size="sm" icon="plus" label="Новое событие" />}
            toolbar={
              <>
                <Button size="sm" variant={past ? 'ghost' : 'primary'} onClick={() => setPast(false)}>
                  Предстоящие
                </Button>
                <Button size="sm" variant={past ? 'primary' : 'ghost'} onClick={() => setPast(true)}>
                  Прошедшие
                </Button>
              </>
            }
          />
        </div>
      );
    };
    return <Demo />;
  },
};

/** `pageSize="fill"`: таблица растягивается на высоту родителя-flex-колонки (здесь — 480) и показывает столько строк,
 *  сколько помещается; страница не прокручивается. Уже 1024px — по 20 строк. */
export const FillHeight: Story = {
  render: () => (
    <div style={{ background: 'var(--vt-bone)', padding: 24, height: 480, display: 'flex', flexDirection: 'column' }}>
      <Table<EventRow> variant="paper" aria-label="События" columns={columns} rows={MANY} rowKey={e => e.id} pageSize="fill" search={{ text: e => e.title }} />
    </div>
  ),
};

/** `pageSize="fill"`, строк мало (3): все помещаются — плитка по содержимому, на высоту родителя не растягивается
 *  (29.11.2026). Растягивается, только когда строк больше, чем помещается, и появляются страницы. */
export const FillFewRows: Story = {
  render: () => (
    <div style={{ background: 'var(--vt-bone)', padding: 24, height: 480, display: 'flex', flexDirection: 'column' }}>
      <Table<EventRow> variant="paper" aria-label="События" columns={columns} rows={EVENTS.slice(0, 3)} rowKey={e => e.id} pageSize="fill" search={{ text: e => e.title }} />
    </div>
  ),
};
