'use client';

import { useRouter } from 'next/navigation';
import { useConfirm } from '@volley/design-system';
import { isApiError } from '../../_lib/api/client';
import { brKop, dayLabel } from '../../_lib/api/format';
import type { UnpaidGame } from '../../_lib/api/player';
import { eventRoute } from '../routes';

/** Описание долга: «Основа · 14 октября — 15,00 Br» или «3 игры на 45,00 Br». */
export function unpaidText(games: UnpaidGame[]) {
  if (games.length === 1) return `«${games[0].title}» · ${dayLabel(games[0].startsAt)} — ${brKop(games[0].dueKop)}`;
  return `${games.length} игры на ${brKop(games.reduce((s, g) => s + g.dueKop, 0))}`;
}

/** 409 unpaid_games (запись, лист ожидания, «Хочу войти»): объясняем и ведём к оплате самой ранней игры.
 *  Возвращает true, если ошибка — про долг и уже обработана. */
export function useUnpaidGuard() {
  const router = useRouter();
  const confirm = useConfirm();
  return async (err: unknown) => {
    if (!isApiError(err, 409) || err.code !== 'unpaid_games') return false;
    const games = ((err.details as { games?: UnpaidGame[] } | undefined)?.games ?? []) as UnpaidGame[];
    const ok = await confirm({
      title: games.length > 1 ? 'Сначала оплатите прошлые игры' : 'Сначала оплатите прошлую игру',
      description: `${games.length ? `${unpaidText(games)}. ` : ''}Запись в группе откроется, как только вы отметите оплату.`,
      confirmLabel: 'К оплате',
      cancelLabel: 'Позже',
    });
    if (ok && games[0]) router.push(eventRoute(games[0].eventId));
    return true;
  };
}
