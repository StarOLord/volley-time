import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { RadioCard } from './RadioCard';
import { Card } from '../Card/Card';

const meta: Meta<typeof RadioCard> = {
  title: 'Формы/RadioCard',
  component: RadioCard,
  args: { label: 'Наличными организатору', checked: false },
  argTypes: { checked: { control: 'boolean' }, disabled: { control: 'boolean' } },
  decorators: [Story => <div role="radiogroup" aria-label="Пример" style={{ maxWidth: 360 }}><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof RadioCard>;

export const Default: Story = {};
export const Checked: Story = { args: { checked: true } };
export const Disabled: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <RadioCard label="Переводом на карту" checked={false} disabled />
      <RadioCard label="Наличными организатору" checked disabled />
    </div>
  ),
};

/** Brand System «Radio · выбор оплаты»: только название. Стрелки ↑ ↓ переключают внутри группы. */
export const Payment: Story = {
  decorators: [],
  render: function Render() {
    const [pay, setPay] = useState('cash');
    return (
      <div role="radiogroup" aria-label="Способ оплаты" style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 300 }}>
        {[
          ['cash', 'Наличными организатору'],
          ['transfer', 'Переводом на карту'],
        ].map(([v, l]) => (
          <RadioCard key={v} value={v} label={l} checked={pay === v} onChange={() => setPay(v)} />
        ))}
      </div>
    );
  },
};

/** Кабинет «Оплата по умолчанию»: название, пояснение и числовой пример. */
export const WithDescription: Story = {
  decorators: [],
  render: function Render() {
    const [mode, setMode] = useState('fixed');
    return (
      <div role="radiogroup" aria-label="Оплата по умолчанию" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 520 }}>
        <RadioCard
          value="fixed"
          label="Фиксированная цена"
          description="Каждый платит одну и ту же сумму за место."
          meta="15 Br × 12 мест = 180 Br"
          checked={mode === 'fixed'}
          onChange={() => setMode('fixed')}
        />
        <RadioCard
          value="split"
          label="Делим общую сумму"
          description="Известна стоимость аренды — делится на всех после закрытия записи."
          meta="180 Br ÷ 12 мест = 15 Br за место"
          checked={mode === 'split'}
          onChange={() => setMode('split')}
        />
      </div>
    );
  },
};

/** Без выбранного варианта: в Tab-порядке первая карточка. */
export const NothingChecked: Story = {
  decorators: [],
  render: function Render() {
    const [v, setV] = useState<string | null>(null);
    return (
      <div role="radiogroup" aria-label="Кто видит сбор" style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 360 }}>
        {[
          ['all', 'Вся группа'],
          ['team', 'Только состав турнира'],
          ['link', 'По ссылке'],
        ].map(([k, l]) => (
          <RadioCard key={k} value={k} label={l} checked={v === k} onChange={() => setV(k)} />
        ))}
      </div>
    );
  },
};

/** Заливка невыбранной — от поверхности (--vt-ctl); выбранная — мягкий синий поверх неё. */
export const OnSurfaces: Story = {
  decorators: [],
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, maxWidth: 720 }}>
      {(['paper', 'tone', 'raised', 'cool'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16 }}>
          <div role="radiogroup" aria-label={`Оплата на поверхности ${v}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <RadioCard label="Наличными организатору" checked />
            <RadioCard label="Переводом на карту" description="Реквизиты придут в Telegram." checked={false} />
          </div>
        </Card>
      ))}
    </div>
  ),
};
