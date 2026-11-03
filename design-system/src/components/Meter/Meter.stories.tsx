import type { Meta, StoryObj } from '@storybook/react';
import { Meter } from './Meter';
import { Card } from '../Card/Card';

const meta: Meta<typeof Meter> = {
  title: 'Компоненты/Meter',
  component: Meter,
  args: { value: 86, tone: 'flame', label: 'Основной состав' },
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 100 } },
    tone: { control: 'select', options: ['flame', 'grass', 'amber', 'rose', 'capacity'] },
  },
  decorators: [Story => <div style={{ width: 260 }}><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof Meter>;

export const Default: Story = {};
export const Grass: Story = { args: { value: 70, tone: 'grass', label: 'Кампания «Новый мяч»' } };

/** Правило одно на всё приложение: ≥100 flame · >70 amber · иначе grass. ⚑ в макете ≥100 — rose. */
export const Capacity: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {([['Свободно', 50], ['Почти полно', 86], ['Мест нет', 100]] as const).map(([label, pct]) => (
        <div key={label}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-xs)', marginBottom: 6 }}>
            <span>{label}</span>
            <span>{pct}%</span>
          </div>
          <Meter value={pct} tone="capacity" label={label} />
        </div>
      ))}
    </div>
  ),
};

/** На синей поверхности (onHero): дорожка — белая линия; flame → оранжевый. */
export const OnHero: Story = {
  render: () => (
    <Card variant="hero" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Meter value={64} onHero label="Занято" />
      <Meter value={50} tone="capacity" onHero label="Свободно" />
      <Meter value={86} tone="capacity" onHero label="Почти полно" />
      <Meter value={100} tone="grass" onHero label="Сбор завершён" />
    </Card>
  ),
};
