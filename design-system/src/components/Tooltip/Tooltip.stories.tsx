import type { Meta, StoryObj } from '@storybook/react';
import { Tooltip } from './Tooltip';
import { Button } from '../Button/Button';
import { Card } from '../Card/Card';

const meta: Meta<typeof Tooltip> = {
  title: 'Компоненты/Tooltip',
  component: Tooltip,
  decorators: [Story => <div style={{ padding: '56px 24px 24px' }}><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof Tooltip>;

/** Наведите или сфокусируйте кнопку (Tab). */
export const Default: Story = {
  args: { content: 'Подтвердить оплату', children: <Button variant="ghost">Наведите</Button> },
};

/** Столбец графика: триггер — фокусируемый блок (tabIndex={0}), подсказка — точные данные. */
export const ChartBar: Story = {
  render: () => (
    <Card variant="paper" style={{ padding: 24, display: 'inline-flex', alignItems: 'flex-end', gap: 10, height: 120 }}>
      {[42, 68, 51, 88].map((h, i) => (
        <Tooltip key={i} content={`Неделя ${i + 1} · +${h},00 Br`}>
          <div
            tabIndex={0}
            aria-label={`Неделя ${i + 1}: +${h},00 Br`}
            style={{ width: 32, height: h, borderRadius: 'var(--r-xs)', background: i === 3 ? 'var(--vt-flame)' : 'var(--vt-bone-2)' }}
          />
        </Tooltip>
      ))}
    </Card>
  ),
};

/** Всегда видна (для проверки вида в Light и Dark). */
export const Visible: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 24 }}>
      {(['paper', 'tone'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: '48px 24px 16px' }}>
          <span style={{ position: 'relative', display: 'inline-flex' }}>
            <span role="tooltip" style={{ position: 'absolute', left: '50%', bottom: 'calc(100% + 6px)', transform: 'translateX(-50%)', padding: '6px 10px', borderRadius: 'var(--r-sm)', background: 'var(--vt-night)', color: 'var(--vt-on-hero)', boxShadow: 'var(--vt-shadow-float)', fontSize: 'var(--fs-xs)', fontWeight: 600, whiteSpace: 'nowrap' }}>
              18–24 мая · +47,80 Br
            </span>
            <Button variant="ghost" size="sm">Триггер</Button>
          </span>
        </Card>
      ))}
    </div>
  ),
};
