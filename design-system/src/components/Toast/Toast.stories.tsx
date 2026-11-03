import type { Meta, StoryObj } from '@storybook/react';
import { Toast, ToastProvider, useToast } from './Toast';
import { Button } from '../Button/Button';

const meta: Meta<typeof Toast> = {
  title: 'Компоненты/Toast',
  component: Toast,
  args: { message: 'Событие дублировано', tone: 'default' },
  argTypes: { tone: { control: 'inline-radio', options: ['default', 'danger'] } },
};
export default meta;

type Story = StoryObj<typeof Toast>;

/** Вид плашки (без позиционирования): тёмная — по умолчанию. */
export const Default: Story = {};
/** Ошибка — красная. */
export const Danger: Story = { args: { tone: 'danger', message: 'Не удалось отправить в чат' } };

/** Длинное сообщение режется многоточием по ширине экрана. */
export const LongMessage: Story = {
  render: args => (
    <div style={{ width: 320 }}>
      <Toast {...args} style={{ maxWidth: '100%' }} message="Опубликовано в чате группы «Вечерний волейбол · Зелёный Луг»" />
    </div>
  ),
};

function Trigger() {
  const toast = useToast();
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <Button variant="ink" size="sm" onClick={() => toast('Событие дублировано · 4 июня 20:00')}>Тост</Button>
      <Button variant="danger-ghost" size="sm" onClick={() => toast('Не удалось сохранить', { tone: 'danger' })}>Тост-ошибка</Button>
    </div>
  );
}

/** ToastProvider + useToast: один тост за раз, новый заменяет старый, скрытие через 2,4 с. */
export const WithProvider: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <ToastProvider>
      <div style={{ minHeight: 240, padding: 24 }}>
        <Trigger />
      </div>
    </ToastProvider>
  ),
};
