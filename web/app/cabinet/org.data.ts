'use client';

/* ============================================================
   Демо-данные по организациям для разделов, которые ещё не на API
   (шаблоны расписания, профиль).
   События, касса, платежи, абонементы, игроки, уведомления, credits, биллинг и отчёты — уже из API (web/app/_lib/api).
   VolleyTime Минск — полная фикстура; СпайкКлуб — только что созданная
   организация: ни игроков, ни событий, ни движений по кассе.
   ============================================================ */
import {
  ORG_PROFILES,
  PEOPLE,
  type OrgProfile,
  type Person,
} from './cabinet.data';
import { PROFILE, SCHEDULE_SLOTS, type ScheduleSlot } from './settings/settings.data';
import { useMemo } from 'react';
import { useCabinetOrgs, useOrgId, type OrgId } from './org.store';

export interface OrgData {
  org: OrgProfile;
  /** Только что созданная организация: экраны показывают пустые состояния и первый шаг. */
  isNew: boolean;
  people: Person[];
  scheduleSlots: ScheduleSlot[];
  profile: typeof PROFILE;
}

const VT_MINSK: OrgData = {
  org: ORG_PROFILES['vt-minsk'],
  isNew: false,
  people: PEOPLE,
  scheduleSlots: SCHEDULE_SLOTS,
  profile: PROFILE,
};

const SPIKE: OrgData = {
  org: ORG_PROFILES.spike,
  isNew: true,
  people: [],
  scheduleSlots: [],
  profile: { name: 'СпайкКлуб', slug: 'spaykklub', description: '', city: 'Минск', timezone: 'Europe/Minsk' },
};

export const ORG_DATA: Record<OrgId, OrgData> = { 'vt-minsk': VT_MINSK, spike: SPIKE };

const ROLE_WORD: Record<string, string> = { owner: 'Owner', organizer: 'Organizer' };

/** Данные текущей организации с подпиской на переключатель. Имя, slug, логотип, роль и число игроков —
 *  из API (GET /me); остальное — из фикстуры, пока раздел не переведён на API. */
export function useOrgData(): OrgData {
  const fixture = ORG_DATA[useOrgId()];
  const { current } = useCabinetOrgs();
  return useMemo(() => {
    if (!current) return fixture;
    const org = {
      ...fixture.org,
      name: current.name,
      slug: current.slug,
      players: current.players,
      role: ROLE_WORD[current.role] ?? current.role,
      logo: current.logoUrl ?? undefined,
    };
    return { ...fixture, org, profile: { ...fixture.profile, name: current.name, slug: current.slug } };
  }, [fixture, current]);
}
