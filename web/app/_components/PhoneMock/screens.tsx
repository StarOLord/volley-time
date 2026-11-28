import type { HTMLAttributes } from 'react';
import {
  Avatar, Button, Caption, Card, Chip, DateBadge, Heading, Icon, IconButton, List, ListRow, Logo, Meter, MiniHeader, MiniScreen,
  Numeral, SideNav, Stat, TabBar, type AvatarTone, type ChipTone, type SideNavSection, type TabBarItem,
} from '@volley/design-system';
import { OrgAvatar } from '../OrgAvatar/OrgAvatar';
import styles from './screens.module.css';

/* Экраны-иллюстрации для героев лендингов. Данные — демо.
   Лендинг организаторов: настоящая главная Mini App (PlayerHomeScreen) и обзор кабинета (CabinetHomeScreen).
   Лендинг игроков: упрощённые каталог групп и страница группы (CatalogScreen, ClubScreen). */

const SCHEDULE: { day: string; dow: string; title: string; meta: string; seats: string; tone: ChipTone }[] = [
  { day: '30', dow: 'пт', title: 'Открытая игра', meta: '19:30 · 15 Br', seats: '9/14', tone: 'grass' },
  { day: '1', dow: 'вс', title: 'Микст', meta: '10:00 · 15 Br', seats: '14/14', tone: 'rose' },
  { day: '7', dow: 'сб', title: 'Большой зал', meta: '11:00 · ≈ 30 Br', seats: '8/16', tone: 'flame' },
];

/* ---------- Главная игрока в Mini App (передний телефон лендинга) ----------
   Копия настоящего экрана web/app/mini/page.tsx на тестовых данных: те же компоненты DS
   (MiniScreen, MiniHeader, TabBar, ListRow, DateBadge, Meter), раскладка — Home.module.css.
   Показывается в PhoneMock bare: шапка и таб-бар — свои, настоящие. */

/** Демо-группа (логотип — тот же, что у группы из сидов). */
const DEMO_ORG = { id: 'vt-minsk', name: 'VolleyTime Минск', logo: '/demo/org-vt-minsk.svg' };

const HOME_SCHEDULE: { dow: string; day: number; title: string; meta: string; meter: number; seats: string; mine?: boolean }[] = [
  { dow: 'вс', day: 18, title: 'Микст', meta: '10:00 · Школа №24, малый зал', meter: 100, seats: '14/14', mine: true },
  { dow: 'ср', day: 21, title: 'Утренняя', meta: '08:00 · Школа №24, малый зал', meter: 50, seats: '6/12' },
  { dow: 'ср', day: 21, title: 'Основа', meta: '20:00 · Школа №24, малый зал', meter: 86, seats: '12/14', mine: true },
];

const PLAYER_TABS: TabBarItem[] = [
  { key: 'home', label: 'Главная', icon: 'home', href: '#', active: true },
  { key: 'subs', label: 'Абонементы', icon: 'ticket', href: '#' },
  { key: 'me', label: 'Профиль', avatar: { initials: 'АР', tone: 'flame' }, href: '#' },
];

/** Главная игрока: переключатель группы, ближайшая игра, абонемент и записи, расписание, таб-бар. */
export function PlayerHomeScreen() {
  return (
    <MiniScreen
      header={
        <MiniHeader
          lead={
            <Card variant="paper" radius="btn" className={styles.switch}>
              <OrgAvatar org={DEMO_ORG} size="md" label={false} />
              <span className={styles.switchText}>
                <span className={styles.switchName}>
                  {DEMO_ORG.name}
                  <Icon name="chevronD" size={14} className={styles.switchChevron} />
                </span>
                <span className={styles.switchSub}>4 игры впереди</span>
              </span>
            </Card>
          }
          actions={<IconButton icon="bell" label="Уведомления" badge />}
        />
      }
      tabBar={<TabBar compact items={PLAYER_TABS} />}
    >
      <p className={styles.hello}>Привет, Артём</p>
      <Heading as="div" size="2xl" font="body" className={styles.h2}>Ваша ближайшая игра</Heading>

      <div className={styles.homeBento}>
        <Card variant="hero" className={styles.homeHero}>
          <Caption tone="onHero">Пт · 17 октября</Caption>
          <Numeral as="div" size="6xl" className={styles.homeHeroTime}>19:30</Numeral>
          <span className={styles.homeHeroTitle}>Открытая игра</span>
          <span className={styles.homeHeroVenue}>СК «Заслонова»</span>
          <span className={styles.homeHeroSeats}>
            <Meter value={64} onHero label="Занято мест" />
            <span className={styles.homeHeroCount}>
              <span>занято</span>
              <span className={styles.homeHeroValue}><Numeral size="md">9/14</Numeral></span>
            </span>
          </span>
        </Card>
        <Card variant="warm" className={styles.homeTile}>
          <Icon name="ticket" size={18} className={styles.homeTileIconWarm} />
          <span>
            <Numeral as="div" size="3xl">5/8</Numeral>
            <span className={styles.homeTileLabel}>сессий осталось</span>
          </span>
        </Card>
        <Card variant="paper" className={styles.homeTile}>
          <Icon name="calendar" size={18} className={styles.homeTileIcon} />
          <span>
            <Numeral as="div" size="3xl">4</Numeral>
            <span className={styles.homeTileLabel}>мои записи</span>
          </span>
        </Card>
      </div>

      <div className={styles.homeSection}>
        <Caption tone="mute" className={styles.homeSectionHead}>Расписание</Caption>
        <List>
          {HOME_SCHEDULE.map(e => (
            <ListRow
              key={e.title}
              lead={<DateBadge dow={e.dow} day={e.day} label={`${e.dow} ${e.day} октября`} />}
              title={e.title}
              sub={
                <span className={styles.rowSub}>
                  <span>{e.meta}</span>
                  <span className={styles.rowSeats}>
                    <Meter value={e.meter} tone="capacity" label="Занято мест" className={styles.rowMeter} />
                    <span className={styles.rowCount}>{e.seats}</span>
                  </span>
                </span>
              }
              meta={e.mine ? <Chip tone="mine">Иду</Chip> : null}
            />
          ))}
        </List>
      </div>
    </MiniScreen>
  );
}


