import type { Meta, StoryObj } from '@storybook/react';
import { Chip } from './Chip';
import { Card } from '../Card/Card';
import { Icon } from '../../icons';

const meta: Meta<typeof Chip> = {
  title: 'Компоненты/Chip',
  component: Chip,
  args: { children: 'Оплачено', tone: 'grass', size: 'sm' },
  argTypes: {
    tone: { control: 'select', options: ['neutral', 'solid', 'flame', 'orange', 'accent', 'amber', 'grass', 'rose', 'mine', 'queue', 'state'] },
    size: { control: 'inline-radio', options: ['sm', 'md'] },
    pill: { control: 'boolean' },
    dot: { control: 'boolean' },
  },
};
export default meta;

type Story = StoryObj<typeof Chip>;

export const Default: Story = {};
export const WithDot: Story = { args: { dot: true, tone: 'amber', children: 'Ждёт оплаты' } };
export const PillBadge: Story = { args: { tone: 'accent', size: 'md', pill: true, children: 'Популярный' } };

export const Tones: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxWidth: 420 }}>
      <Chip>за 2 ч</Chip>
      <Chip tone="solid">Владелец</Chip>
      <Chip tone="flame">Основной 12/14</Chip>
      <Chip tone="orange">энергия</Chip>
      <Chip tone="accent">Популярный</Chip>
      <Chip tone="amber">Ждёт оплаты</Chip>
      <Chip tone="grass">Оплачено</Chip>
      <Chip tone="rose">Мест нет</Chip>
    </div>
  ),
};

/** Статусная модель: оси не смешиваются в одном чипе. */
export const StatusModel: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      <Chip tone="mine"><Icon name="check" size={12} strokeWidth={2.4} />Иду</Chip>
      <Chip tone="queue"><Icon name="clock" size={12} strokeWidth={2.4} />В очереди · 2-й</Chip>
      <Chip tone="state">Запись закрыта</Chip>
    </div>
  ),
};

/** neutral на разных поверхностях: заливку даёт поверхность. */
export const NeutralOnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12 }}>
      {(['tone', 'raised', 'hero'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16 }}>
          <Chip>до 3 мест</Chip>
        </Card>
      ))}
    </div>
  ),
};
