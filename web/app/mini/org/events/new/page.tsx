'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, ChipButton, DatePicker, Field, Select, Stepper, TextArea, toISODay, useToast } from '@volley/design-system';
import { useVenues, venueRate } from '../../../../cabinet/venues.store';
import { useCurrentOrgId } from '../../../../cabinet/org.store';
import { useGroupSettings } from '../../../../cabinet/cabinet.settings';
import { VenueDialog } from '../../../../cabinet/_components/VenueDialog/VenueDialog';
import { CoachDialog } from '../../../../cabinet/_components/CoachDialog/CoachDialog';
import { useCoaches } from '../../../../cabinet/coaches.store';
import { RecurrenceControls, useRecurrence } from '../../../../cabinet/events/new/_components/RecurrenceBlock/RecurrenceBlock';
import { parseISODate, rangeText, ruleText, trainings } from '../../../../cabinet/events/new/_components/RecurrenceBlock/recurrence';
import {
  CAPACITY,
  CLOSE_BEFORE,
  CLOSE_BEFORE_MIN,
  EVENT_DEFAULTS,
  SERIES_HORIZON_MS,
  isoDate,
  isoWeekday,
  minutesBetween,
  type CloseBefore,
} from '../../../../cabinet/events/new/eventCreate.data';
import { errorText, fieldErrors } from '../../../../_lib/api/client';
import { useCreateEvent } from '../../../../_lib/api/events';
import { isUnlimited, useBilling, useBillingEnabled } from '../../../../_lib/api/billing';
import { useCreditsRequired } from '../../../../_components/useCreditsRequired';
import { kopOf } from '../../../../_lib/api/format';
import { Hint } from '../../../_components/Hint/Hint';
import { MiniPage } from '../../../_components/MiniPage/MiniPage';
import { Section } from '../../../_components/Section/Section';
import { byn, plural } from '../../../mini.data';
import { MINI_ROUTES } from '../../../routes';
import styles from './OrgCreate.module.css';

type Errors = Partial<Record<'name' | 'date' | 'to' | 'venue' | 'coach' | 'note' | 'price', string>>;

/** Поле API → поле формы (ошибки 422). */
const API_FIELD: Record<string, keyof Errors> = { title: 'name', date: 'date', time: 'to', durationMin: 'to', venueId: 'venue', coachId: 'coach', note: 'note', priceKop: 'price' };

/** Новая тренировка (POST /orgs/:id/events; серия — repeat): те же поля и правила, что у формы кабинета —
 *  название, дата, начало и конец, зал (+ «Добавить зал» окном), повтор по дням недели, места, цена за место,
 *  закрытие записи. Превью серии — строкой под повтором: сколько тренировок и с какого по какое число. */