const NEARBY: { init: string; name: string; meta: string; tone: AvatarTone; join: string; chip: ChipTone }[] = [
  { init: 'VМ', name: 'VolleyTime Минск', meta: 'ср · пт · сб · вс · 15 Br', tone: 'flame', join: 'по заявке', chip: 'amber' },
  { init: 'МВ', name: 'МинскВолей', meta: 'вс · 12 Br · начальный', tone: 'grass', join: 'свободно', chip: 'grass' },
  { init: 'СЕ', name: 'Сетка', meta: 'пн · чт · 18 Br · женская', tone: 'orange', join: 'по заявке', chip: 'amber' },
];

/** Каталог групп игрока: город, поиск, группы рядом. */
export function CatalogScreen() {
  return (
    <>
      <div>
        <div className={styles.hint}>Минск · 4 группы</div>
        <Heading as="div" size="3xl">Группы рядом</Heading>
      </div>
      <Card radius="btn" className={styles.search}>Название, район, день</Card>
      <div className={styles.chipsRow}>
        <Chip tone="solid" size="md" pill>Минск</Chip>
        <Chip size="md" pill>Начальный</Chip>
        <Chip size="md" pill>Свободно</Chip>
      </div>
      <div className={styles.roster}>
        {NEARBY.map(c => (
          <Card key={c.init} radius="tile" className={styles.club}>
            <Avatar tone={c.tone}>{c.init}</Avatar>
            <span className={styles.clubText}>
              <span className={styles.eventTitle}>{c.name}</span>
              <span className={styles.eventMeta}>{c.meta}</span>
            </span>
            <Chip tone={c.chip}>{c.join}</Chip>
          </Card>
        ))}
      </div>
    </>
  );
}

/* ---------- Обзор кабинета организатора (экран ноутбука) ----------
   Копия web/app/cabinet/page.tsx на тестовых данных: боковая панель (логотип, переключатель
   организации, SideNav), шапка, KPI, ближайшие события, касса за 4 недели.
   Раскладка повторяет WebShell / CabinetShell / Dashboard.module.css; сам WebShell не берём —
   он перестраивается по ширине окна браузера, а не макета. */

/** Пункт меню без ссылки: экран — иллюстрация. */
const NavText = ({ href: _href, ...rest }: { href?: string } & HTMLAttributes<HTMLSpanElement>) => <span {...rest} />;

const CAB_NAV: SideNavSection[] = [
  {
    title: 'Организация',
    items: [
      { key: 'dashboard', label: 'Обзор', icon: 'home', href: '#', active: true },
      { key: 'events', label: 'События', icon: 'calendar', href: '#' },
      { key: 'members', label: 'Игроки', icon: 'users', href: '#' },
      { key: 'plans', label: 'Абонементы', icon: 'ticket', href: '#' },
      { key: 'ledger', label: 'Касса', icon: 'wallet', href: '#' },
      { key: 'reports', label: 'Отчёты', icon: 'chart', href: '#' },
    ],
  },
  {
    title: 'Платформа',
    items: [
      { key: 'notifications', label: 'Уведомления', icon: 'bell', href: '#', badge: <Chip size="sm" tone="solid">2</Chip> },
      { key: 'settings', label: 'Настройки', icon: 'settings', href: '#' },
    ],
  },
];

const CAB_EVENTS: { dow: string; day: number; title: string; meta: string; meter: number; seats: string }[] = [
  { dow: 'пт', day: 17, title: 'Открытая игра', meta: '19:30 · СК «Заслонова»', meter: 64, seats: '9/14' },
  { dow: 'вс', day: 19, title: 'Микст', meta: '10:00 · Школа №24, малый зал', meter: 100, seats: '14/14' },
  { dow: 'ср', day: 22, title: 'Основа', meta: '20:00 · Школа №24, малый зал', meter: 86, seats: '12/14' },
];

