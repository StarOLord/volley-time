import type { Meta, StoryObj } from '@storybook/react';
import { EmptyState } from './EmptyState';
import { Button } from '../Button/Button';
import { Card } from '../Card/Card';

const meta: Meta<typeof EmptyState> = {
  title: 'Данные/EmptyState',
  component: EmptyState,
  args: {
    icon: 'calendar',
    tone: 'cool',
    size: 'md',
    title: 'Событий пока нет',
    description: 'Создайте первую тренировку — игроки увидят её в Mini App и смогут записаться.',
  },
  argTypes: {
    tone: { control: 'select', options: ['cool', 'flame', 'grass', 'amber', 'rose', 'orange', 'bone'] },
    size: { control: 'select', options: ['sm', 'md'] },
  },
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj<typeof EmptyState>;

/** md — вместо раздела страницы, на белой панели. */
export const Default: Story = {
  render: args => (
    <Card variant="paper" style={{ padding: 24 }}>
      <EmptyState
        {...args}
        actions={
          <>
            <Button size="sm" icon="plus">Новое событие</Button>
            <Button variant="ghost" size="sm">Шаблоны расписания</Button>
          </>
        }
      />
    </Card>
  ),
};

/** sm — внутри панели дашборда: плитка 38, заголовок 14. */
export const Small: Story = {
  args: { size: 'sm', icon: 'wallet', tone: 'amber', title: 'Платежей пока нет', description: 'Здесь появятся оплаты наличными и переводом, которые нужно подтвердить.' },
  render: args => (
    <Card variant="paper" style={{ padding: 16, maxWidth: 360 }}>
      <EmptyState {...args} titleAs="h3" />
    </Card>
  ),
};

/** Без иконки и действий — только текст. */
export const TextOnly: Story = {
  args: { icon: undefined, size: 'sm', title: 'Операций пока нет', description: 'Покупки и списания credits появятся здесь.' },
  render: args => (
    <Card variant="paper" style={{ padding: 16, maxWidth: 360 }}>
      <EmptyState {...args} />
    </Card>
  ),
};

/** Тона плитки иконки. */
export const Tones: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
      {(['cool', 'flame', 'grass', 'amber', 'rose', 'orange', 'bone'] as const).map(t => (
        <Card key={t} variant="paper" style={{ padding: 16 }}>
          <EmptyState size="sm" icon="chart" tone={t} title={`tone="${t}"`} description="Пояснение в одну строку." />
        </Card>
      ))}
    </div>
  ),
};

/** На серой плитке (tone). */
export const OnTone: Story = {
  render: args => (
    <Card variant="tone" style={{ padding: 24 }}>
      <EmptyState {...args} />
    </Card>
  ),
};
