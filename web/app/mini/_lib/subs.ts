import { useGroupPlans, useMySubs, type MySub } from '../../_lib/api/player';
import { useGroup } from '../mini.store';

/** Раздел «Абонементы» у игрока виден, только если текущая группа продаёт хотя бы один план. Исключение —
 *  у игрока уже есть действующий или ждущий оплаты абонемент: остаток сессий должен быть виден и после
 *  снятия планов с продажи. Пока данные грузятся — раздела нет (не мелькает в группах без продажи). */
export function useSubsVisible() {
  const { group } = useGroup();
  const onSale = (useGroupPlans(group?.id).data ?? []).some(p => p.status === 'sale');
  const mine = (useMySubs(group?.id).data ?? []).some(s => s.state === 'active' || s.state === 'expiring' || s.state === 'pending' || s.state === 'queued');
  return !!group && (onSale || mine);
}

type Sub = MySub;

/** Тренировки абонемента потрачены, а срок ещё не вышел (или срока нет — бессрочный): бэкенд держит его
 *  `active` с остатком 0 — отмена записи вернёт тренировку, и он снова начнёт действовать. Для игрока он
 *  закончился (решение 26.11.2026). */
export const isUsedUp = (s: Sub) => (s.state === 'active' || s.state === 'expiring') && s.kind === 'sessions' && (s.sessionsLeft ?? 0) <= 0;

/** Действующий абонемент: активный, и тренировки ещё есть. */
export const currentSub = (subs: Sub[]) => subs.find(s => (s.state === 'active' || s.state === 'expiring') && !isUsedUp(s));

/** Закончившиеся: срок вышел, тренировки потрачены или аннулирован (возврат). Порядок — как в ответе API (новые первыми). */
export const pastSubs = (subs: Sub[]) => subs.filter(s => s.state === 'expired' || s.state === 'cancelled' || isUsedUp(s));

/** Когда закончился: срок — дата окончания; потрачены тренировки — последнее списание. */
export function endedAt(s: Sub): string | null {
  if (s.state === 'expired' && s.expiresAt) return s.expiresAt;
  const last = s.movements.filter(m => m.reason === 'debit' || m.reason === 'expire').sort((a, b) => b.at.localeCompare(a.at))[0];
  return last?.at ?? s.expiresAt ?? null;
}
