import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Menu, type MenuEntry } from './Menu';
import { Card } from '../Card/Card';
import { Button } from '../Button/Button';
import { Icon } from '../../icons';
import { Avatar } from '../Avatar/Avatar';
import { Table } from '../Table/Table';

/** Демо-логотип организации: в сторибуке — знак Volley Time из ассетов пакета. */
const DEMO_LOGO = new URL('../../assets/logo/vt-mark-color.svg', import.meta.url).href;

const log = (what: string) => () => console.log(what);

const EVENT_ACTIONS: MenuEntry[] = [
  { icon: 'globe', label: 'Открыть событие', onSelect: log('open') },
  { icon: 'copy', label: 'Дублировать', onSelect: log('copy') },
  { icon: 'send', label: 'В чат группы', onSelect: log('send') },
  'divider',
  { icon: 'close', tone: 'danger', label: 'Отменить событие', onSelect: log('cancel') },
];

const meta: Meta<typeof Menu> = {
  title: 'Компоненты/Menu',
  component: Menu,
  args: { items: EVENT_ACTIONS, align: 'right', label: 'Действия с событием' },
  argTypes: { align: { control: 'inline-radio', options: ['left', 'right'] } },
  decorators: [Story => <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 220 }}><Story /></div>],
  parameters: {
    docs: {
      description: {
        component:
          'Клавиатура: Enter / Space / ↓ — открыть и встать на первый пункт, ↑ — на последний; ↓ ↑ Home End — по пунктам; ' +
          'буква — к пункту на эту букву; Enter / Space — выполнить; Esc — закрыть и вернуть фокус на кнопку; Tab — закрыть. ' +
          'Клики и клавиши меню не всплывают к строке таблицы.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof Menu>;

/** Три точки в строке таблицы событий. */
export const Default: Story = {};

/** Все виды пунктов: иконка, вторая строка, галочка, сочетание клавиш, недоступный, опасный. */
export const ItemKinds: Story = {
  args: {
    items: [
      { icon: 'edit', label: 'Изменить', shortcut: '⌘E' },
      { icon: 'copy', label: 'Дублировать', shortcut: '⌘D' },
      { icon: 'send', label: 'В чат группы', sub: 'Бот опубликует анонс', disabled: true },
      { label: 'Показывать прошедшие', checked: true },
      'divider',
      { icon: 'trash', tone: 'danger', label: 'Удалить запись' },
    ],
  },
};

/** Переключатель организации: свой триггер, панель от левого края, текущая — с галочкой. */
export const CustomTrigger: Story = {
  args: {
    align: 'left',
    trigger: (
      <Button variant="ghost" size="sm" icon="chevronD" iconPosition="right">VolleyTime Минск</Button>
    ),
    items: [
      { icon: 'building', label: 'VolleyTime Минск', sub: 'OWNER · 14 игр.', checked: true },
      { icon: 'building', label: 'СпайкКлуб', sub: 'organizer', checked: false },
      'divider',
      { icon: 'plus', label: 'Создать новую' },
    ],
  },
  decorators: [Story => <div style={{ paddingBottom: 220 }}><Story /></div>],
};

/** Пункты с аватаром слева (`lead`): логотип организации или цветная монограмма. */
export const WithAvatars: Story = {
  args: {
    align: 'left',
    trigger: (
      <Button variant="ghost" size="sm" icon="chevronD" iconPosition="right">VolleyTime Минск</Button>
    ),
    items: [
      { lead: <Avatar size="sm" src={DEMO_LOGO} />, label: 'VolleyTime Минск', sub: 'Owner · 14 игр.', checked: true },
      { lead: <Avatar size="sm" tone="amber">СК</Avatar>, label: 'СпайкКлуб', sub: 'Организатор', checked: false },
      'divider',
      { icon: 'plus', label: 'Создать новую' },
    ],
  },
  decorators: [Story => <div style={{ paddingBottom: 220 }}><Story /></div>],
};

/** Меню внутри кликабельной строки: клик по пунктам не открывает строку. */
export const InClickableRow: Story = {
  render: () => {
    const [opened, setOpened] = useState(0);
    return (
      <div style={{ width: 420 }}>
        <div
          onClick={() => setOpened(n => n + 1)}
          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', cursor: 'pointer', fontSize: 'var(--fs-sm)' }}
        >
          <Icon name="calendar" size={14} />
          <span style={{ flex: 1 }}>Среда — основа · 19:00</span>
          <Menu items={EVENT_ACTIONS} label="Действия с событием" />
        </div>
        <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--vt-mute-2)' }}>Строка открыта: {opened}</p>
      </div>
    );
  },
};

/** Таблица на одну строку: панель выносится в body и не обрезается `overflow` таблицы. */
export const InSingleRowTable: Story = {
  render: () => (
    <div style={{ width: 640 }}>
      <Table
        aria-label="Игроки"
        variant="paper"
        rowKey={r => r.id}
        onRowClick={log('row')}
        rows={[{ id: '1', name: 'Юрий Гаврилов' }]}
        columns={[
          { key: 'name', header: 'Игрок', width: '1fr', render: r => r.name },
          { key: 'menu', header: '', width: '40px', align: 'right', render: r => <Menu label={`Действия: ${r.name}`} items={EVENT_ACTIONS} /> },
        ]}
      />
    </div>
  ),
};

/** У нижнего края окна панель открывается вверх. */
export const FlipsUp: Story = {
  decorators: [Story => <div style={{ minHeight: '90vh', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}><Story /></div>],
};

/** Панель всегда белая; три точки — на светлых поверхностях. */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {(['paper', 'tone', 'raised'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16 }}>
          <Menu items={EVENT_ACTIONS} />
        </Card>
      ))}
      <Card variant="hero" style={{ padding: 16 }}>
        <Menu items={EVENT_ACTIONS} trigger={<Button variant="ghost" size="sm" icon="more">Ещё</Button>} />
      </Card>
    </div>
  ),
};
