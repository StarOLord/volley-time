import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Dialog } from './Dialog';
import { Button } from '../Button/Button';
import { Field } from '../Field/Field';
import { RadioCard } from '../RadioCard/RadioCard';

const meta: Meta<typeof Dialog> = {
  title: 'Компоненты/Dialog',
  component: Dialog,
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    title: 'Отменить событие?',
    description: 'Все записи будут отменены. Credit вернётся, если запись не открывалась.',
    confirmLabel: 'Отменить событие',
    danger: true,
  },
  argTypes: { danger: { control: 'boolean' }, open: { control: 'boolean' } },
};
export default meta;

type Story = StoryObj<typeof Dialog>;

/** Открыт по умолчанию; закрытие в стори — через кнопку «Открыть» снова. */
function Demo(args: React.ComponentProps<typeof Dialog>) {
  const [open, setOpen] = useState(args.open);
  return (
    <div style={{ minHeight: 360, padding: 24 }}>
      <Button variant={args.danger ? 'danger-ghost' : 'ink'} size="sm" onClick={() => setOpen(true)}>Открыть</Button>
      <Dialog {...args} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Опасное действие: красная кнопка, фокус при открытии — на «Отмене». */
export const Danger: Story = { render: args => <Demo {...args} /> };

/** Обычное подтверждение: тёмная кнопка (ink), фокус — на подтверждении. */
export const Confirm: Story = {
  args: { danger: false, title: 'Опубликовать в чате группы?', description: 'Участники получат уведомление в Telegram.', confirmLabel: 'Опубликовать' },
  render: args => <Demo {...args} />,
};

/** Без описания — только вопрос. */
export const TitleOnly: Story = {
  args: { description: undefined, title: 'Удалить абонемент?', confirmLabel: 'Удалить' },
  render: args => <Demo {...args} />,
};

/** Дополнительное содержимое между текстом и кнопками. */
export const WithContent: Story = {
  args: { title: 'Отклонить заявку?', description: 'Игрок увидит причину в Telegram.', confirmLabel: 'Отклонить' },
  render: args => (
    <Demo {...args}>
      <Field label="Причина" placeholder="Например, нет мест" />
    </Demo>
  ),
};

/** Длинный текст: описание переносится, ширина панели не больше 360. */
export const LongText: Story = {
  args: {
    title: 'Архивировать группу «Вечерний волейбол · Зелёный Луг»?',
    description: 'Расписание остановится, будущие события будут отменены, а участники получат уведомление. Группу можно будет восстановить из архива в течение 30 дней.',
    confirmLabel: 'Архивировать',
  },
  render: args => <Demo {...args} />,
};

/** Широкое окно (size="md", 480): выбор варианта в окне, кнопка подтверждения называет итог. */
function ChoiceDemo(args: React.ComponentProps<typeof Dialog>) {
  const [pick, setPick] = useState('30');
  const packs = [
    { credits: '10', price: 50 },
    { credits: '30', price: 120 },
    { credits: '100', price: 350 },
  ];
  const price = packs.find(p => p.credits === pick)?.price;
  return (
    <Demo {...args} confirmLabel={`Купить за ${price} Br`}>
      <div role="radiogroup" aria-label="Пакет" style={{ display: 'grid', gap: 8 }}>
        {packs.map(p => (
          <RadioCard key={p.credits} checked={pick === p.credits} onChange={() => setPick(p.credits)} label={`${p.credits} credits`} description={`${p.price} Br`} />
        ))}
      </div>
    </Demo>
  );
}

export const Wide: Story = {
  args: { danger: false, size: 'md', title: 'Купить credits', description: 'Чем больше пакет, тем дешевле каждый credit.', confirmLabel: 'Купить' },
  render: args => <ChoiceDemo {...args} />,
};
