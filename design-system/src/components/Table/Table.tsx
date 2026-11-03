'use client';

import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { Card } from '../Card/Card';
import { Caption } from '../Typography/Typography';
import styles from './Table.module.css';

export type TableAlign = 'left' | 'right' | 'center';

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
  /** Подпись таблицы для скринридера. */
  'aria-label': string;
  /** Что показать, когда строк нет. */
  empty?: ReactNode;
  /** Минимальная ширина сетки, px; по умолчанию — сумма фиксированных дорожек + 120 на каждую «fr». */
  minWidth?: number;
  /** Поверхность: tone — серая плитка на белом холсте (макет); paper — белая без тени на сером холсте
   *  (кабинет, ⚑ «инвертированный» вид — нет в макете, components/table.md). Hover строки — --vt-bone-2 на обеих. */
  variant?: 'tone' | 'paper';
  /** Только раскладка: внешние отступы, место в сетке страницы. */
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

const alignClass = (a?: TableAlign) => (a === 'right' ? styles.right : a === 'center' ? styles.center : '');

/** Таблица кабинета: сетка на тоновой плитке, ARIA-роли table / row / cell. */
export function Table<T>({ columns, rows, rowKey, onRowClick, rowLabel, dimRow, empty, minWidth, variant = 'tone', className, 'aria-label': ariaLabel }: TableProps<T>) {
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

  return (
    <Card variant={variant} className={[styles.table, className].filter(Boolean).join(' ')}>
      <div className={styles.scroll}>
        <div role="table" aria-label={ariaLabel} aria-rowcount={rows.length + 1} style={{ minWidth: min }}>
          <div role="rowgroup">
            <div role="row" className={[styles.row, styles.head].join(' ')} style={gridStyle}>
              {columns.map(c => (
                <Caption key={c.key} role="columnheader" className={[styles.cell, alignClass(c.align)].filter(Boolean).join(' ')}>
                  {c.header}
                </Caption>
              ))}
            </div>
          </div>
          <div role="rowgroup" className={styles.body}>
            {rows.length === 0 ? (
              <div role="row" className={styles.row} style={gridStyle}>
                <div role="cell" className={styles.empty}>
                  {empty ?? 'Нет данных'}
                </div>
              </div>
            ) : (
              rows.map((row, i) => {
                const clickable = Boolean(onRowClick);
                const cls = [styles.row, clickable ? styles.clickable : '', dimRow?.(row) ? styles.dim : ''].filter(Boolean).join(' ');
                return (
                  <div
                    key={rowKey(row)}
                    role="row"
                    className={cls}
                    style={gridStyle}
                    {...(clickable
                      ? { tabIndex: 0, 'aria-label': rowLabel?.(row), onClick: onClick(row), onKeyDown: onKeyDown(row) }
                      : {})}
                  >
                    {columns.map(c => (
                      <div key={c.key} role="cell" className={[styles.cell, alignClass(c.align)].filter(Boolean).join(' ')}>
                        {c.render(row, i)}
                      </div>
                    ))}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
