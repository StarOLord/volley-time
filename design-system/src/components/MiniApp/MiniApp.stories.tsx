import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Phone } from './Phone';
import { MiniScreen } from './MiniScreen';
import { MiniHeader } from './MiniHeader';
import { TabBar, type TabBarItem } from './TabBar';
import { Button } from '../Button/Button';
import { Card } from '../Card/Card';
import { IconButton } from '../IconButton/IconButton';
import { List, ListRow } from '../List/List';
import { Chip } from '../Chip/Chip';
import { DateBadge } from '../DateBadge/DateBadge';
import { OverlayProvider, useActionSheet } from '../Overlay/Overlay';
import { useToast } from '../Toast/Toast';
import { Numeral, Caption } from '../Typography/Typography';

const meta: Meta<typeof Phone> = {
  title: 'Mini App/Оболочка',
  component: Phone,
  parameters: { layout: 'centered' },
};
export default meta;

type Story = StoryObj<typeof Phone>;

/** Вкладки игрока: «Профиль» — аватар пользователя (нет фото — монограмма). */
const tabs = (active: string): TabBarItem[] => [
  { key: 'home', label: 'Главная', icon: 'home', href: '#home', active: active === 'home' },
  { key: 'subs', label: 'Абонементы', icon: 'ticket', href: '#subs', active: active === 'subs', badge: true },
  { key: 'me', label: 'Профиль', avatar: { initials: 'ИП', tone: 'amber' }, href: '#me', active: active === 'me' },
];

/** Вкладки организатора: 4 пункта, последний — кнопка меню (шторка). */
const orgTabs = (active: string): TabBarItem[] => [
  { key: 'home', label: 'События', icon: 'calendar', href: '#home', active: active === 'home' },
  { key: 'members', label: 'Игроки', icon: 'users', href: '#members', active: active === 'members' },
  { key: 'cash', label: 'Касса', icon: 'wallet', href: '#cash', active: active === 'cash' },
  { key: 'menu', label: 'Меню', icon: 'menu', onSelect: () => {} },
];

/** Переключение вкладок без роутера: капсула переезжает пружиной. */
function SwitchableTabs({ org, compact }: { org?: boolean; compact?: boolean }) {
  const [active, setActive] = useState('home');
  // Разделы без роутера: неактивный — кнопка, переключающая вкладку; активный — ссылка с aria-current
  const items = (org ? orgTabs(active) : tabs(active)).map(i =>
    i.href === undefined || i.active ? i : { ...i, href: undefined, onSelect: () => setActive(i.key) },
  );
  return <TabBar compact={compact} items={items} />;
}

const events = (
  <List>
    <ListRow lead={<DateBadge dow="ПТ" day={30} label="ПТ 30 мая" />} title="Открытая игра" sub="19:30 · СК «Заслонова»" meta={<Chip tone="grass">9/14</Chip>} onClick={() => {}} />
    <ListRow lead={<DateBadge dow="ВС" day={1} label="ВС 1 июня" />} title="Микст" sub="10:00 · Школа №24" meta={<Chip tone="queue">мест нет</Chip>} onClick={() => {}} />
    <ListRow lead={<DateBadge dow="СР" day={4} label="СР 4 июня" />} title="Основа" sub="20:00 · Школа №24" meta={<Chip tone="grass">3/14</Chip>} onClick={() => {}} />
  </List>
);

/** Экран раздела: шапка без «назад», тело на сером холсте, таб-бар парит снизу. */
export const TabScreen: Story = {
  render: () => (
    <Phone>
      <MiniScreen
        header={<MiniHeader title="Расписание" sub="VolleyTime Минск" actions={<IconButton icon="bell" label="Уведомления" badge />} />}
        tabBar={<TabBar compact items={tabs('home')} />}
      >
        <Card variant="hero" style={{ padding: 16, marginBottom: 16 }}>
          <Caption tone="onHero">СР · 28 мая</Caption>
          <Numeral as="div" size="6xl">20:00</Numeral>
          <div>Основа · Школа №24</div>
        </Card>
        {events}
        <div style={{ height: 16 }} />
        {events}
      </MiniScreen>
    </Phone>
  ),
};

