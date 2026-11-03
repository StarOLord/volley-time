import type { Meta, StoryObj } from '@storybook/react';
import { DateBadge } from './DateBadge';
import { Card } from '../Card/Card';

const meta: Meta<typeof DateBadge> = {
  title: 'Данные/DateBadge',
  component: DateBadge,
  args: { dow: 'СР', day: 28, label: 'СР 28 мая' },
};
export default meta;

type Story = StoryObj<typeof DateBadge>;

/** На белой панели — серая плашка. */
export const OnPaper: Story = {
  render: args => (
    <Card variant="paper" style={{ padding: 16 }}>
      <DateBadge {...args} />
    </Card>
  ),
};

/** На сером холсте (tone) — белая: заливка от поверхности (--vt-ctl). */
export const OnTone: Story = {
  render: args => (
    <Card variant="tone" style={{ padding: 16, display: 'flex', gap: 8 }}>
      <DateBadge {...args} />
      <DateBadge dow="ВС" day={1} label="ВС 1 июня" />
    </Card>
  ),
};
