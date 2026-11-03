import type { Meta, StoryObj } from '@storybook/react';
import { WebShell } from './WebShell';
import { SideNav, type SideNavSection } from './SideNav';
import { TopBar } from './TopBar';
import { Logo } from '../Logo/Logo';
import { Card } from '../Card/Card';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';
import { Avatar } from '../Avatar/Avatar';
import { Chip } from '../Chip/Chip';
import { Caption, Numeral } from '../Typography/Typography';

const meta: Meta<typeof WebShell> = {
  title: 'Оболочка/WebShell',
  component: WebShell,
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof WebShell>;

const sections = (active: string): SideNavSection[] => [
  {
    title: 'Организация',
    items: [
      { key: 'dashboard', label: 'Обзор', icon: 'home', href: '#dashboard' },
      { key: 'events', label: 'События', icon: 'calendar', href: '#events', badge: <Chip size="sm">12</Chip> },
      { key: 'members', label: 'Игроки', icon: 'users', href: '#members' },
      { key: 'plans', label: 'Абонементы', icon: 'ticket', href: '#plans' },
      { key: 'ledger', label: 'Касса', icon: 'wallet', href: '#ledger' },
      { key: 'contributions', label: 'Сборы', icon: 'gift', href: '#contributions' },
      { key: 'reports', label: 'Отчёты', icon: 'chart', href: '#reports' },
    ],
  },
  {
    title: 'Платформа',
    items: [
      { key: 'billing', label: 'Credits & биллинг', icon: 'card', href: '#billing' },
      { key: 'settings', label: 'Настройки', icon: 'settings', href: '#settings' },
    ],
  },
].map(s => ({ ...s, items: s.items.map(i => ({ ...i, active: i.key === active })) })) as SideNavSection[];

const Sidebar = ({ active = 'dashboard' }: { active?: string }) => (
  <>
    <div style={{ padding: '2px 10px 16px' }}>
      <Logo href="#" />
    </div>
    <SideNav sections={sections(active)} aria-label="Разделы кабинета" />
    <div style={{ marginTop: 'auto', paddingTop: 16 }}>
      <Card variant="hero" radius="tile" style={{ padding: '12px 14px' }}>
        <Caption tone="onHero">Credits</Caption>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
          <Numeral size="lg">32</Numeral>
          <Caption tone="onHero">осталось</Caption>
        </div>
        <Button variant="accent" size="sm" fullWidth style={{ marginTop: 8 }}>
          Пополнить
        </Button>
      </Card>
    </div>
  </>
);

const Actions = () => (
  <>
    <Button variant="ghost" size="sm" icon="arrowD">
      Экспорт
    </Button>
    <Button size="sm" icon="plus">
      Новая тренировка
    </Button>
    <Avatar size="sm" tone="ink">
      ИП
    </Avatar>
  </>
);

const Placeholder = () => (
  <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
    {Array.from({ length: 8 }, (_, i) => (
      <Card key={i} style={{ padding: 20, minHeight: 120 }}>
        Блок экрана {i + 1}
      </Card>
    ))}
  </div>
);

/** Кабинет целиком: боковая панель, липкая шапка, длинный контент. */
export const Cabinet: Story = {
  render: () => (
    <WebShell sidebar={<Sidebar />} compactBrand={<Logo />}>
      <TopBar title="Обзор · май 2026" sub="14 активных игроков · 12 событий за месяц" actions={<Actions />} />
      <Placeholder />
    </WebShell>
  ),
};

/** Активен другой раздел; шапка без подзаголовка. */
export const ActiveEvents: Story = {
  render: () => (
    <WebShell sidebar={<Sidebar active="events" />} compactBrand={<Logo />}>
      <TopBar title="События" actions={<Button size="sm" icon="plus">Новое событие</Button>} />
      <Placeholder />
    </WebShell>
  ),
};

/** Узкий экран: панель — шторка, открывается кнопкой «Меню». */
export const Compact: Story = {
  parameters: { viewport: { defaultViewport: 'mobile2' } },
  render: () => (
    <WebShell sidebar={<Sidebar />} compactBrand={<Logo />}>
      <TopBar title="Обзор · май 2026" sub="14 активных игроков · 12 событий за месяц" actions={<Actions />} />
      <Placeholder />
    </WebShell>
  ),
};

/** SideNav отдельно — на тоновой поверхности. */
export const SideNavOnly: Story = {
  render: () => (
    <Card style={{ padding: '24px 14px', width: 240 }}>
      <SideNav sections={sections('ledger')} />
    </Card>
  ),
};

/** TopBar отдельно: заголовок, подзаголовок с многоточием, действия. */
export const TopBarOnly: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <TopBar title="Касса" sub="Баланс обновлён в 14:22 сегодня — длинный подзаголовок обрезается многоточием в одну строку" actions={<Actions />} />
      <TopBar title="Настройки" />
      {/* back — вложенная страница (карточка события): кнопка к списку слева от заголовка. ⚑ нет в макете. */}
      <TopBar
        back={<IconButton icon="chevronL" label="К списку событий" variant="ghost" size="sm" href="#" />}
        title="Основа · ср 28 мая"
        sub="20:00 · Школа №24 · 15,00 Br"
      />
    </div>
  ),
};
