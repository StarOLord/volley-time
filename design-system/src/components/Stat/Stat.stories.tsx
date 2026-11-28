import type { Meta, StoryObj } from '@storybook/react';
import { Stat } from './Stat';
import { Button } from '../Button/Button';

const meta: Meta<typeof Stat> = {
  title: 'Данные/Stat',
  component: Stat,
  args: { label: 'Событий за месяц', value: '12', delta: '+3 к апрелю', size: 'md', tone: 'default', variant: 'tone' },
  argTypes: {
    tone: { control: 'select', options: ['default', 'grass', 'rose', 'amber'] },
    variant: { control: 'select', options: ['tone', 'raised', 'hero', 'warm', 'cool', 'night', 'paper'] },
    size: { control: 'select', options: ['md', 'lg', 'xl'] },
    orb: { control: 'boolean' },
  },
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj<typeof Stat>;

export const Default: Story = { render: args => <Stat {...args} style={{ width: 240 }} /> };

/** Тона значения: приход, расход, долг — как KPI кассы. */
export const Tones: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
      <Stat label="Активных сборов" value="2" />
      <Stat label="Поступило" value="+318,50 Br" tone="grass" />
      <Stat label="Списано" value="−70,00 Br" tone="rose" />
      <Stat label="Долги" value="15,00 Br" tone="amber" delta="напомнить игрокам" />
    </div>
  ),
};

/** Размеры: md (24), lg (34), xl (56, значение прижато к низу). */
export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 16, alignItems: 'stretch' }}>
      <Stat size="md" label="Продано за май" value="5" delta="+110 Br ср. чек" />
      <Stat size="lg" label="Бронирований" value="168" delta="87% заполнение" />
      <Stat size="xl" label="Касса" value="+248,50 Br" delta="+82,50 за неделю" style={{ minHeight: 240 }} />
    </div>
  ),
};

/** Обзор кабинета: герой «Касса» с кругом на две строки + тональные плитки. */
export const DashboardHero: Story = {
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0,1.35fr) minmax(0,1fr) minmax(0,1fr)',
        gridTemplateRows: 'auto auto',
        gap: 16,
      }}
    >
      <Stat variant="hero" size="xl" orb label="Касса" value="+248,50 Br" delta="+82,50 за неделю" style={{ gridRow: 'span 2' }} />
      <Stat variant="warm" size="lg" label="Событий за месяц" value="12" delta="+3 к апрелю" />
      <Stat variant="cool" size="lg" label="Бронирований" value="168" delta="87% заполнение" />
      <Stat size="lg" tone="amber" label="Активные абонементы" value="9" delta="2 истекают на неделе" style={{ gridColumn: 'span 2' }} />
    </div>
  ),
};

/** Тона на синей и тёмной поверхности — светлые версии. */
export const OnDark: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
      <Stat variant="hero" size="lg" label="Баланс кассы" value="+248,50 Br" delta="обновлено 14:22 сегодня" />
      <Stat variant="hero" label="Поступило" value="+318,50 Br" tone="grass" />
      <Stat variant="night" label="Списано" value="−70,00 Br" tone="rose" />
      <Stat variant="night" label="Долги" value="15,00 Br" tone="amber" />
    </div>
  ),
};

/** На приподнятой карточке. */
export const Raised: Story = {
  render: () => <Stat variant="raised" size="lg" label="Доход с абонементов" value="+540 Br" tone="grass" delta="43% поступлений" style={{ width: 280 }} />,
};

/** Загрузка: подпись на месте, значение и строка изменения — болванками; на синем герое болванка светлая. */
export const Loading: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
      <Stat variant="hero" size="xl" orb label="Касса" loading style={{ minHeight: 200 }} />
      <Stat variant="warm" size="lg" label="Ближайших событий" loading />
      <Stat variant="paper" size="lg" label="Активные абонементы" loading />
      <Stat label="Долги" loading />
    </div>
  ),
};

/** `action` — кнопка справа по центру плитки («Баланс кассы» → «Добавить запись»); на герое — `Button variant="white"`. */
export const WithAction: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 14, width: 520 }}>
      <Stat variant="hero" size="lg" label="Баланс кассы" value="+248,50 Br" delta="за неделю +82,50 Br" action={<Button variant="white" icon="plus">Добавить запись</Button>} />
      <Stat variant="hero" size="lg" label="Баланс кассы" loading action={<Button variant="white" icon="plus">Добавить запись</Button>} />
      <Stat variant="paper" label="Активные абонементы" value="18" action={<Button variant="ghost" size="sm">Все</Button>} />
    </div>
  ),
};
