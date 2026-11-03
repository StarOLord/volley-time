/* ============================================================
   Игроки группы — типы и подписи экрана «Игроки».
   Кабинет и Mini App организатора берут участников из API (members.api.ts, адаптер из DTO в Member).
   ============================================================ */
import type { Person } from '../cabinet.data';

export type MemberRole = 'owner' | 'organizer' | 'player' | 'guest';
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
  /** Фото из Telegram; нет — монограмма. */
  photo?: string;
  /** «в группе с 14 окт» — пока нет статистики посещений (этап 2), вместо тренировок. */
  joined?: string;
}

/** Метки ролей для людей — enum остаётся внутренним. ⚑ В макете в чипе выведены сырые owner / organizer / player / guest. */
export const ROLE_LABEL: Record<MemberRole, string> = {
  owner: 'Владелец',
  organizer: 'Организатор',
  player: 'Игрок',
  guest: 'Гость',
};

export type MemberTab = 'all' | 'active' | 'request' | 'guest' | 'blocked';

export const MEMBER_TABS: { value: MemberTab; label: string; amber?: boolean }[] = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активные' },
  { value: 'request', label: 'Заявки', amber: true },
  { value: 'guest', label: 'Гости' },
  { value: 'blocked', label: 'Заблокированы' },
];

export const isMemberTab = (v: unknown): v is MemberTab => MEMBER_TABS.some(t => t.value === v);
