import type { Meta, StoryObj } from '@storybook/react';
import { IconButton } from './IconButton';
import { Card } from '../Card/Card';

const meta: Meta<typeof IconButton> = {
  title: 'Компоненты/IconButton',
  component: IconButton,
  args: { icon: 'bell', label: 'Уведомления', variant: 'ghost', size: 'md' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'ghost', 'plain', 'success', 'danger'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    badge: { control: 'boolean' },
    disabled: { control: 'boolean' },
  },
};
export default meta;

type Story = StoryObj<typeof IconButton>;

export const Ghost: Story = {};

/** primary — основное действие иконкой: «Пригласить» над таблицей «Игроков», слева от поиска. */
export const Primary: Story = { args: { variant: 'primary', icon: 'plus', label: 'Пригласить', size: 'sm' } };
/** Колокольчик в шапке кабинета: точка — есть непрочитанные. Имя для скринридера — «Уведомления, есть новые». */
export const WithBadge: Story = { args: { badge: true, size: 'sm' } };
/** Три точки в строке таблицы (ActionMore макета). */
export const Plain: Story = { args: { variant: 'plain', icon: 'more', label: 'Действия', size: 'sm' } };
/** success / danger — «Принять» и «Отклонить» заявку в строке (кабинет → «Игроки»). */
export const Decision: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 6 }}>
      <IconButton variant="success" icon="check" label="Принять" />
      <IconButton variant="danger" icon="close" label="Отклонить" />
    </div>
  ),
};
export const Disabled: Story = { args: { disabled: true, icon: 'chevronL', label: 'Предыдущая страница', size: 'sm' } };
export const AsLink: Story = { args: { href: '#settings', icon: 'settings', label: 'Настройки' } };

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <IconButton size="sm" icon="search" label="Поиск" />
      <IconButton size="md" icon="search" label="Поиск" />
      <IconButton size="lg" icon="search" label="Поиск" />
      <IconButton size="sm" variant="plain" icon="more" label="Действия" />
      <IconButton size="md" variant="plain" icon="more" label="Действия" />
    </div>
  ),
};

/** lg — колокольчик в шапке Mini App рядом с переключателем группы (высота 48). */
export const BadgeEdge: Story = { args: { badge: true, badgePlacement: 'edge' } };
export const Large: Story = { args: { size: 'lg', badge: true } };

/** Пагинация под таблицей кабинета. Фокус — Tab, нажатие — Enter / Space. */
export const Pagination: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 4 }}>
      <IconButton size="sm" icon="chevronL" label="Предыдущая страница" disabled />
      <IconButton size="sm" icon="chevronR" label="Следующая страница" />
    </div>
  ),
};

/** ghost берёт заливку у поверхности, как Button ghost. */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {(['paper', 'tone', 'raised', 'hero'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: 'flex', gap: 8 }}>
          <IconButton icon="bell" label="Уведомления" badge />
          <IconButton icon="edit" label="Изменить" size="sm" />
          <IconButton icon="more" label="Действия" size="sm" variant="plain" />
        </Card>
      ))}
    </div>
  ),
};
