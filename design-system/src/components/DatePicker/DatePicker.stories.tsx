import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { DatePicker } from './DatePicker';
import { Card } from '../Card/Card';

const meta: Meta<typeof DatePicker> = {
  title: 'Формы/DatePicker',
  component: DatePicker,
  args: { label: 'Дата', value: '2026-06-06', size: 'md' },
  argTypes: { size: { control: 'select', options: ['md', 'sm'] }, disabled: { control: 'boolean' } },
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj<typeof DatePicker>;

/** Контролируемое поле: выбор дня закрывает календарь и пишет «ГГГГ-ММ-ДД». */
function Demo(args: React.ComponentProps<typeof DatePicker>) {
  const [value, setValue] = useState(args.value ?? '');
  return (
    <div style={{ maxWidth: 320, minHeight: 420 }}>
      <DatePicker {...args} value={value} onChange={setValue} />
    </div>
  );
}

export const Default: Story = { render: args => <Demo {...args} /> };

/** Без значения — плейсхолдер. */
export const Empty: Story = { args: { value: '' }, render: args => <Demo {...args} /> };

/** Диапазон: дни раньше min и позже max недоступны, стрелки месяца гаснут на границах. */
export const MinMax: Story = { args: { min: '2026-06-03', max: '2026-07-15' }, render: args => <Demo {...args} /> };

/** Ошибка — как у Field. */
export const Error: Story = { args: { value: '', error: 'Укажите дату первой тренировки' }, render: args => <Demo {...args} /> };

/** Компактный, для фильтров. */
export const Small: Story = { args: { size: 'sm', label: undefined, 'aria-label': 'Дата' }, render: args => <Demo {...args} /> };

export const Disabled: Story = { args: { disabled: true }, render: args => <Demo {...args} /> };

/** На серой плитке: поле берёт заливку поверхности (--vt-ctl), календарь — всегда белый. */
export const OnTone: Story = {
  render: args => (
    <Card variant="tone" style={{ padding: 20, maxWidth: 360 }}>
      <Demo {...args} />
    </Card>
  ),
};
