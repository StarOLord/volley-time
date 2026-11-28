'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';
import { Icon } from '../../icons';
import { Card } from '../Card/Card';
import { Field } from '../Field/Field';
import { IconButton } from '../IconButton/IconButton';
import { Caption } from '../Typography/Typography';
import { Skeleton } from '../Skeleton/Skeleton';
import styles from './Table.module.css';

export type TableAlign = 'left' | 'right' | 'center';

/** Значение ячейки для сортировки: число или строка; null / undefined — всегда в конце. */
export type TableSortValue = string | number | null | undefined;

/** Сортировка: ключ колонки и направление. */
export interface TableSort {
  key: string;
  dir: 'asc' | 'desc';
}

export interface TableColumn<T> {
  /** Стабильный ключ колонки. */
  key: string;
  /** Заголовок колонки (капшен); пустая строка — колонка без подписи (меню «⋯»). */
  header: ReactNode;
  /** Дорожка CSS grid: '90px' | '1.6fr' | 'minmax(120px, 1fr)'. */
  width: string;
  align?: TableAlign;
  /** Содержимое ячейки. */
  render: (row: T, index: number) => ReactNode;
  /** Колонка сортируется: заголовок становится кнопкой, строки упорядочиваются по этому значению
   *  (числа — по величине, строки — по алфавиту, пустые — в конце при любом направлении). */
  sortValue?: (row: T) => TableSortValue;
  /** Ячейка — кнопка: серая подложка при наведении, клик открывает объект (игрок → окно игрока).
   *  Для одной колонки, когда вся строка кликабельной быть не должна (в ней свои действия). */
  onClick?: (row: T) => void;
  /** Доступное имя кнопки-ячейки: «Открыть: Анна Соколова». */
  clickLabel?: (row: T) => string;
  /** Первое направление при клике по заголовку: числа и даты удобнее с «desc» (больше — выше). По умолчанию «asc». */
  sortFirst?: TableSort['dir'];
}

/** Поиск над таблицей справа, плейсхолдер «Поиск». */
export interface TableSearch<T> {
  /** Текст строки для поиска — таблица фильтрует сама (без регистра, «ё» = «е», все слова запроса). */
  text?: (row: T) => string;
  /** Управляемое значение — когда ищет страница или сервер (тогда `text` не нужен)… */
  value?: string;
  /** …и его смена. */
  onChange?: (value: string) => void;
  /** Доступное имя поля; по умолчанию — «Поиск: <aria-label таблицы>». */
  label?: string;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Клик по строке (открыть событие). Делает строку фокусируемой, Enter / Space — то же действие. */
  onRowClick?: (row: T) => void;
  /** Доступное имя кликабельной строки («Открыть: Вечерняя тренировка, ср 28 мая»). */
  rowLabel?: (row: T) => string;
  /** Погасить строку (прошедшее событие): ч/б и приглушённый текст. */
  dimRow?: (row: T) => boolean;
  /** Строка всегда внизу таблицы — при любой сортировке и без неё (заблокированные игроки).
   *  Внутри «нижней» группы действует та же сортировка. */
  sinkRow?: (row: T) => boolean;
  /** Подпись таблицы для скринридера. */
  'aria-label': string;
  /** Что показать, когда строк нет. */
  empty?: ReactNode;
  /** Данные ещё грузятся: вместо строк — болванки `Skeleton` (true — 5 строк, число — столько строк);
   *  заголовки колонок остаются. Сообщение `empty` во время загрузки не показывается. */
  loading?: boolean | number;
  /** Минимальная ширина сетки, px; по умолчанию — сумма фиксированных дорожек + 120 на каждую «fr». */
  minWidth?: number;
  /** Поверхность: tone — серая плитка на белом холсте (макет); paper — белая без тени на сером холсте
   *  (кабинет, ⚑ «инвертированный» вид — нет в макете, components/table.md). Hover строки — --vt-bone-2 на обеих. */
  variant?: 'tone' | 'paper';
  /** Сортировка при первом показе (неуправляемый режим). Без неё — порядок `rows`. */
  defaultSort?: TableSort | null;
  /** Управляемая сортировка: текущее значение… */
  sort?: TableSort | null;
  /** …и смена по клику на заголовок. Цикл: первое направление → обратное → без сортировки. */
  onSortChange?: (sort: TableSort | null) => void;
  /** Над таблицей слева, на одной линии с поиском, без подложки: фильтры-чипы, вкладки (28.11.2026). */
  toolbar?: ReactNode;
  /** Над таблицей справа, слева от поиска: действие над списком иконкой — `IconButton size="sm"`
   *  («Пригласить» у «Игроков», 29.11.2026). Действия страницы — в `CabinetPage actions`. */
  actions?: ReactNode;
  /** Поиск над таблицей справа, рядом с ней, а не на её плитке (28.11.2026). */
  search?: TableSearch<T>;
  /** Пагинация (28.11.2026): число — строк на странице; `'fill'` — сколько строк помещается по высоте: таблица
   *  растягивается на свободную высоту родителя (flex-колонки, например `CabinetPage fill`) и страница не
   *  прокручивается; все строки помещаются или строк нет — плитка по содержимому. Уже 1024px `'fill'` — по 20 строк. Без пропа — все строки сразу. */
  pageSize?: number | 'fill';
  /** Подпись итога в подвале: n => «48 событий». По умолчанию — «1–12 из 48». */
  countLabel?: (total: number) => string;
  /** Открыта последняя страница — догрузить следующую порцию с сервера (журнал с курсором). */
  onLastPage?: () => void;
  /** Только раскладка: внешние отступы, место в сетке страницы (ложится на обёртку: строка над таблицей + плитка). */
  className?: string;
}

