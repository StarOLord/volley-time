import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Drawer } from './Drawer';
import { Button } from '../Button/Button';
import { Segmented } from '../Segmented/Segmented';

const meta: Meta<typeof Drawer> = {
  title: 'Компоненты/Drawer',
  component: Drawer,
  parameters: { layout: 'fullscreen' },
  args: { open: true, title: 'Что нового' },
  argTypes: { open: { control: 'boolean' } },
};
export default meta;

type Story = StoryObj<typeof Drawer>;

const Text = () => (
  <>
    {Array.from({ length: 12 }, (_, i) => (
      <p key={i} style={{ margin: '0 0 12px', lineHeight: 1.5 }}>
        Пункт {i + 1}. Длинное содержимое прокручивается внутри панели, заголовок и полоса фильтров остаются на месте.
      </p>
    ))}
  </>
);

function Demo(args: React.ComponentProps<typeof Drawer>) {
  const [open, setOpen] = useState(args.open);
  return (
    <div style={{ minHeight: 480, padding: 24 }}>
      <Button variant="ink" size="sm" onClick={() => setOpen(true)}>Открыть</Button>
      <Drawer {...args} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Заголовок + прокручиваемое содержимое. */
export const Default: Story = { render: args => <Demo {...args}><Text /></Demo> };

function WithToolbarDemo(args: React.ComponentProps<typeof Drawer>) {
  const [filter, setFilter] = useState('all');
  return (
    <Demo
      {...args}
      toolbar={
        <Segmented
          aria-label="Фильтр"
          options={[
            { value: 'all', label: 'Все' },
            { value: 'new', label: 'Новое' },
            { value: 'improved', label: 'Улучшили' },
            { value: 'fixed', label: 'Исправили' },
          ]}
          value={filter}
          onChange={setFilter}
        />
      }
    >
      <Text />
    </Demo>
  );
}

/** С полосой под заголовком (фильтры) — она не прокручивается. */
export const WithToolbar: Story = { render: args => <WithToolbarDemo {...args} /> };

/** С действием в шапке — слева от крестика («Прочитать всё»). */
export const WithActions: Story = {
  render: args => (
    <Demo {...args} title="Уведомления" actions={<Button variant="ghost" icon="check">Прочитать всё</Button>}>
      <Text />
    </Demo>
  ),
};

/** Закрыта: ничего не рендерит, открывается кнопкой. */
export const Closed: Story = { args: { open: false }, render: args => <Demo {...args}><Text /></Demo> };