export default function OrgCreatePage() {
  const router = useRouter();
  const toast = useToast();
  const venues = useVenues();
  const [name, setName] = useState(EVENT_DEFAULTS.title);
  const [date, setDate] = useState(toISODay(new Date()));
  const [from, setFrom] = useState(EVENT_DEFAULTS.from);
  const [to, setTo] = useState(EVENT_DEFAULTS.to);
  const [venue, setVenue] = useState('');
  useEffect(() => {
    if (!venue && venues[0]) setVenue(venues[0].id);
  }, [venue, venues]);
  const [venueDialog, setVenueDialog] = useState(false);
  // Тренер (по умолчанию — без тренера) и заметка для игроков — как в кабинете
  const coaches = useCoaches();
  const [coach, setCoach] = useState('');
  const [coachDialog, setCoachDialog] = useState(false);
  const [note, setNote] = useState('');
  const [settings] = useGroupSettings();
  const orgId = useCurrentOrgId();
  const createEvent = useCreateEvent(orgId);
  // Биллинг выключен (запуск бесплатно) — про credits ничего не показываем
  const billingEnabled = useBillingEnabled();
  const billing = useBilling(billingEnabled ? orgId : undefined).data;
  const creditsRequired = useCreditsRequired('mini');
  const [seats, setSeats] = useState(EVENT_DEFAULTS.capacity);
  const [price, setPrice] = useState(EVENT_DEFAULTS.price);
  const [closeBefore, setCloseBefore] = useState<CloseBefore>(EVENT_DEFAULTS.closeBefore);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});

  const start = useMemo(() => parseISODate(date) ?? new Date(), [date]);
  const recurrence = useRecurrence(start);
  const count = recurrence.dates.length;
  const isSeries = count > 1;

  // Публикация — 1 credit за событие (серия — сразу за 8 недель), в бесплатный период — бесплатно
  const free = isUnlimited(billing?.access);
  const balance = billing?.balance ?? 0;
  const charged = free ? 0 : recurrence.dates.filter(d => d.getTime() - start.getTime() < SERIES_HORIZON_MS).length;
  const noCredits = !!billing && charged > balance;
  const priceKop = kopOf(price);
  const priceNum = priceKop / 100;

  const errors: Errors = {};
  if (!name.trim()) errors.name = 'Назовите тренировку';
  if (!parseISODate(date)) errors.date = 'Укажите дату';
  if (from && to && to <= from) errors.to = 'Конец позже начала';
  if (!venue || !venues.some(v => v.id === venue)) errors.venue = 'Выберите зал';
  if (!(priceKop >= 0)) errors.price = 'Укажите цену — 0, если бесплатно';
  const shown: Errors = submitted ? { ...serverErrors, ...errors } : {};

  const create = () => {
    setSubmitted(true);
    setServerErrors({});
    if (Object.keys(errors).length) {
      toast('Проверьте поля формы', { tone: 'danger' });
      return;
    }
    if (createEvent.isPending) return;
    const last = recurrence.dates[recurrence.dates.length - 1];
    createEvent.mutate(
      {
        title: name.trim(),
        date,
        time: from,
        durationMin: minutesBetween(from, to),
        venueId: venue,
        coachId: coach || null,
        note: note.trim() || null,
        capacity: seats,
        priceKop,
        maxSeatsPerPlayer: settings.maxSeats,
        closeBeforeMin: CLOSE_BEFORE_MIN[closeBefore] ?? 120,
        openBeforeMin: null,
        publish: true,
        ...(isSeries ? { repeat: { weekdays: [...new Set(recurrence.dows.map(isoWeekday))].sort(), until: isoDate(last) } } : {}),
      },
      {
        onSuccess: r => {
          toast(isSeries ? `Создана серия · ${trainings(count)} (в расписании — ${r.created}, остальные добавятся по мере приближения)` : `Создано · «${name.trim()}» · запись открыта`);
          router.push(MINI_ROUTES.org);
        },
        onError: err => {
          const byField: Errors = {};
          for (const [k, v] of Object.entries(fieldErrors(err))) {
            const f = API_FIELD[k.split('.')[0]];
            if (f) byField[f] = v;
          }
          setServerErrors(byField);
          if (!creditsRequired(err)) toast(errorText(err), { tone: 'danger' });
        },
      },
    );
  };

  return (
    <MiniPage
      title={isSeries ? 'Новая серия' : 'Новая тренировка'}
      sub={
        !billing
          ? isSeries
            ? trainings(count)
            : undefined
          : free
            ? 'Бесплатный период · credits не списываются'
            : `Спишется ${charged} ${plural(charged, ['credit', 'credits', 'credits'])} · на балансе ${balance}`
      }
      back={MINI_ROUTES.org}
      footer={
        <Button size="lg" fullWidth onClick={create} disabled={createEvent.isPending}>
          {isSeries ? `Создать ${trainings(count)}` : 'Создать тренировку'}
        </Button>
      }
    >
      <div className={styles.form}>
        <Field label="Название" value={name} onChange={e => setName(e.target.value)} error={shown.name} />
        <DatePicker label={isSeries ? 'Первая тренировка' : 'Дата'} value={date} onChange={setDate} min={toISODay(new Date())} error={shown.date} />
        <div className={styles.row}>
          <Field label="Начало" type="time" icon="clock" value={from} onChange={e => setFrom(e.target.value)} className={styles.time} />
          <Field label="Конец" type="time" value={to} onChange={e => setTo(e.target.value)} error={shown.to} className={styles.time} />
        </div>
        <Select
          label="Зал"
          icon="pin"
          placeholder="Выберите зал"
          options={venues.map(v => ({ value: v.id, label: v.name, sub: venueRate(v) || undefined }))}
          value={venue}
          onChange={setVenue}
          action={{ label: 'Добавить зал', onSelect: () => setVenueDialog(true) }}
          error={shown.venue}
        />
        <Select
          label="Тренер"
          icon="user"
          options={[{ value: '', label: 'Без тренера' }, ...coaches.map(c => ({ value: c.id, label: c.name }))]}
          value={coach}
          onChange={setCoach}
          action={{ label: 'Добавить тренера', onSelect: () => setCoachDialog(true) }}
          error={shown.coach}
        />
        <TextArea
          label="Заметка для игроков — необязательно"
          rows={2}
          maxLength={300}
          showCount
          value={note}
          onChange={e => setNote(e.target.value)}
          hint="Увидят все в расписании: что взять, как пройти"
          error={shown.note}
        />
      </div>

      <Section title="Повтор">
        <RecurrenceControls r={recurrence} />
        {isSeries ? (
          <p className={styles.series}>
            <b>{trainings(count)}</b> · {ruleText(recurrence.freq, recurrence.dows)} · {rangeText(recurrence.dates)}
          </p>
        ) : null}
      </Section>

      <Section title="Места и стоимость">
        <Card variant="paper" className={styles.card}>
          <Stepper label="Количество мест" aria-label="Количество мест" value={seats} onChange={setSeats} min={CAPACITY.min} max={CAPACITY.max} />
          <p className={styles.note}>Сверх лимита — лист ожидания</p>
        </Card>
        <div className={styles.form}>
          <Field label="Цена за место" inputMode="decimal" suffix="BYN" value={price} onChange={e => setPrice(e.target.value)} error={shown.price} />
          <p className={styles.note}>
            При полном составе — {byn((priceNum || 0) * seats)}.{settings.subsOn ? ' С абонемента списывается сессия за каждое место.' : null}
          </p>
        </div>
      </Section>

      <Section title="Запись закрывается">
        <div className={styles.chips} role="radiogroup" aria-label="Запись закрывается">
          {CLOSE_BEFORE.map(c => (
            <ChipButton key={c} size="md" role="radio" aria-checked={closeBefore === c} selected={closeBefore === c} onClick={() => setCloseBefore(c)}>
              {c}
            </ChipButton>
          ))}
        </div>
      </Section>

      {noCredits ? (
        <Hint icon="card" tone="warm" className={styles.hint}>
          {charged > 1
            ? `Не хватает credits: сразу опубликуются ${charged} событий на 8 недель вперёд, на балансе ${balance}.`
            : 'Credits закончились — тренировку не опубликовать.'}{' '}
          Пополните баланс или запросите бесплатный период в веб-кабинете («Credits & биллинг»).
        </Hint>
      ) : null}

      <VenueDialog open={venueDialog} onClose={() => setVenueDialog(false)} onSaved={v => setVenue(v.id)} />
      <CoachDialog open={coachDialog} onClose={() => setCoachDialog(false)} onSaved={c => setCoach(c.id)} />
    </MiniPage>
  );
}