/** Внутри ячейки эти элементы — свои действия; клик по ним строку не открывает. */
const INTERACTIVE = 'button,a,input,select,textarea,label,[role=menu],[role=menuitem],[role=button]';
const FR_MIN = 120;
const PAD_X = 32;
const GAP = 12;

/** Оценка минимальной ширины сетки из дорожек. */
function estimateMinWidth(widths: string[]): number {
  let sum = PAD_X + GAP * Math.max(0, widths.length - 1);
  for (const w of widths) {
    const px = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec(w);
    const mm = /^\s*minmax\(\s*(\d+(?:\.\d+)?)px/.exec(w);
    if (px) sum += parseFloat(px[1]);
    else if (mm) sum += parseFloat(mm[1]);
    else if (/fr\s*$/.test(w)) sum += FR_MIN;
  }
  return Math.ceil(sum);
}

/** Ширины болванок ячеек при загрузке. */
const SKELETON_W = ['72%', '48%', '60%', '40%'];

/** Строк на странице в режиме `'fill'`, пока высота не измерена и на узком экране (< 1024). */
const FILL_FALLBACK = 20;
const DESKTOP_QUERY = '(min-width: 1024px)';
/** Высота строки до первого замера: 12 + 12 отступы + две строки текста. */
const ROW_GUESS = 60;

/** Строка для поиска: нижний регистр, «ё» → «е», без лишних пробелов. */
const norm = (v: string) => v.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/** Номера страниц для подвала: 1 … 4 5 6 … 12 (null — многоточие). */
function pageList(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out: (number | null)[] = [1];
  const from = Math.max(2, Math.min(page - 1, pages - 4));
  const to = Math.min(pages - 1, Math.max(page + 1, 5));
  if (from > 2) out.push(null);
  for (let i = from; i <= to; i++) out.push(i);
  if (to < pages - 1) out.push(null);
  out.push(pages);
  return out;
}

/** Сколько строк помещается в прокрутку таблицы (режим `'fill'`): высота прокрутки плюс свободное место под
 *  плиткой, минус шапка колонок, делённая на высоту самой высокой видимой строки. Свободное место учитывается,
 *  чтобы замер не зависел от того, растянута плитка или стоит по содержимому (мало строк). Следит за размером окна. */
function useFillSize(enabled: boolean, rootRef: RefObject<HTMLDivElement | null>, scrollRef: RefObject<HTMLDivElement | null>, deps: unknown[]) {
  const [size, setSize] = useState(FILL_FALLBACK);
  const measure = () => {
    const el = scrollRef.current;
    if (!el || typeof window === 'undefined') return;
    if (!window.matchMedia?.(DESKTOP_QUERY).matches) {
      setSize(FILL_FALLBACK);
      return;
    }
    const head = el.querySelector<HTMLElement>('[data-table-head]');
    const rows = Array.from(el.querySelectorAll<HTMLElement>('[data-table-row]'));
    const rowH = rows.length ? Math.max(...rows.map(r => r.offsetHeight)) : ROW_GUESS;
    // Плитка стоит по содержимому — место под ней тоже доступно таблице
    const root = rootRef.current;
    const card = el.parentElement;
    const free = root && card ? Math.max(0, root.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom) : 0;
    // clientHeight — без горизонтальной полосы прокрутки (узкое окно)
    const avail = el.clientHeight + free - (head?.offsetHeight ?? 0);
    const next = Math.max(3, Math.floor(avail / Math.max(rowH, 1)));
    setSize(cur => (cur === next ? cur : next));
  };
  useLayoutEffect(() => {
    if (enabled) measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!enabled || !el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    if (rootRef.current) ro.observe(rootRef.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  return size;
}

const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

/** Сравнение значений сортировки: пустые — в конце при любом направлении. */
function compare(a: TableSortValue, b: TableSortValue, dir: TableSort['dir']): number {
  const ea = a === null || a === undefined || a === '';
  const eb = b === null || b === undefined || b === '';
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  const r = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
  return dir === 'asc' ? r : -r;
}

/** Следующее состояние по клику на заголовок: первое направление → обратное → без сортировки. */
function nextSort<T>(col: TableColumn<T>, cur: TableSort | null): TableSort | null {
  const first = col.sortFirst ?? 'asc';
  if (!cur || cur.key !== col.key) return { key: col.key, dir: first };
  if (cur.dir === first) return { key: col.key, dir: first === 'asc' ? 'desc' : 'asc' };
  return null;
}

const alignClass = (a?: TableAlign) => (a === 'right' ? styles.right : a === 'center' ? styles.center : '');

/** Таблица кабинета: сетка на тоновой плитке, ARIA-роли table / row / cell.
 *  Колонки с `sortValue` сортируются кликом по заголовку (aria-sort на заголовке). */
export function Table<T>({ columns, rows, rowKey, onRowClick, rowLabel, dimRow, sinkRow, empty, loading, minWidth, variant = 'tone', defaultSort = null, sort: sortProp, onSortChange, toolbar, actions, search, pageSize, countLabel, onLastPage, className, 'aria-label': ariaLabel }: TableProps<T>) {
  const [ownQuery, setOwnQuery] = useState('');
  const query = search?.value !== undefined ? search.value : ownQuery;
  const setQuery = (v: string) => {
    if (search?.value === undefined) setOwnQuery(v);
    search?.onChange?.(v);
  };
  const searchText = search?.text;
  const filtered = useMemo(() => {
    const words = norm(query).split(' ').filter(Boolean);
    if (!searchText || !words.length) return rows;
    return rows.filter(r => {
      const hay = norm(searchText(r));
      return words.every(w => hay.includes(w));
    });
  }, [rows, query, searchText]);

  const [ownSort, setOwnSort] = useState<TableSort | null>(defaultSort);
  const sort = sortProp !== undefined ? sortProp : ownSort;
  const setSort = (s: TableSort | null) => {
    if (sortProp === undefined) setOwnSort(s);
    onSortChange?.(s);
  };
  const sortCol = sort ? columns.find(c => c.key === sort.key && c.sortValue) : undefined;
  const sorted = useMemo(() => {
    const get = sort && sortCol?.sortValue;
    // Стабильная сортировка: «нижние» строки (sinkRow) — после остальных, при равных значениях — исходный порядок
    return filtered
      .map((row, i) => ({ row, i, v: get ? get(row) : null, sink: sinkRow?.(row) ? 1 : 0 }))
      .sort((a, b) => a.sink - b.sink || (get ? compare(a.v, b.v, sort!.dir) : 0) || a.i - b.i)
      .map(x => x.row);
  }, [filtered, sort, sortCol, sinkRow]);

  /* Пагинация: страница сбрасывается на первую при смене поиска и сортировки, выход за конец — на последнюю */
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fill = pageSize === 'fill';
  const fillSize = useFillSize(fill, rootRef, scrollRef, [sorted.length > 0, Boolean(loading)]);
  const per = pageSize === undefined ? 0 : fill ? fillSize : Math.max(1, pageSize);
  const pages = per ? Math.max(1, Math.ceil(sorted.length / per)) : 1;
  const [ownPage, setPage] = useState(1);
  const page = Math.min(ownPage, pages);
  useEffect(() => setPage(1), [query, sort?.key, sort?.dir]);
  const visible = per ? sorted.slice((page - 1) * per, page * per) : sorted;
  const atLast = per > 0 && page === pages && sorted.length > 0;
  useEffect(() => {
    if (atLast) onLastPage?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atLast, sorted.length]);
  const skeletonRows = loading === true ? (per || 5) : loading || 0;

  const tracks = columns.map(c => c.width).join(' ');
  const gridStyle = { gridTemplateColumns: tracks };
  const min = minWidth ?? estimateMinWidth(columns.map(c => c.width));

  const activate = (row: T) => onRowClick?.(row);

  const onClick = (row: T) => (e: MouseEvent<HTMLDivElement>) => {
    const hit = (e.target as Element).closest(INTERACTIVE);
    if (hit && hit !== e.currentTarget && e.currentTarget.contains(hit)) return;
    activate(row);
  };

  const onKeyDown = (row: T) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate(row);
    }
  };

  /* Плитка растягивается на высоту окна, только когда строк больше, чем помещается (есть страницы), и пока
     грузится. Все строки помещаются (3 игрока) или пусто — плитка по содержимому (29.11.2026) */
  const stretch = fill && (Boolean(loading) || pages > 1);
  const searching = Boolean(searchText) && norm(query) !== '';
  const showBar = Boolean(toolbar || actions || search);
  const from = sorted.length ? (page - 1) * (per || sorted.length) + 1 : 0;
  const to = per ? Math.min(sorted.length, page * per) : sorted.length;

  return (
    <div ref={rootRef} className={[styles.root, fill ? styles.fillRoot : '', className].filter(Boolean).join(' ')}>
      {showBar ? (
        <div className={styles.bar}>
          <div className={styles.barLead}>{toolbar}</div>
          {actions ? <div className={styles.barActions}>{actions}</div> : null}
          {search ? (
            <Field
              size="sm"
              type="search"
              icon="search"
              aria-label={search.label ?? `Поиск: ${ariaLabel}`}
              placeholder="Поиск"
              value={query}
              onChange={e => setQuery(e.target.value)}
              className={styles.search}
            />
          ) : null}
        </div>
      ) : null}
      <Card variant={variant} className={[styles.table, stretch ? styles.fill : ''].filter(Boolean).join(' ')}>
        <div ref={scrollRef} className={styles.scroll}>
          <div role="table" aria-label={ariaLabel} aria-rowcount={sorted.length + 1} style={{ minWidth: min }}>
            <div role="rowgroup">
              <div role="row" data-table-head className={[styles.row, styles.head].join(' ')} style={gridStyle}>
                {columns.map(c => {
                  const active = sort?.key === c.key && Boolean(c.sortValue);
                  const ariaSort = !c.sortValue ? undefined : active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none';
                  return (
                    <Caption key={c.key} role="columnheader" aria-sort={ariaSort} className={[styles.cell, alignClass(c.align)].filter(Boolean).join(' ')}>
                      {c.sortValue ? (
                        <button
                          type="button"
                          className={[styles.sortBtn, active ? styles.sortActive : ''].filter(Boolean).join(' ')}
                          onClick={() => setSort(nextSort(c, sort))}
                        >
                          {c.header}
                          <Icon
                            name={active && sort!.dir === 'asc' ? 'arrowU' : 'arrowD'}
                            size={12}
                            strokeWidth={2.4}
                            className={styles.sortIcon}
                            aria-hidden
                          />
                        </button>
                      ) : (
                        c.header
                      )}
                    </Caption>
                  );
                })}
              </div>
            </div>
            <div role="rowgroup" className={styles.body}>
              {loading ? (
                Array.from({ length: skeletonRows }, (_, i) => (
                  <div key={i} role="row" aria-busy data-table-row className={styles.row} style={gridStyle}>
                    {columns.map((c, j) => (
                      <div key={c.key} role="cell" className={[styles.cell, styles.skCell, c.align === 'right' ? styles.skEnd : c.align === 'center' ? styles.skMid : ''].filter(Boolean).join(' ')}>
                        {/* Ширины чередуются, чтобы строки не сливались в сетку одинаковых плашек */}
                        <Skeleton width={SKELETON_W[(i + j) % SKELETON_W.length]} />
                      </div>
                    ))}
                  </div>
                ))
              ) : sorted.length === 0 ? (
                <div role="row" className={styles.row} style={gridStyle}>
                  <div role="cell" className={styles.empty}>
                    {searching ? `Ничего не нашлось по запросу «${query.trim()}»` : (empty ?? 'Нет данных')}
                  </div>
                </div>
              ) : (
                visible.map((row, i) => {
                  const clickable = Boolean(onRowClick);
                  const cls = [styles.row, clickable ? styles.clickable : '', dimRow?.(row) ? styles.dim : ''].filter(Boolean).join(' ');
                  return (
                    <div
                      key={rowKey(row)}
                      role="row"
                      data-table-row
                      className={cls}
                      style={gridStyle}
                      {...(clickable
                        ? { tabIndex: 0, 'aria-label': rowLabel?.(row), onClick: onClick(row), onKeyDown: onKeyDown(row) }
                        : {})}
                    >
                      {columns.map(c => (
                        <div key={c.key} role="cell" className={[styles.cell, alignClass(c.align)].filter(Boolean).join(' ')}>
                          {c.onClick ? (
                            <button type="button" className={styles.cellBtn} aria-label={c.clickLabel?.(row)} onClick={() => c.onClick!(row)}>
                              {c.render(row, i)}
                            </button>
                          ) : (
                            c.render(row, i)
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
        {per && !loading && sorted.length > 0 ? (
          <div className={styles.foot}>
            <span className={styles.count} aria-live="polite">
              {countLabel ? `${from}–${to} · ${countLabel(sorted.length)}` : `${from}–${to} из ${sorted.length}`}
            </span>
            {pages > 1 ? (
              <nav className={styles.pages} aria-label={`Страницы: ${ariaLabel}`}>
                <IconButton icon="chevronL" label="Предыдущая страница" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} />
                {pageList(page, pages).map((n, i) =>
                  n === null ? (
                    <span key={`gap${i}`} className={styles.gap} aria-hidden>
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      className={[styles.pageBtn, n === page ? styles.pageOn : ''].filter(Boolean).join(' ')}
                      aria-current={n === page ? 'page' : undefined}
                      aria-label={`Страница ${n}`}
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </button>
                  ),
                )}
                <IconButton icon="chevronR" label="Следующая страница" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)} />
              </nav>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