/** Поступления по неделям, % от максимума; последняя (текущая) — выделена. */
const CAB_WEEKS = [58, 72, 64, 100];

/** Обзор кабинета организатора (WebDashboard). */
export function CabinetHomeScreen() {
  return (
    <div className={styles.cab}>
      <aside className={styles.cabSide}>
        <div className={styles.cabBrand}><Logo /></div>
        <Card variant="tone" radius="btn" className={styles.cabOrg}>
          <OrgAvatar org={DEMO_ORG} label={false} />
          <span className={styles.cabOrgText}>
            <span className={styles.cabOrgName}>{DEMO_ORG.name}</span>
            <span className={styles.cabOrgSub}>Owner · 48 игр.</span>
          </span>
          <Icon name="chevronD" size={14} className={styles.cabOrgChevron} />
        </Card>
        <SideNav sections={CAB_NAV} linkAs={NavText} />
      </aside>

      <div className={styles.cabMain}>
        <div className={styles.cabTop}>
          <div>
            <Heading as="div" size="xl" font="body">Обзор · октябрь 2026</Heading>
            <div className={styles.cabSub}>48 игроков в группе</div>
          </div>
          <Button variant="primary" size="sm" icon="plus" decorative>Новое событие</Button>
        </div>

        <div className={styles.cabContent}>
          <div className={styles.cabKpi}>
            <Stat variant="hero" size="xl" orb label="Касса" value="+1 240 Br" delta="+180 Br за неделю" className={styles.cabKpiHero} />
            <Stat variant="warm" size="lg" label="Ближайших событий" value="4" delta="открыта запись — 3" />
            <Stat variant="cool" size="lg" label="Записано мест" value="35" delta="83% заполнение" />
            <Stat variant="paper" size="lg" label="Активные абонементы" value="16" delta="2 истекают на неделе" className={styles.cabKpiWide} />
          </div>

          <div className={styles.cabGrid}>
            <Card variant="paper" className={styles.cabPanel}>
              <div className={styles.cabHead}>
                <span className={styles.cabH}>Ближайшие события</span>
                <Button variant="ghost" size="sm" icon="chevronR" iconPosition="right" decorative>Все события</Button>
              </div>
              <ul className={styles.cabEvents}>
                {CAB_EVENTS.map(e => (
                  <li key={e.title} className={styles.cabEvent}>
                    <DateBadge dow={e.dow} day={e.day} label={`${e.dow} ${e.day} октября`} />
                    <div className={styles.cabEventBody}>
                      <div className={styles.cabEventTop}>
                        <span className={styles.cabEventName}>{e.title}</span>
                        <span className={styles.cabEventFill}>{e.seats}</span>
                      </div>
                      <div className={styles.cabEventMeta}>{e.meta}</div>
                      <Meter value={e.meter} tone="capacity" label="Заполненность" className={styles.cabMeter} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <Card variant="paper" className={styles.cabPanel}>
              <div className={styles.cabHead}>
                <span className={styles.cabH}>Касса за 4 недели</span>
                <span className={styles.cabSum}>+420 Br</span>
              </div>
              <div className={styles.cabChart}>
                {CAB_WEEKS.map((h, i) => (
                  <span key={i} className={styles.cabCol}>
                    <span className={styles.cabTrack}>
                      <span className={i === CAB_WEEKS.length - 1 ? styles.cabBarOn : styles.cabBar} style={{ height: `${h}%` }} />
                    </span>
                    <span className={styles.cabWeek}>Н{i + 1}</span>
                  </span>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Страница группы: шапка, кнопка «Вступить», ближайшие игры. */
export function ClubScreen() {
  return (
    <>
      <Card variant="hero" className={styles.next}>
        <Caption tone="onHero" className={styles.over}>Минск · средний уровень</Caption>
        <Heading as="div" size="3xl" className={styles.nextTime}>VolleyTime Минск</Heading>
        <div className={styles.nextMeta}>14 игроков · 4 игры в неделю</div>
        <Button variant="accent" fullWidth decorative className={styles.nextCta}>Вступить в группу</Button>
      </Card>
      <div className={styles.sectionHead}>
        <Heading as="div" size="xl">Ближайшие игры</Heading>
        <span className={styles.more}>Все</span>
      </div>
      <div>
        {SCHEDULE.map(e => (
          <div key={e.day} className={styles.event}>
            <div className={styles.date}>
              <Numeral as="div" size="2xl">{e.day}</Numeral>
              <Caption>{e.dow}</Caption>
            </div>
            <div>
              <div className={styles.eventTitle}>{e.title}</div>
              <div className={styles.eventMeta}>{e.meta}</div>
            </div>
            <Chip tone={e.tone} className={styles.end}>{e.seats}</Chip>
          </div>
        ))}
      </div>
    </>
  );
}
