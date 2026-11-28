'use client';

import { useEffect, useState } from 'react';

/* Что выбрано в «Расписании»: вкладка, неделя, день. Хранится в памяти, пока открыт Mini App, — чтобы
   «Назад» из игры возвращал на ту же неделю и тот же день (25.11.2026). Открыли расписание с главной —
   начинаем заново (resetScheduleView). После перезапуска Mini App — тоже заново. */

export type ScheduleMode = 'all' | 'mine';
export type ScheduleWhen = 'upcoming' | 'past';
export interface ScheduleView {
  mode: ScheduleMode;
  when: ScheduleWhen;
  week: number;
  day: number | null;
}

const INITIAL: ScheduleView = { mode: 'all', when: 'upcoming', week: 0, day: null };
let saved: ScheduleView = INITIAL;

/** Сбросить выбор — при входе в расписание с главной. */
export const resetScheduleView = () => {
  saved = INITIAL;
};

/** Поле выбора расписания: как useState, но значение переживает уход на экран игры и возврат. */
export function useScheduleView<K extends keyof ScheduleView>(key: K) {
  const [value, setValue] = useState<ScheduleView[K]>(() => saved[key]);
  useEffect(() => {
    saved = { ...saved, [key]: value };
  }, [key, value]);
  return [value, setValue] as const;
}
