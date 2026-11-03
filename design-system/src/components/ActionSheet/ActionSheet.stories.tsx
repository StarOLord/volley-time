import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ActionSheet, type ActionSheetEntry } from './ActionSheet';
import { Button } from '../Button/Button';

const EVENT_ACTIONS: ActionSheetEntry[] = [
  { icon: 'globe', label: 'Открыть событие' },
  { icon: 'copy', label: 'Дублировать' },
  { icon: 'send', label: 'В чат группы' },
  'divider',
  { icon: 'close', label: 'Отменить событие', tone: 'danger' },
];

const meta: Meta<typeof ActionSheet> = {
  title: 'Компоненты/ActionSheet',
  component: ActionSheet,
  parameters: { layout: 'fullscreen' },
  args: { open: true, title: 'Основа · 28 мая', sub: 'Вт · 20:00 · Зелёный Луг', items: EVENT_ACTIONS },
};
export default meta;

type Story = StoryObj<typeof ActionSheet>;

function Demo(args: React.ComponentProps<typeof ActionSheet>) {
  const [open, setOpen] = useState(args.open);
  const [picked, setPicked] = useState('—');
  const items = args.items.map(it => (it === 'divider' ? it : { ...it, onSelect: () => setPicked(it.label) }));
  return (
    <div style={{ minHeight: 480, padding: 24, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
      <Button variant="ghost" size="sm" icon="more" onClick={() => setOpen(true)}>Действия</Button>
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--vt-mute-2)' }}>Выбрано: {picked}</span>
      <ActionSheet {...args} items={items} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Действия с событием: иконки, разделитель, опасная строка. */
export const Actions: Story = { render: args => <Demo {...args} /> };

/** Выбор одного из нескольких: пояснение справа (sub). */
export const PickWithSub: Story = {
  args: {
    title: '28 мая · 3 события',
    sub: 'Выберите тренировку',
    items: [
      { icon: 'calendar', label: '18:00 · Новички', sub: '8/12' },
      { icon: 'calendar', label: '20:00 · Основа', sub: '14/14' },
      { icon: 'calendar', label: '21:30 · Игровая', sub: '6/12' },
    ],
  },
  render: args => <Demo {...args} />,
};

/** Текущий выбор — синяя галочка справа. */
export const Checked: Story = {
  args: {
    title: 'Сортировка',
    sub: undefined,
    items: [
      { label: 'По дате', checked: true },
      { label: 'По заполненности' },
      { label: 'По названию' },
    ],
  },
  render: args => <Demo {...args} />,
};

/** Без заголовка: только строки (доступное имя — aria-label). */
export const NoTitle: Story = {
  args: { title: undefined, sub: undefined, 'aria-label': 'Действия с участником' },
  render: args => <Demo {...args} />,
};

/** Длинный список прокручивается внутри шторки. */
export const LongList: Story = {
  args: {
    title: 'Площадка',
    sub: undefined,
    items: Array.from({ length: 16 }, (_, i) => ({ icon: 'pin' as const, label: `Зал № ${i + 1}`, checked: i === 2 })),
  },
  render: args => <Demo {...args} />,
};
