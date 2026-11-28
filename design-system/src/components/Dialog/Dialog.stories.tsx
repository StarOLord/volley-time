import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Dialog } from './Dialog';
import { Button } from '../Button/Button';
import { Field } from '../Field/Field';
import { RadioCard } from '../RadioCard/RadioCard';
import { Avatar } from '../Avatar/Avatar';
import { Chip } from '../Chip/Chip';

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

/** Обычное подтверждение: синяя кнопка (primary), фокус — на подтверждении. Кнопки md, во всю ширину поровну. */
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

/** Окно-инструмент: свои кнопки (`actions`) вместо «Отмена / подтверждение» и крестик (`closeButton`).
 *  Кнопки делят ширину поровну; фокус при открытии — на первой доступной кнопке. */
function ToolDemo(args: React.ComponentProps<typeof Dialog>) {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ minHeight: 360, padding: 24 }}>
      <Button size="sm" onClick={() => setOpen(true)}>Открыть</Button>
      <Dialog
        {...args}
        open={open}
        onClose={() => setOpen(false)}
        actions={
          <>
            <Button variant="ghost" size="md" icon="copy">Скопировать</Button>
            <Button variant="telegram" size="md" icon="tg">Отправить в Telegram</Button>
          </>
        }
      >
        <Field label="Ссылка-приглашение" value="t.me/volleytime_bot?start=inv_8KQ2" readOnly icon="link" />
      </Dialog>
    </div>
  );
}

export const Tool: Story = {
  args: {
    danger: false,
    size: 'md',
    closeButton: true,
    title: 'Пригласить игрока',
    description: 'Игрок откроет ссылку в Telegram и попадёт в группу через бота.',
    confirmLabel: undefined,
  },
  render: args => <ToolDemo {...args} />,
};

/** Карточка объекта (size="lg", 640): `lead` — аватар слева от заголовка, в описании — бейдж и подпись.
 *  Длинное содержимое прокручивается в панели, кнопки прилипают к низу. */
export const ObjectCard: Story = {
  args: { danger: false, size: 'lg', closeButton: true, confirmLabel: undefined, title: 'Мария Лукашевич' },
  render: args => {
    const [open, setOpen] = useState(true);
    return (
      <div style={{ minHeight: 480, padding: 24 }}>
        <Button size="sm" onClick={() => setOpen(true)}>Открыть</Button>
        <Dialog
          {...args}
          open={open}
          onClose={() => setOpen(false)}
          lead={<Avatar size="lg" tone="amber">МЛ</Avatar>}
          description={<><Chip>Игрок</Chip> @masha_luk · в группе с 20 октября</>}
          actions={<><Button variant="ghost" icon="ticket">Начислить абонемент</Button><Button variant="telegram" icon="tg">Написать</Button></>}
        >
          {Array.from({ length: 16 }, (_, i) => (
            <p key={i} style={{ margin: '0 0 8px' }}>Строка содержимого {i + 1}</p>
          ))}
        </Dialog>
      </div>
    );
  },
};