/** Вложенный экран: «назад», подзаголовок, нижняя панель с главным действием. */
export const DetailScreen: Story = {
  render: () => (
    <Phone>
      <MiniScreen
        header={<MiniHeader title="Открытая игра" sub="Пт 30 мая · 19:30" onBack={() => {}} actions={<IconButton icon="more" label="Действия" />} />}
        footer={<Button size="lg" fullWidth>Записаться · 15,00 Br</Button>}
      >
        <Card variant="paper" style={{ padding: 16 }}>Карточка события</Card>
      </MiniScreen>
    </Phone>
  ),
};

/** floatingFooter — парящая кнопка действия (экран события): над телом, синяя тень; контент под ней растворяется. */
export const FloatingAction: Story = {
  render: () => (
    <Phone>
      <MiniScreen
        header={<MiniHeader title="Основа" sub="Ср, 25 ноября · 20:00–22:00" onBack={() => {}} />}
        floatingFooter={<Button size="lg" fullWidth>Записаться · 15,00 Br</Button>}
      >
        {Array.from({ length: 8 }, (_, i) => (
          <Card key={i} variant="paper" style={{ padding: 16, marginBottom: 8 }}>
            Блок {i + 1}
          </Card>
        ))}
      </MiniScreen>
    </Phone>
  ),
};

function OverlayDemo() {
  const toast = useToast();
  const openSheet = useActionSheet();
  return (
    <MiniScreen header={<MiniHeader title="Оверлеи в рамке" />} tabBar={<TabBar compact items={tabs('me')} />}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Button onClick={() => toast('Записаны · −1 сесс.')}>Показать тост</Button>
        <Button
          variant="ghost"
          onClick={() =>
            openSheet({
              title: 'Мои группы',
              items: [
                { label: 'VolleyTime Минск', sub: '14 игроков', checked: true },
                { label: 'МинскВолей · Воскресные', sub: '9 игроков' },
                'divider',
                { icon: 'plus', label: 'Вступить по ссылке' },
              ],
            })
          }
        >
          Открыть шторку
        </Button>
      </div>
    </MiniScreen>
  );
}

/** OverlayProvider внутри Phone: шторка и тост закрывают только экран телефона; тост — над таб-баром. */
export const Overlays: Story = {
  render: () => (
    <Phone>
      <OverlayProvider>
        <OverlayDemo />
      </OverlayProvider>
    </Phone>
  ),
};

/** Таб-бар игрока: узкий по центру (`compact`), «Профиль» — аватар. Нажмите на вкладку — капсула
 *  переезжает пружиной; под панелью — растворение контента, пока он уходит под неё. */
export const PlayerTabs: Story = {
  render: () => (
    <Phone>
      <MiniScreen header={<MiniHeader title="Главная" />} tabBar={<SwitchableTabs compact />}>
        {events}
        <div style={{ height: 16 }} />
        {events}
        <div style={{ height: 16 }} />
        {events}
      </MiniScreen>
    </Phone>
  ),
};

/** Таб-бар организатора: во всю ширину, 4 вкладки, последняя — кнопка меню (шторка). */
export const OrganizerTabs: Story = {
  render: () => (
    <Phone>
      <MiniScreen header={<MiniHeader title="События" />} tabBar={<SwitchableTabs org />}>
        {events}
        <div style={{ height: 16 }} />
        {events}
        <div style={{ height: 16 }} />
        {events}
      </MiniScreen>
    </Phone>
  ),
};

/** Вкладка «Профиль»: аватар (без фото — монограмма) не меняется в активном виде — выделяется подпись. */
export const ProfileTab: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 16 }}>
      {(['home', 'me'] as const).map(active => (
        <div key={active} style={{ position: 'relative', width: 360, height: 96, background: 'var(--vt-bone)', borderRadius: 'var(--r-card)' }}>
          <TabBar compact items={tabs(active)} />
        </div>
      ))}
    </div>
  ),
};
