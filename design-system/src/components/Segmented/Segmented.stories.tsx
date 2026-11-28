import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Segmented, type SegmentedOption } from './Segmented';
import { Card } from '../Card/Card';

function Live({ options, initial, label, fullWidth }: { options: SegmentedOption[]; initial: string; label: string; fullWidth?: boolean }) {
  const [v, setV] = useState(initial);
  return <Segmented options={options} value={v} onChange={setV} aria-label={label} fullWidth={fullWidth} />;
}

const VIEW: SegmentedOption[] = [
  { value: 'list', label: 'Список' },
  { value: 'calendar', label: 'Календарь' },
];

const meta: Meta<typeof Segmented> = {
  title: 'Формы/Segmented',
  component: Segmented,
};
export default meta;

type Story = StoryObj<typeof Segmented>;

/** «Список / Календарь» — витрина Brand System и шапка «События» кабинета. Стрелки ← → переключают;
 *  белая плашка переезжает пружиной, как капсула TabBar (во всех стори). */
export const Default: Story = { render: () => <Live options={VIEW} initial="list" label="Вид" /> };

/** «Планы / Активные абонементы» — экран «Абонементы» кабинета. */
export const Sections: Story = {
  render: () => (
    <Live
      options={[
        { value: 'plans', label: 'Планы' },
        { value: 'active', label: 'Активные абонементы' },
      ]}
      initial="plans"
      label="Раздел абонементов"
    />
  ),
};

/** Три и больше сегмента, со счётчиком. */
export const WithCount: Story = {
  render: () => (
    <Live
      options={[
        { value: 'all', label: 'Все', count: 17 },
        { value: 'requests', label: 'Заявки', count: 2 },
        { value: 'guests', label: 'Гости', count: 1 },
      ]}
      initial="all"
      label="Игроки"
    />
  ),
};

/** countTone="amber" — счётчик требует внимания (заявки); при нуле — нейтральный. */
export const CountAttention: Story = {
  render: () => (
    <Live
      options={[
        { value: 'all', label: 'Все', count: 17 },
        { value: 'active', label: 'Активные', count: 15 },
        { value: 'requests', label: 'Заявки', count: 2, countTone: 'amber' },
        { value: 'blocked', label: 'Заблокированы', count: 0 },
      ]}
      initial="all"
      label="Игроки"
    />
  ),
};

/** fullWidth — сегменты делят ширину контейнера поровну. */
export const FullWidth: Story = {
  render: () => (
    <div style={{ maxWidth: 320 }}>
      <Live options={VIEW} initial="calendar" label="Вид" fullWidth />
    </div>
  ),
};

/** Дорожка — постоянный --vt-bone-2: читается и на холсте, и на плитке, и в белой карточке.
 *  Герой не показан: вид на синем в макете противоречив (⚑ см. segmented.md). */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, maxWidth: 640 }}>
      {(['paper', 'tone', 'raised', 'cool', 'warm'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16 }}>
          <Live options={VIEW} initial="list" label={`Вид на поверхности ${v}`} />
        </Card>
      ))}
    </div>
  ),
};
