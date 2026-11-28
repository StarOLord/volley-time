/* ============================================================
   Игроки группы — типы и подписи экрана «Игроки».
   Кабинет и Mini App организатора берут участников из API (members.api.ts, адаптер из DTO в Member).
   ============================================================ */
import type { ChipTone } from '@volley/design-system';
import type { Person } from '../cabinet.data';

/** Роль в группе. В API пока owner / organizer / player / guest; coach — только подпись (26.11.2026:
 *  роли показываем названием, без прав и функций; тренеров в API участников ещё нет). */
export type MemberRole = 'owner' | 'organizer' | 'coach' | 'player' | 'guest';
/** active — в группе; request — заявка на вступление; blocked — заблокирован (в «Все» не входит). */
export type MemberStatus = 'active' | 'request' | 'blocked';

export interface Member extends Person {
  id: string;
  role: MemberRole;
  status: MemberStatus;
  /** Ник в Telegram без «@». */
  tg: string;
  position: string;
  /** Тренировок всего. */
  trainings: number;
  /** Когда был последний раз («вчера», «6 ч»). Для заявки — когда подана. */
  lastSeen: string;
  /** Абонемент «осталось / всего» или null — нет абонемента. */
  sub: string | null;
  /** Долг, Br. */
  debt: number;
  /** Оплачено вперёд, коп.: оплатил запись и отменил её сам (26.11.2026) — спишется при следующей оплате. */
  creditKop?: number;
  /** Фото из Telegram; нет — монограмма. */
  photo?: string;
  /** «в группе с 14 окт» — пока нет статистики посещений (этап 2), вместо тренировок. */
  joined?: string;
  /** Когда вступил (ISO) — для сортировки по активности. */
  joinedAt?: string;
}

/** Метки ролей для людей — enum остаётся внутренним. organizer в интерфейсе — «Администратор», guest — «Игрок» (26.11.2026). */
export const ROLE_LABEL: Record<MemberRole, string> = {
  owner: 'Владелец',
  organizer: 'Администратор',
  coach: 'Тренер',
  player: 'Игрок',
  guest: 'Игрок',
};

/** Цвет бейджа роли (26.11.2026): у каждой роли свой — владелец тёмный, администратор синий,
 *  тренер зелёный, игрок нейтральный. Жёлтый и красный заняты заявкой и блокировкой. Гость (`guest` в API)
 *  в интерфейсе — «Игрок»: роль «Гость» убрана (решение 26.11.2026). */
export const ROLE_TONE: Record<MemberRole, ChipTone> = {
  owner: 'solid',
  organizer: 'flame',
  coach: 'grass',
  player: 'neutral',
  guest: 'neutral',
};

/** Порядок ролей при сортировке колонки «Роль»: сверху — кто управляет группой. */
export const ROLE_ORDER: Record<MemberRole, number> = { owner: 0, organizer: 1, coach: 2, player: 3, guest: 3 };

/** Вкладка запроса к API (`GET /orgs/:id/members?tab=`). Кабинет берёт `any` — весь видимый состав — и делит сам. */
export type MemberApiTab = 'all' | 'active' | 'request' | 'guest' | 'blocked' | 'any';

/** Вкладки таблицы кабинета (26.11.2026): заявки — карточкой над таблицей, гостей в интерфейсе нет. */
export type MemberTab = 'all' | 'active' | 'blocked';

export const MEMBER_TABS: { value: MemberTab; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активные' },
  { value: 'blocked', label: 'Заблокированы' },
];

export const isMemberTab = (v: unknown): v is MemberTab => MEMBER_TABS.some(t => t.value === v);

/** Попадает ли участник во вкладку таблицы. «Все» — участники и заблокированные (они внизу); заявок в таблице нет. */
export const inMemberTab = (m: Pick<Member, 'status'>, t: MemberTab) =>
  t === 'all' ? m.status !== 'request' : t === 'active' ? m.status === 'active' : m.status === 'blocked';

export const memberCounts = (items: Pick<Member, 'status'>[]): Record<MemberTab, number> => ({
  all: items.filter(m => inMemberTab(m, 'all')).length,
  active: items.filter(m => inMemberTab(m, 'active')).length,
  blocked: items.filter(m => inMemberTab(m, 'blocked')).length,
});
