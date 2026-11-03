import type { Meta, StoryObj } from '@storybook/react';
import { Notice } from './Notice';
import { Button } from '../Button/Button';
import { Card } from '../Card/Card';

const meta: Meta<typeof Notice> = {
  title: 'Данные/Notice',
  component: Notice,
  args: {
    tone: 'cool',
    icon: 'gift',
    title: 'Бесплатный период до 14 ноября',
    children: 'События публикуются без списания credits. Осталось 29 дней.',
  },
  argTypes: {
    tone: { control: 'select', options: ['cool', 'grass', 'amber', 'rose'] },
  },
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj<typeof Notice>;

export const Default: Story = {};

/** Все тона — на сером холсте и на белой панели. */
export const Tones: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 12 }}>
      <Notice tone="cool" icon="clock" title="Запрос на бесплатный период отправлен">
        Проверим организацию и включим период — сообщим в Telegram.
      </Notice>
      <Notice tone="grass" icon="gift" title="Бесплатный период до 14 ноября">
        События публикуются без списания credits.
      </Notice>
      <Notice tone="amber" icon="card" title="Осталось 2 credits">
        Пополните баланс, чтобы публиковать события.
      </Notice>
      <Notice tone="rose" icon="close" title="Не получилось войти">
        Подпись Telegram устарела — попробуйте ещё раз.
      </Notice>
      <Card variant="paper" style={{ padding: 16 }}>
        <Notice tone="amber" icon="card" title="На белой панели">
          Тон тот же — заливка полупрозрачная.
        </Notice>
      </Card>
    </div>
  ),
};

/** С действием: кнопка справа, на узком экране — под текстом. */
export const WithActions: Story = {
  args: {
    tone: 'amber',
    icon: 'gift',
    title: 'Бесплатный период',
    children: 'Сейчас Volley Time бесплатен — запросите период, и события будут публиковаться без credits.',
    actions: (
      <Button size="sm" icon="send">
        Запросить
      </Button>
    ),
  },
};

/** Только заголовок. */
export const TitleOnly: Story = {
  args: { tone: 'grass', icon: 'check', title: 'Счёт оплачен — credits начислены', children: undefined },
};
