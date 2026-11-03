/* ============================================================
   Касса — данные и правила экранов «Касса» и «Новая запись»
   (GET /orgs/:id/ledger — журнал, группировки и итоги считает API;
   здесь — фильтры, периоды и категории формы).
   ============================================================ */
import type { LedgerCategory, Method } from '../cabinet.data';

export type LedgerView = 'all' | 'in' | 'out' | 'players' | 'categories';
export type LedgerSort = 'new' | 'old' | 'amount';
export type EntryKind = 'income' | 'expense';

export const VIEWS: { value: LedgerView; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'in', label: 'Поступления' },
  { value: 'out', label: 'Расходы' },
  { value: 'players', label: 'По игрокам' },
  { value: 'categories', label: 'По категориям' },
];

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];

/** Период журнала: текущий месяц и пять предыдущих («2026-10» → «октябрь 2026»). */
export function periods(now = new Date()) {
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` };
  });
}

export const SORTS: { value: LedgerSort; label: string }[] = [
  { value: 'new', label: 'Новые сверху' },
  { value: 'old', label: 'Старые сверху' },
  { value: 'amount', label: 'По сумме' },
];

/* ---------- Форма новой записи ---------- */

export const INCOME_CATS: { value: LedgerCategory; label: string }[] = [
  { value: 'training_fee', label: 'Оплата тренировки' },
  { value: 'subscription', label: 'Абонемент' },
  { value: 'other', label: 'Прочее' },
];

export const EXPENSE_CATS: { value: LedgerCategory; label: string }[] = [
  { value: 'rent', label: 'Аренда зала' },
  { value: 'balls', label: 'Мячи / инвентарь' },
  { value: 'referee', label: 'Судья / тренер' },
  { value: 'other', label: 'Прочее' },
];

export const ENTRY_METHODS: { value: Method; label: string }[] = [
  { value: 'cash', label: 'Наличные' },
  { value: 'transfer', label: 'Перевод' },
];

/** Сумма по умолчанию: 15 Br за тренировку, 42 Br за аренду. */
export const DEFAULT_AMOUNT: Record<EntryKind, string> = { income: '15', expense: '42' };

export const parseKind = (v: string | null): EntryKind => (v === 'income' ? 'income' : 'expense');
