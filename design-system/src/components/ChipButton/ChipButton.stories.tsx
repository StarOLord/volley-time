import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ChipButton } from './ChipButton';
import { Card } from '../Card/Card';

const meta: Meta<typeof ChipButton> = {
  title: 'Формы/ChipButton',
  component: ChipButton,
  args: { children: 'Аренда зала', selected: false, size: 'sm' },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md'] },
    countTone: { control: 'inline-radio', options: ['default', 'amber'] },
    selected: { control: 'boolean' },
    disabled: { control: 'boolean' },
  },
};
export default meta;

type Story = StoryObj<typeof ChipButton>;

export const Default: Story = {};
export const Selected: Story = { args: { selected: true } };
export const Disabled: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 6 }}>
      <ChipButton disabled>Мячи</ChipButton>
      <ChipButton disabled selected>Судья</ChipButton>
    </div>
  ),
};

/** sm — «Chip-buttons» Brand System: категория расхода. Один из набора — role="radio" внутри radiogroup. */
export const CategoryPicker: Story = {
  render: function Render() {
    const [cat, setCat] = useState('Аренда зала');
    return (
      <div role="radiogroup" aria-label="Категория" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', maxWidth: 320 }}>
        {['Аренда зала', 'Мячи', 'Судья', 'Прочее'].map(c => (
          <ChipButton key={c} role="radio" selected={cat === c} onClick={() => setCat(c)}>
            {c}
          </ChipButton>
        ))}
      </div>
    );
  },
};

/** sm с иконкой — выбор колонок экспорта (несколько сразу, aria-pressed). */
export const MultiSelect: Story = {
  render: function Render() {
    const [on, setOn] = useState<Record<string, boolean>>({ date: true, player: true, sum: false, method: false });
    const labels: Record<string, string> = { date: 'Дата', player: 'Игрок', sum: 'Сумма', method: 'Способ' };
    return (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {Object.keys(labels).map(k => (
          <ChipButton key={k} selected={on[k]} icon={on[k] ? 'check' : undefined} onClick={() => setOn(s => ({ ...s, [k]: !s[k] }))}>
            {labels[k]}
          </ChipButton>
        ))}
      </div>
    );
  },
};

/** md — полоса фильтров кабинета со счётчиками; «Заявки» — бейдж amber. */
export const FilterStrip: Story = {
  render: function Render() {
    const [f, setF] = useState('all');
    const items: [string, string, number, ('default' | 'amber')?][] = [
      ['all', 'Все', 17],
      ['active', 'Активные', 14],
      ['requests', 'Заявки', 2, 'amber'],
      ['guests', 'Гости', 1],
      ['blocked', 'Заблокированы', 1],
    ];
    return (
      <div role="radiogroup" aria-label="Фильтр игроков" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {items.map(([id, l, n, tone]) => (
          <ChipButton key={id} role="radio" size="md" selected={f === id} count={n} countTone={tone} onClick={() => setF(id)}>
            {l}
          </ChipButton>
        ))}
      </div>
    );
  },
};

/** md — кнопки-варианты срока отмены (Настройки → Расписание по умолчанию). */
export const Options: Story = {
  render: function Render() {
    const [t, setT] = useState('за 2 ч');
    return (
      <div role="radiogroup" aria-label="Крайний срок отмены" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {['в любое время', 'за 1 ч', 'за 2 ч', 'за 6 ч', 'за 24 ч'].map(x => (
          <ChipButton key={x} role="radio" size="md" selected={t === x} onClick={() => setT(x)}>
            {x}
          </ChipButton>
        ))}
      </div>
    );
  },
};

/** Невыбранная берёт заливку у поверхности (--vt-ctl). */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, maxWidth: 640 }}>
      {(['paper', 'tone', 'raised', 'cool', 'hero'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <ChipButton selected>Аренда зала</ChipButton>
            <ChipButton>Мячи</ChipButton>
            <ChipButton>Судья</ChipButton>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <ChipButton size="md" selected count={17}>Все</ChipButton>
            <ChipButton size="md" count={2} countTone="amber">Заявки</ChipButton>
            <ChipButton size="md" count={1}>Гости</ChipButton>
          </div>
        </Card>
      ))}
    </div>
  ),
};
