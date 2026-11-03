'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { Card, Chip, ChipButton, Icon, Numeral, Segmented } from '@volley/design-system';
import { plural } from '../../../../cabinet.data';
import {
  FREQS,
  RU_DOW,
  SPANS,
  WEEK_ORDER,
  fmtDay,
  fmtShort,
  rangeText,
  ruleText,
  seriesDates,
  type Freq,
  type Span,
} from './recurrence';
import styles from './RecurrenceBlock.module.css';

/** Демонстрация конфликта: зал уже занят на третьей дате серии (как в макете). */
const BUSY_INDEX = 2;

export interface Recurrence {
  freq: Freq;
  setFreq: (f: Freq) => void;
  dows: number[];
  toggleDow: (d: number) => void;
  span: Span;
  setSpan: (s: Span) => void;
  /** Даты, которые будут созданы. */
  dates: Date[];
}

/** Состояние повтора: по умолчанию «Один раз»; день недели серии идёт за датой первой тренировки. */
export function useRecurrence(start: Date): Recurrence {
  const [freq, setFreq] = useState<Freq>('none');
  const [dows, setDows] = useState<number[]>([start.getDay()]);
  const [span, setSpan] = useState<Span>('quarter');

  // Сменили дату первой тренировки — единственный выбранный день идёт за ней
  const startDay = start.getDay();
  useEffect(() => {
    setDows(s => (s.length === 1 ? [startDay] : s));
  }, [startDay]);

  const dates = useMemo(() => seriesDates(start, freq, dows, span), [start, freq, dows, span]);
  const toggleDow = (d: number) => setDows(s => (s.includes(d) ? (s.length > 1 ? s.filter(x => x !== d) : s) : [...s, d]));
  return { freq, setFreq, dows, toggleDow, span, setSpan, dates };
}

/** Настройки повтора (RecurrenceBlock из screens-schedule.jsx): один раз или каждую неделю, дни и срок серии. */
export function RecurrenceControls({ r }: { r: Recurrence }) {
  const uid = useId();
  return (
    <div className={styles.root}>
      <div>
        <span className={styles.label} aria-hidden>
          Повторять
        </span>
        <Segmented options={FREQS} value={r.freq} onChange={r.setFreq} fullWidth aria-label="Повторять" />
      </div>

      {r.freq !== 'none' ? (
        <>
          <div>
            <span id={`${uid}-dows`} className={styles.label}>
              По дням
            </span>
            <div role="group" aria-labelledby={`${uid}-dows`} className={styles.dows}>
              {WEEK_ORDER.map(d => (
                <ChipButton key={d} size="md" selected={r.dows.includes(d)} onClick={() => r.toggleDow(d)} className={styles.dow}>
                  {RU_DOW[d]}
                </ChipButton>
              ))}
            </div>
          </div>
          <div>
            <span className={styles.label} aria-hidden>
              Как долго
            </span>
            <Segmented
              options={SPANS.map(({ value, label }) => ({ value, label }))}
              value={r.span}
              onChange={r.setSpan}
              fullWidth
              aria-label="Как долго"
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

interface SeriesPreviewProps {
  r: Recurrence;
  /** Credits на балансе организации. */
  balance: number;
  /** Сколько credits спишется при создании (события ближайших 8 недель; в бесплатный период и при выключенном биллинге — 0). */
  charged: number;
  /** Сколько дат показать чипами до «+N». */
  maxChips?: number;
  className?: string;
}

/** Превью: сколько тренировок будет создано, правило, даты. Нехватка credits — янтарное предупреждение
 *  (обычный расчёт credits не показываем — он в подзаголовке страницы). */
export function SeriesPreview({ r, balance, charged, maxChips = 12, className }: SeriesPreviewProps) {
  const { dates, freq, dows } = r;
  const n = dates.length;
  const busy = freq === 'none' ? -1 : BUSY_INDEX;
  const short = Math.max(0, charged - balance);

  return (
    <Card variant="cool" className={[styles.preview, className].filter(Boolean).join(' ')} aria-live="polite">
      <div className={styles.previewHead}>
        <div className={styles.count}>
          <Numeral size="5xl">{n}</Numeral>
          <span className={styles.countUnit}>{plural(n, ['тренировка', 'тренировки', 'тренировок'])}</span>
        </div>
        <span className={styles.range}>{rangeText(dates)}</span>
      </div>
      <p className={styles.rule}>{ruleText(freq, dows)}</p>
      <div className={styles.chips}>
        {dates.slice(0, maxChips).map((d, i) => (
          <Chip key={d.getTime()} tone={i === busy ? 'amber' : 'neutral'}>
            {fmtShort(d)}
          </Chip>
        ))}
        {n > maxChips ? <Chip tone="state">{`+${n - maxChips}`}</Chip> : null}
      </div>
      {busy >= 0 && busy < n ? (
        <p className={styles.warn}>
          <Icon name="bell" size={14} className={styles.warnIcon} />
          <span>{fmtDay(dates[busy])} — в зале уже есть бронь на это время. Дата будет создана черновиком, её можно перенести.</span>
        </p>
      ) : null}
      {short > 0 ? (
        <p className={styles.short}>
          <Icon name="ticket" size={14} className={styles.warnIcon} />
          <span>
            {charged > 1
              ? `Не хватает credits: сразу опубликуются ${charged} ${plural(charged, ['событие', 'события', 'событий'])} на 8 недель вперёд, на балансе ${balance}. Пополните баланс или запросите бесплатный период в «Credits & биллинг».`
              : 'На балансе 0 credits — событие не опубликовать. Пополните баланс или запросите бесплатный период в «Credits & биллинг».'}
          </span>
        </p>
      ) : null}
      {freq !== 'none' ? <p className={styles.hint}>Серию можно отредактировать целиком или любую дату отдельно.</p> : null}
    </Card>
  );
}
