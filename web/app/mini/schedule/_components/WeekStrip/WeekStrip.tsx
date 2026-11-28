'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Card, IconButton } from '@volley/design-system';
import styles from './WeekStrip.module.css';

export interface WeekStripDay {
  /** «Пн». */
  name: string;
  /** Число месяца. */
  date: number;
  today?: boolean;
  /** День уже прошёл — число приглушено. */
  past?: boolean;
  /** Под днём: game — у группы есть игра (пустое кольцо), mine — вы записаны (синяя точка). */
  mark?: 'game' | 'mine';
}

export interface WeekStripProps {
  /** Неделя — смещение от текущей: 0 — эта, 1 — следующая… */
  week: number;
  /** Границы листания. */
  min: number;
  max: number;
  /** Дни недели (7) — для текущей и соседних: соседние видны, пока тянешь свайпом. */
  days: (week: number) => WeekStripDay[];
  /** «Эта неделя» и «23–29 ноября». */
  title: (week: number) => { name: string; range: string };
  /** Выбранный день 0–6. */
  day: number;
  onWeek: (week: number) => void;
  onDay: (day: number) => void;
  /** Только раскладка: внешние отступы. */
  className?: string;
}

/** Сдвиг пальцем, после которого неделя переключается при отпускании. */
const THRESHOLD = 0.2;
/** Насколько поддаётся лента на краю (дальше листать некуда). */
const EDGE = 0.25;

/** Лента дней недели (решение 25.11.2026): белая панель, выбранный день — бледно-синяя капсула с синей обводкой
 *  (как текущая группа в шторке «Мои группы»), сегодня — синим числом, под днём — кольцо (игра) или точка (вы
 *  записаны). Неделя листается стрелками и свайпом: лента едет за пальцем, соседняя неделя видна сразу, а
 *  переключение — при отпускании (дальше порога — на соседнюю, иначе пружинит обратно). */
export function WeekStrip({ week, min, max, days, title, day, onWeek, onDay, className }: WeekStripProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; id: number; active: boolean } | null>(null);
  const moved = useRef(false);
  const [dx, setDxState] = useState(0);
  // Сдвиг и в ref: отпускание читает последнее значение, даже если кадр с ним ещё не отрисован
  const dxRef = useRef(0);
  const setDx = (v: number) => {
    dxRef.current = v;
    setDxState(v);
  };
  // Куда едет лента после отпускания или стрелки: соседняя неделя или обратно на место
  const [settle, setSettle] = useState<'next' | 'prev' | 'back' | null>(null);

  const width = () => viewport.current?.offsetWidth ?? 1;
  const go = (to: 'next' | 'prev') => {
    if ((to === 'next' && week >= max) || (to === 'prev' && week <= min)) return;
    setDx(0);
    setSettle(to);
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (settle) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, active: false };
    moved.current = false;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    let x = e.clientX - d.x;
    if (!d.active) {
      // Горизонтальный жест — лента; вертикальный — прокрутка экрана, отдаём браузеру
      if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(e.clientY - d.y)) return;
      d.active = true;
      moved.current = true;
      try {
        e.currentTarget.setPointerCapture(d.id);
      } catch {
        /* указатель уже отпущен — тянем без захвата */
      }
    }
    if ((x > 0 && week <= min) || (x < 0 && week >= max)) x *= EDGE;
    setDx(x);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const shift = dxRef.current;
    const part = shift / width();
    if (part <= -THRESHOLD && week < max) setSettle('next');
    else if (part >= THRESHOLD && week > min) setSettle('prev');
    // Обратно — только если лента сдвинулась (иначе transitionend не придёт)
    else if (shift !== 0) setSettle('back');
    setDx(0);
  };
  const done = () => {
    if (settle === 'next') onWeek(week + 1);
    if (settle === 'prev') onWeek(week - 1);
    setSettle(null);
  };
  // Страховка: transitionend может не прийти (вкладка в фоне, анимации выключены) — завершаем по таймеру
  const doneRef = useRef(done);
  doneRef.current = done;
  useEffect(() => {
    if (!settle) return;
    const t = window.setTimeout(() => doneRef.current(), 360);
    return () => window.clearTimeout(t);
  }, [settle]);

  // Дорожка из трёх недель (пред. | текущая | след.), видна средняя: −⅓ ширины дорожки
  const base = settle === 'next' ? -2 / 3 : settle === 'prev' ? 0 : -1 / 3;
  const head = title(week);

  return (
    <Card variant="paper" className={[styles.strip, className].filter(Boolean).join(' ')}>
      <div className={styles.head}>
        <IconButton icon="chevronL" label="Предыдущая неделя" size="sm" disabled={week <= min} onClick={() => go('prev')} />
        <span className={styles.title}>
          <span className={styles.name}>{head.name}</span>
          <span className={styles.range}>{head.range}</span>
        </span>
        <IconButton icon="chevronR" label="Следующая неделя" size="sm" disabled={week >= max} onClick={() => go('next')} />
      </div>
      <div
        ref={viewport}
        className={styles.viewport}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <div
          className={settle ? `${styles.track} ${styles.settling}` : styles.track}
          style={{ ['--strip-base' as string]: `${base * 100}%`, ['--strip-dx' as string]: `${dx}px` }}
          onTransitionEnd={e => e.target === e.currentTarget && done()}
        >
          {[week - 1, week, week + 1].map(w => (
            <div key={w} className={styles.week} aria-hidden={w !== week || undefined}>
              {w < min || w > max
                ? null
                : days(w).map((d, i) => {
                    const selected = w === week && i === day;
                    return (
                      // ds-lint-disable-next-line no-raw-control -- ячейка дня ленты: своя раскладка (день, число, отметка), такой кнопки в DS нет; лента — локальный компонент одного экрана
                      <button
                        key={i}
                        type="button"
                        tabIndex={w === week ? 0 : -1}
                        className={[styles.day, selected ? styles.selected : '', d.past ? styles.past : ''].join(' ')}
                        aria-pressed={selected}
                        onClick={() => {
                          if (moved.current) {
                            moved.current = false;
                            return;
                          }
                          if (w === week) onDay(i);
                        }}
                      >
                        <span className={styles.dayName}>{d.name}</span>
                        <span className={[styles.date, d.today ? styles.today : ''].join(' ')}>{d.date}</span>
                        <span className={[styles.mark, d.mark === 'mine' ? styles.mine : d.mark === 'game' ? styles.game : ''].join(' ')} />
                      </button>
                    );
                  })}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
