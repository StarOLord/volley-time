'use client';

import { useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../Button/Button';
import { List, ListRow } from '../List/List';
import { Icon, type IconName } from '../../icons';
import { ToneIcon } from '../ToneIcon/ToneIcon';
import { Portal, useModal } from '../Overlay/modal';
import styles from './ActionSheet.module.css';

export interface ActionSheetItem {
  /** Текст строки — глагол действия или название варианта. */
  label: string;
  /** Выбор строки: шторка сначала закрывается, затем вызывается onSelect. */
  onSelect?: () => void;
  /** Иконка слева, 17px (у плитки — в синей плашке ToneIcon). */
  icon?: IconName;
  /** Свой элемент слева вместо иконки — логотип группы (Avatar lg). Строка получает поля 8 со всех сторон. */
  lead?: ReactNode;
  /** Вторая строка под текстом: роль, «25 игр впереди», что внутри раздела. */
  description?: string;
  /** Пояснение справа мелким кеглем: время, количество. */
  sub?: string;
  /** tile — переход в другой раздел серой плиткой под списком: иконка в синей плашке, текст, шеврон.
   *  Две и больше плиток подряд встают в ряд: каждая — столбиком (иконка сверху, текст под ней), без шеврона.
   *  link — переход в другой режим серой строкой под списком (List tone + ListRow sm): иконка 16, текст, шеврон.
   *  Ссылки подряд — одна серая панель с разделителями. «Перейти в режим игрока», «Управление группой». */
  variant?: 'tile' | 'link';
  /** Опасное действие: строка и иконка в --vt-rose. */
  tone?: 'danger';
  /** Текущий выбор: строка залита светло-синим (--vt-blue-soft-tile), синяя галочка справа. */
  checked?: boolean;
}

/** Строка шторки или разделитель между группами действий. */
export type ActionSheetEntry = ActionSheetItem | 'divider';

export interface ActionSheetProps {
  /** Открыта ли шторка. Закрытая ничего не рендерит (и на сервере — тоже). */
  open: boolean;
  /** Закрытие: «Отмена», Escape, клик по подложке, выбор строки. */
  onClose: () => void;
  /** Заголовок — Oswald капсом. */
  title?: string;
  /** Подзаголовок под заголовком (показывается только вместе с title). */
  sub?: string;
  /** Строки и разделители. */
  items: ActionSheetEntry[];
  /** Доступное имя шторки без заголовка. */
  'aria-label'?: string;
  /** Текст закрывающей кнопки: «Отмена» (по умолчанию) — для действий, «Закрыть» — для выбора из списка. */
  cancelLabel?: string;
  /** Свой блок над строками — меню-плитки («Меню группы»). Функция получает close: блок сам закрывает шторку
   *  перед переходом. Собирается из компонентов DS; строки items идут под ним. */
  content?: ReactNode | ((close: () => void) => ReactNode);
  /** Шторку отклонили — закрывающая кнопка, подложка, Escape (не выбор строки и не close из content).
   *  Например, «Оплачу позже» в окне «Вы записаны» уводит на главную. Вызывается после onClose. */
  onDismiss?: () => void;
}

/** Шторка действий Volley Time (ActionSheet из app-nav.jsx макета кабинета и Mini App).
 *  Модальная: портал в body, подложка, ловушка фокуса, Escape закрывает. */
export function ActionSheet(props: ActionSheetProps) {
  if (!props.open) return null;
  return (
    <Portal>
      <ActionSheetLayer {...props} />
    </Portal>
  );
}

function ActionSheetLayer({ onClose, onDismiss, title, sub, items, 'aria-label': ariaLabel, cancelLabel = 'Отмена', content }: ActionSheetProps) {
  const titleId = `${useId()}-title`;
  const panelRef = useRef<HTMLDivElement>(null);
  // Отклонить: закрывающая кнопка, подложка, Escape — закрыть и сообщить onDismiss
  const dismiss = () => {
    onClose();
    onDismiss?.();
  };

  // Фокус — на саму панель, а не на первую строку: иначе на телефоне первая строка открывается
  // в рамке фокуса и выглядит выбранной. Tab с клавиатуры ведёт к строкам как обычно.
  useModal({ panelRef, initialFocusRef: panelRef, onClose: dismiss, kind: 'sheet' });

  const last = items[items.length - 1];

  const select = (item: ActionSheetItem) => {
    onClose();
    item.onSelect?.();
  };

  return (
    <div className={styles.layer}>
      <div className={styles.scrim} onClick={dismiss} aria-hidden />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel ?? 'Действия'}
        tabIndex={-1}
      >
        <div className={styles.grab} aria-hidden />
        {title ? (
          <div className={styles.head}>
            <h2 id={titleId} className={styles.title}>{title}</h2>
            {sub ? <p className={styles.sub}>{sub}</p> : null}
          </div>
        ) : null}
        {content ? <div className={styles.content}>{typeof content === 'function' ? content(onClose) : content}</div> : null}
        <div className={styles.list}>
          {groupRuns(items).map((it, i) =>
            it !== 'divider' && 'links' in it ? (
              // Ссылки-переходы подряд — одна серая панель, как List tone со строками ListRow sm
              <List key={i} variant="tone" className={styles.links}>
                {it.links.map((l, j) => (
                  <ListRow key={j} size="sm" lead={l.icon ? <Icon name={l.icon} size={16} /> : undefined} title={l.label} sub={l.description} chevron onClick={() => select(l)} />
                ))}
              </List>
            ) : it !== 'divider' && 'tiles' in it ? (
              // Плитки подряд — рядом, по одной в колонке: иконка сверху, текст под ней
              <div key={i} className={styles.tiles}>
                {it.tiles.map((t, j) => (
                  <button key={j} type="button" className={[styles.tile, styles.tileStacked].join(' ')} onClick={() => select(t)}>
                    {t.icon ? <ToneIcon icon={t.icon} tone="flame" size="md" /> : null}
                    <span className={styles.text}>
                      <span className={styles.label}>{t.label}</span>
                      {t.description ? <span className={styles.description}>{t.description}</span> : null}
                    </span>
                  </button>
                ))}
              </div>
            ) : it === 'divider' ? (
              <div key={i} className={styles.divider} role="separator" />
            ) : it.variant === 'tile' ? (
              <button key={i} type="button" className={styles.tile} onClick={() => select(it)}>
                {it.icon ? <ToneIcon icon={it.icon} tone="flame" size="md" /> : null}
                <span className={styles.text}>
                  <span className={styles.label}>{it.label}</span>
                  {it.description ? <span className={styles.description}>{it.description}</span> : null}
                </span>
                <Icon name="chevronR" size={18} className={styles.chevron} />
              </button>
            ) : (
              <button
                key={i}
                type="button"
                className={[styles.row, it.lead ? styles.rowLead : '', it.description ? styles.rowTwoLine : '', it.checked ? styles.checked : '', it.tone === 'danger' ? styles.danger : '']
                  .filter(Boolean)
                  .join(' ')}
                aria-current={it.checked ? 'true' : undefined}
                onClick={() => select(it)}
              >
                {it.lead ? <span className={styles.lead}>{it.lead}</span> : it.icon ? <Icon name={it.icon} size={17} /> : null}
                <span className={styles.text}>
                  <span className={styles.label}>{it.label}</span>
                  {it.description ? <span className={styles.description}>{it.description}</span> : null}
                </span>
                {it.sub ? <span className={styles.rowSub}>{it.sub}</span> : null}
                {it.checked ? <Icon name="check" size={it.lead ? 18 : 16} strokeWidth={2.4} className={styles.check} /> : null}
              </button>
            ),
          )}
        </div>
        <Button
          variant="ghost"
          size="lg"
          fullWidth
          className={[styles.cancel, last && last !== 'divider' && last.variant === 'tile' ? styles.cancelAfterTile : '', last && last !== 'divider' && last.variant === 'link' ? styles.cancelAfterLink : '', !items.length && content ? styles.cancelAfterContent : '']
            .filter(Boolean)
            .join(' ')}
          onClick={dismiss}
        >{cancelLabel}</Button>
      </div>
    </div>
  );
}

type Run = ActionSheetEntry | { tiles: ActionSheetItem[] } | { links: ActionSheetItem[] };

/** Две и больше плиток подряд — один ряд; ссылки подряд (одна и больше) — одна панель; остальное — как есть. */
function groupRuns(items: ActionSheetEntry[]): Run[] {
  const out: Run[] = [];
  const kind = (e: ActionSheetEntry | undefined) => (e && e !== 'divider' ? e.variant : undefined);
  for (let i = 0; i < items.length; ) {
    const k = kind(items[i]);
    let j = i;
    while (j < items.length && k && kind(items[j]) === k) j++;
    if (k === 'link') {
      out.push({ links: items.slice(i, j) as ActionSheetItem[] });
      i = j;
    } else if (k === 'tile' && j - i >= 2) {
      out.push({ tiles: items.slice(i, j) as ActionSheetItem[] });
      i = j;
    } else {
      out.push(items[i]);
      i++;
    }
  }
  return out;
}
