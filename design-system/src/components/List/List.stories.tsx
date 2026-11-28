import type { Meta, StoryObj } from '@storybook/react';
import { List, ListRow } from './List';
import { Avatar } from '../Avatar/Avatar';
import { Chip } from '../Chip/Chip';
import { Button } from '../Button/Button';
import { Card } from '../Card/Card';
import { DateBadge } from '../DateBadge/DateBadge';
import { ToneIcon } from '../ToneIcon/ToneIcon';
import { Icon } from '../../icons';
import { Numeral } from '../Typography/Typography';

const meta: Meta<typeof ListRow> = {
  title: 'Данные/List',
  component: ListRow,
  parameters: { layout: 'padded' },
  decorators: [Story => <div style={{ maxWidth: 380, background: 'var(--vt-bone)', padding: 16, borderRadius: 'var(--r-card)' }}><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof ListRow>;

/** Строки-ссылки настроек: иконка, пояснение, шеврон; опасная строка. */
export const Settings: Story = {
  render: () => (
    <List>
      <ListRow lead={<Icon name="calendar" size={16} />} title="Мои записи" sub="предстоящие и прошедшие" chevron onClick={() => {}} />
      <ListRow lead={<Icon name="bell" size={16} />} title="Напоминания" sub="24 ч и 2 ч до тренировки" chevron onClick={() => {}} />
      <ListRow lead={<Icon name="logout" size={16} />} title="Выйти из аккаунта" tone="danger" onClick={() => {}} />
    </List>
  ),
};

/** Значение настройки справа, как в iOS / Telegram: название слева, текущее значение — серым у шеврона. */
export const SettingsValue: Story = {
  render: () => (
    <List>
      <ListRow lead={<Icon name="bell" size={16} />} title="Напоминания" value="За 2 часа" chevron onClick={() => {}} />
      <ListRow lead={<Icon name="globe" size={16} />} title="Язык" value="Русский" chevron onClick={() => {}} />
      <ListRow lead={<Icon name="bell" size={16} />} title="Напоминания" value="Выключены" chevron onClick={() => {}} />
    </List>
  ),
};

/** Состав события: аватар, чип рядом с именем, статус справа; плотность sm. */
export const Roster: Story = {
  render: () => (
    <List>
      <ListRow size="sm" lead={<Avatar size="sm" tone="flame">АР</Avatar>} title="Артём" meta={<Chip tone="amber">ждёт оплаты</Chip>} onClick={() => {}} />
      <ListRow size="sm" lead={<Avatar size="sm" tone="amber">МА</Avatar>} title="Маша" titleAside={<Chip tone="flame">+1</Chip>} sub="2 места · 30,00 Br" meta={<Icon name="check" size={14} strokeWidth={2.2} />} onClick={() => {}} />
      <ListRow size="sm" lead={<Avatar size="sm" tone="grass">ЛР</Avatar>} title="Лера" meta={<Chip>с абон.</Chip>} />
    </List>
  ),
};

/** Событие: плашка даты, заголовок, чип статуса. */
export const Events: Story = {
  render: () => (
    <List>
      <ListRow lead={<DateBadge dow="ПТ" day={30} label="ПТ 30 мая" />} title="Открытая игра" sub="19:30 · СК «Заслонова»" meta={<Chip tone="grass">9/14</Chip>} onClick={() => {}} />
      <ListRow lead={<DateBadge dow="ВС" day={1} label="ВС 1 июня" />} title="Микст" sub="10:00 · Школа №24" meta={<Chip tone="queue">мест нет</Chip>} onClick={() => {}} />
    </List>
  ),
};

/** Журнал кассы: тоновая иконка, сумма справа. Статичные строки. */
export const Ledger: Story = {
  render: () => (
    <List>
      <ListRow size="sm" lead={<ToneIcon icon="arrowD" tone="grass" size="xs" />} title="Артём, Никита · Основа 28 мая" sub="14:22 · тренировка" meta={<Numeral>+30 Br</Numeral>} />
      <ListRow size="sm" lead={<ToneIcon icon="arrowU" tone="rose" size="xs" />} title="Аренда Школа №24" sub="09:50 · аренда зала" meta={<Numeral>−42 Br</Numeral>} />
    </List>
  ),
};

/** Действие в строке: кнопка справа. */
export const WithAction: Story = {
  render: () => (
    <List>
      <ListRow lead={<Avatar tone="flame">MV</Avatar>} title="Marina V." sub="заявка по ссылке" meta={<Button size="sm">Принять</Button>} />
    </List>
  ),
};

/** Серая группа внутри белой панели: List variant="tone". */
export const ToneInsidePaper: Story = {
  render: () => (
    <Card variant="paper" style={{ padding: 16 }}>
      <List variant="tone">
        <ListRow title="Наличными организатору" sub="подтвердит после оплаты" />
        <ListRow title="Переводом на карту" sub="Belarusbank · *3214" />
      </List>
    </Card>
  ),
};
