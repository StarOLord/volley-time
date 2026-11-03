import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Select, type SelectOption, type SelectProps } from './Select';
import { Card } from '../Card/Card';

const VENUES: SelectOption[] = [
  { value: 'v1', label: 'Школа №24, малый зал', sub: '15 Br/ч' },
  { value: 'v2', label: 'СК «Заслонова»', sub: '20 Br/ч' },
  { value: 'v3', label: 'Школа №3, большой зал', sub: '25 Br/ч' },
];
const LEVELS: SelectOption[] = [
  { value: 'all', label: 'Любой' },
  { value: 'ba', label: 'B / A' },
  { value: 'a', label: 'A · продвинутый' },
  { value: 'c', label: 'C · новички' },
];
const PERIODS: SelectOption[] = [
  { value: '2026-05', label: 'май 2026' },
  { value: '2026-04', label: 'апрель 2026' },
  { value: '2026-q2', label: 'Q2 2026' },
  { value: '2026', label: '2026 год' },
];
const MONTHS: SelectOption[] = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
].map((m, i) => ({ value: String(i + 1), label: `${m} 2026` }));

/** Контролируемая обёртка: стори хранит выбранное значение. */
function Demo(props: Partial<SelectProps>) {
  const [value, setValue] = useState(props.value);
  return <Select options={LEVELS} {...props} value={value} onChange={setValue} />;
}

const meta: Meta<typeof Select> = {
  title: 'Формы/Select',
  component: Select,
  args: { label: 'Уровень', options: LEVELS, value: 'ba', size: 'md' },
  argTypes: {
    size: { control: 'inline-radio', options: ['md', 'sm'] },
    disabled: { control: 'boolean' },
    icon: { control: 'text' },
  },
  render: args => <Demo {...args} />,
  decorators: [Story => <div style={{ maxWidth: 320, paddingBottom: 240 }}><Story /></div>],
  parameters: {
    docs: {
      description: {
        component:
          'Клавиатура: Tab — фокус на поле; Enter / Space / ↓ / ↑ — открыть; ↓ ↑ Home End — по вариантам; ' +
          'буква — к варианту на эту букву (повтор — следующий); Enter / Space — выбрать; Esc — закрыть и вернуть фокус; ' +
          'Tab — закрыть без выбора. Клик вне списка закрывает его.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof Select>;

export const Default: Story = {};
/** Зал с иконкой и второй строкой (цена) — витрина Brand System. */
export const WithIconAndSub: Story = { args: { label: 'Зал', icon: 'pin', options: VENUES, value: 'v1' } };
export const Placeholder: Story = { args: { label: 'Зал', icon: 'pin', options: VENUES, value: undefined, placeholder: 'Выберите зал' } };
/** Компактный — фильтр периода в журнале и отчётах кабинета. */
export const Small: Story = {
  args: { label: undefined, 'aria-label': 'Период', size: 'sm', icon: 'calendar', options: PERIODS, value: '2026-05' },
  decorators: [Story => <div style={{ width: 200 }}><Story /></div>],
};
/** Действие внизу списка: «Добавить зал» — открывает форму, не выбирая значение. ⚑ нет в Brand System. */
export const WithAction: Story = {
  args: { label: 'Зал', icon: 'pin', options: VENUES, value: 'v1', action: { label: 'Добавить зал', onSelect: () => alert('Форма нового зала') } },
  decorators: [Story => <div style={{ paddingBottom: 220 }}><Story /></div>],
};
export const WithError: Story = { args: { label: 'Зал', options: VENUES, value: undefined, placeholder: 'Выберите зал', error: 'Выберите зал — без него событие не создать' } };
export const Disabled: Story = { args: { disabled: true } };
/** Длинный список прокручивается (max-height 240); активный вариант всегда в зоне видимости. */
export const LongList: Story = { args: { label: 'Месяц', options: MONTHS, value: '10' } };

/** У нижнего края окна список открывается вверх. */
export const FlipsUp: Story = {
  decorators: [Story => <div style={{ maxWidth: 320, minHeight: '90vh', display: 'flex', alignItems: 'flex-end' }}><div style={{ width: '100%' }}><Story /></div></div>],
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
      <div style={{ width: 200 }}><Demo label="md · 14" options={LEVELS} value="ba" /></div>
      <div style={{ width: 200 }}><Demo label="sm · 13" size="sm" options={LEVELS} value="ba" /></div>
    </div>
  ),
};

/** Заливку даёт поверхность; панель списка всегда белая. */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {(['paper', 'tone', 'raised', 'hero'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Demo aria-label={`Зал на поверхности ${v}`} icon="pin" options={VENUES} value="v2" />
        </Card>
      ))}
    </div>
  ),
};
