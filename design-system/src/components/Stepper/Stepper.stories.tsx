import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Stepper, type StepperProps } from './Stepper';
import { Card } from '../Card/Card';

function Live(props: Omit<StepperProps, 'value' | 'onChange'> & { initial: number }) {
  const { initial, ...rest } = props;
  const [v, setV] = useState(initial);
  return <Stepper {...rest} value={v} onChange={setV} />;
}

const meta: Meta<typeof Stepper> = {
  title: 'Формы/Stepper',
  component: Stepper,
};
export default meta;

type Story = StoryObj<typeof Stepper>;

/** Голый счётчик: подпись снаружи (vt-label), имя группы — aria-label. */
export const Default: Story = { render: () => <Live aria-label="Мест на одного игрока" unit="мест" initial={2} max={10} /> };

/** На границах «−» / «+» недоступны. */
export const AtBounds: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 24 }}>
      <Live aria-label="На минимуме" initial={1} max={10} />
      <Live aria-label="На максимуме" initial={10} max={10} />
      <Stepper aria-label="Недоступен" value={4} onChange={() => {}} disabled />
    </div>
  ),
};

/** Шаг больше 1 и двузначные числа — ширина числа не прыгает. */
export const Step: Story = { render: () => <Live aria-label="Основной состав — мест" unit="мест" initial={12} min={2} max={30} step={2} /> };

/** Строка из витрины Brand System: подпись слева, счётчик справа, внутри плитки. */
export const WithLabel: Story = {
  render: () => (
    <Card style={{ padding: '12px 14px', maxWidth: 320 }}>
      <Live label="Сессий в абонементе" unit="сессий" initial={8} />
    </Card>
  ),
};

/** «−» и «+» — ghost-кнопки: заливку дают поверхности. */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, maxWidth: 640 }}>
      {(['paper', 'tone', 'raised', 'cool', 'hero'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: '12px 14px' }}>
          <Live label={`Поверхность ${v}`} initial={3} max={10} />
        </Card>
      ))}
    </div>
  ),
};
