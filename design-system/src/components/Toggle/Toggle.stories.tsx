import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Toggle, type ToggleProps } from './Toggle';
import { Card } from '../Card/Card';
import { Button } from '../Button/Button';

/** Обёртка со своим состоянием — чтобы тумблер в стори переключался. */
function Live(props: Omit<ToggleProps, 'checked' | 'onChange'> & { initial?: boolean }) {
  const { initial = false, ...rest } = props;
  const [on, setOn] = useState(initial);
  return <Toggle {...rest} checked={on} onChange={setOn} />;
}

const meta: Meta<typeof Toggle> = {
  title: 'Формы/Toggle',
  component: Toggle,
  args: { checked: true, 'aria-label': 'Еженедельный отчёт' },
  argTypes: { disabled: { control: 'boolean' }, checked: { control: 'boolean' } },
};
export default meta;

type Story = StoryObj<typeof Toggle>;

/** Голый тумблер: подпись — снаружи, имя — через aria-label. */
export const Bare: Story = {};
export const BareStates: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <Live aria-label="Выключен" />
      <Live aria-label="Включён" initial />
      <Toggle aria-label="Выключен, недоступен" checked={false} disabled />
      <Toggle aria-label="Включён, недоступен" checked disabled />
    </div>
  ),
};

/** Строка из витрины Brand System: только название. */
export const Row: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 300 }}>
      <Live label="Разрешить отмену записи" initial />
      <Live label="Еженедельный отчёт" />
    </div>
  ),
};

/** Строка-настройка кабинета: иконка, название, пояснение. */
export const RowWithDescription: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
      <Live
        icon="close"
        label="Разрешить игрокам отменять запись"
        description="При отмене сессия абонемента возвращается, место уходит листу ожидания."
        initial
      />
      <Live icon="ticket" label="Включить абонементы в группе" description="Появятся планы, покупка и списание сессий при записи." />
      <Live label="Сразу в продаже" description="Игроки увидят план в Mini App. Иначе — черновик." />
      <Toggle label="Отметить «Популярный»" description="Выделяется бейджем при покупке." checked={false} disabled />
    </div>
  ),
};

/** Заливку строки даёт поверхность (--vt-ctl): серая на холсте, белая на плитке.
 *  Герой не показан: вид тумблера на синем в макете не задан (⚑ см. toggle.md). */
export const OnSurfaces: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, maxWidth: 720 }}>
      {(['paper', 'tone', 'raised', 'cool'] as const).map(v => (
        <Card key={v} variant={v} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Live icon="bell" label={`Поверхность ${v}`} description="Напоминание за 2 часа" initial />
          <Live label="Еженедельный отчёт" />
          <div style={{ display: 'flex', gap: 12 }}>
            <Live aria-label="Голый, выкл" />
            <Live aria-label="Голый, вкл" initial />
          </div>
        </Card>
      ))}
    </div>
  ),
};

/** Строка с действием: кнопка «Настроить» перед дорожкой (способы оплаты кабинета).
 *  Недоступная строка гасит текст и дорожку — «Настроить» остаётся активной. */
export const RowWithAction: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
      <Live
        label="Перевод на карту"
        description="По реквизитам; вы подтверждаете, когда деньги придут"
        action={<Button size="sm" variant="ghost">Настроить</Button>}
        initial
      />
      <Toggle
        label="ЕРИП"
        description="Сначала настройте реквизиты ЕРИП"
        action={<Button size="sm" variant="ghost">Настроить</Button>}
        checked={false}
        disabled
      />
    </div>
  ),
};
