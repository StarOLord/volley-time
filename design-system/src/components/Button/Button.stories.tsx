import type { Meta, StoryObj } from '@storybook/react';
import { Button } from './Button';
import { Card } from '../Card/Card';

const meta: Meta<typeof Button> = {
  title: 'Компоненты/Button',
  component: Button,
  args: { children: 'Записаться', variant: 'primary', size: 'md' },
  argTypes: {
    variant: { control: 'select', options: ['primary', 'accent', 'ink', 'ghost', 'telegram', 'danger', 'danger-ghost', 'link'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    fullWidth: { control: 'boolean' },
    disabled: { control: 'boolean' },
  },
};
export default meta;

type Story = StoryObj<typeof Button>;

export const Primary: Story = {};
export const Accent: Story = { args: { variant: 'accent', size: 'lg', icon: 'tg', children: 'Создать группу бесплатно' } };
export const Ink: Story = { args: { variant: 'ink', children: 'Подтвердить' } };
export const Ghost: Story = { args: { variant: 'ghost', children: 'Отмена' } };
export const Telegram: Story = { args: { variant: 'telegram', size: 'lg', icon: 'tg', children: 'Войти через Telegram' } };
export const Danger: Story = { args: { variant: 'danger', size: 'sm', children: 'Отменить событие' } };
/** link — действие внутри плитки или строки: текст цвета акцента без подложки. */
export const Link: Story = { args: { variant: 'link', size: 'sm', icon: 'chevronR', iconPosition: 'right', children: 'Карта' } };

export const DangerGhost: Story = { args: { variant: 'danger-ghost', size: 'sm', icon: 'close', children: 'Отменить' } };
/** Точка «есть новое» — «Что нового» в шапке кабинета. */
export const Badge: Story = { args: { variant: 'ghost', icon: 'sparkle', badge: true, children: 'Что нового' } };
export const Disabled: Story = { args: { disabled: true } };
export const AsLink: Story = { args: { href: '#start', variant: 'ink', children: 'Создать группу' } };

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <Button size="sm">sm · 13</Button>
      <Button size="md">md · 14</Button>
      <Button size="lg">lg · 16</Button>
    </div>
  ),
};

export const AllVariants: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      <Button variant="primary">Записаться</Button>
      <Button variant="accent">Открыть</Button>
      <Button variant="ink">Подтвердить</Button>
      <Button variant="ghost">Отмена</Button>
      <Button variant="telegram" icon="tg">Открыть Mini App</Button>
      <Button variant="danger">Удалить</Button>
      <Button variant="danger-ghost">Отменить событие</Button>
      <Button disabled>Недоступно</Button>
    </div>
  ),
};

/** ghost не меняет проп — заливку ему даёт поверхность (инверсия тона). */
export const GhostOnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 180px)', gap: 12 }}>
      {(['tone', 'warm', 'cool', 'raised', 'hero', 'night'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 'var(--fs-xs)' }}>{v}</span>
          <Button variant="ghost" size="sm">Отмена</Button>
          <Button variant="danger-ghost" size="sm">Отменить</Button>
        </Card>
      ))}
    </div>
  ),
};

/** white — белая кнопка на синем герое и тёмной плитке: действие внутри плитки-метрики («Добавить запись»). */
export const White: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12 }}>
      {(['hero', 'night'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 20, display: 'flex', gap: 12 }}>
          <Button variant="white" icon="plus">Добавить запись</Button>
          <Button variant="white" size="sm">Подробнее</Button>
        </Card>
      ))}
    </div>
  ),
};

/** Опасные действия: алерт (ghost + danger), строка «Опасной зоны» кабинета (danger-ghost), отключённые. */
export const DangerStates: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="ghost" size="sm">Отмена</Button>
        <Button variant="danger" size="sm">Отменить событие</Button>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="danger-ghost" size="sm">Архивировать группу</Button>
        <Button variant="danger-ghost" size="sm">Удалить группу</Button>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="danger" size="sm" disabled>Удалить</Button>
        <Button variant="danger-ghost" size="sm" disabled>Отменить</Button>
      </div>
    </div>
  ),
};
