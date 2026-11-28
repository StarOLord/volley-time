'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, ChipButton, DatePicker, Divider, Field, Select, Stepper, TextArea, useToast } from '@volley/design-system';
import { CabinetPage } from '../../_components/CabinetPage/CabinetPage';
import { byn, plural } from '../../cabinet.data';
import { useCurrentOrgId } from '../../org.store';
import { errorText, fieldErrors } from '../../../_lib/api/client';
import { useCreateEvent } from '../../../_lib/api/events';
import { kopOf } from '../../../_lib/api/format';
import { isUnlimited, useBilling, useBillingEnabled } from '../../../_lib/api/billing';
import { useCreditsRequired } from '../../../_components/useCreditsRequired';
import { useGroupSettings } from '../../cabinet.settings';
import { CABINET_ROUTES } from '../../routes';
import { VenueDialog } from '../../_components/VenueDialog/VenueDialog';
import { CoachDialog } from '../../_components/CoachDialog/CoachDialog';
import { useCoaches } from '../../coaches.store';
import { useVenues, venueRate } from '../../venues.store';
import { RecurrenceControls, SeriesPreview, useRecurrence } from './_components/RecurrenceBlock/RecurrenceBlock';
import { parseISODate, trainings } from './_components/RecurrenceBlock/recurrence';
import { CAPACITY, CLOSE_BEFORE, SERIES_HORIZON_MS, CLOSE_BEFORE_MIN, EVENT_DEFAULTS, defaultDate, isoDate, isoWeekday, minutesBetween } from './eventCreate.data';
import styles from './EventCreate.module.css';

const FORM_ID = 'event-create';

type Errors = Partial<Record<'title' | 'date' | 'to' | 'venue' | 'coach' | 'note' | 'price' | 'form', string>>;

/** Поле API → поле формы (ошибки 422). */
const API_FIELD: Record<string, keyof Errors> = { title: 'title', date: 'date', time: 'to', durationMin: 'to', venueId: 'venue', coachId: 'coach', note: 'note', priceKop: 'price' };

/** «Без тренера» в выборе тренера. */
const NO_COACH = '';

/** Новое событие (POST /orgs/:id/events; серия — repeat): слева одна карточка «Основное» — название, дата, время, зал, повтор, места и стоимость,
 *  кнопки «Отмена» / «Создать»; справа — превью: сколько тренировок и какие даты.
 *  Цена — только фиксированная за место (деление аренды убрано). Уровень игроков и тип / шаблон убраны.
 *  Зала нет в списке → «Добавить зал» в выборе зала открывает окно, новый зал сразу выбирается. */
export default function EventCreatePage() {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [settings] = useGroupSettings();

  const [title, setTitle] = useState(EVENT_DEFAULTS.title);
  const [date, setDate] = useState(defaultDate);
  const [from, setFrom] = useState(EVENT_DEFAULTS.from);
  const [to, setTo] = useState(EVENT_DEFAULTS.to);
  const venues = useVenues();
  const venueOptions = venues.map(v => ({ value: v.id, label: v.name, sub: venueRate(v) || undefined }));
  const [venue, setVenue] = useState('');
  // Зал по умолчанию — первый из списка организации, когда список загрузится
  useEffect(() => {
    if (!venue && venues[0]) setVenue(venues[0].id);
  }, [venue, venues]);
  const [venueDialog, setVenueDialog] = useState(false);
  // Тренер (по умолчанию — без тренера) и заметка для игроков; для серии оба уходят в шаблон
  const coaches = useCoaches();
  const coachOptions = [{ value: NO_COACH, label: 'Без тренера' }, ...coaches.map(c => ({ value: c.id, label: c.name }))];
  const [coach, setCoach] = useState(NO_COACH);
  const [coachDialog, setCoachDialog] = useState(false);
  const [note, setNote] = useState('');
  const [cap, setCap] = useState(EVENT_DEFAULTS.capacity);
  const [price, setPrice] = useState(EVENT_DEFAULTS.price);
  const [closeBefore, setCloseBefore] = useState<string>(EVENT_DEFAULTS.closeBefore);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const orgId = useCurrentOrgId();
  const create = useCreateEvent(orgId);
  const billingEnabled = useBillingEnabled();
  // Биллинг выключен (запуск бесплатно) — про credits ничего не показываем
  const billing = useBilling(billingEnabled ? orgId : undefined).data;
  const creditsRequired = useCreditsRequired();

  /* Дата первой тренировки: пока поле пустое или неверное — серия считается от даты по умолчанию */
  const start = useMemo(() => parseISODate(date) ?? parseISODate(defaultDate())!, [date]);
  const priceKop = kopOf(price);
  const priceNum = priceKop / 100;
  const recurrence = useRecurrence(start);
  const count = recurrence.dates.length;

  const errors: Errors = {};
  if (!title.trim()) errors.title = 'Введите название — его увидят игроки';
  if (!parseISODate(date)) errors.date = 'Укажите дату первой тренировки';
  if (from && to && to <= from) errors.to = 'Окончание должно быть позже начала';
  if (!venue || !venues.some(v => v.id === venue)) errors.venue = 'Выберите зал';
  if (!(priceKop >= 0)) errors.price = 'Укажите цену — 0, если бесплатно';
  const shown: Errors = submitted ? { ...serverErrors, ...errors } : {};

  const isSeries = count > 1;
  // Баланс и доступ — GET /orgs/:id/billing; бесплатный период: credits не списываются
  const credits = billing?.balance ?? 0;
  const unlimited = isUnlimited(billing?.access);
  // Публикация стоит 1 credit за событие; серия платит сразу за события ближайших 8 недель
  const charged = unlimited ? 0 : recurrence.dates.filter(d => d.getTime() - start.getTime() < SERIES_HORIZON_MS).length;
  const noCredits = !!billing && charged > credits;

  const cancel = () => {
    if (window.history.length > 1) router.back();
    else router.push(CABINET_ROUTES.events);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    setServerErrors({});
    const first = Object.keys(errors)[0];
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
      toast('Проверьте поля формы', { tone: 'danger' });
      return;
    }
    if (create.isPending) return;
    const last = recurrence.dates[recurrence.dates.length - 1];
    create.mutate(
      {
        title: title.trim(),
        date,
        time: from,
        durationMin: minutesBetween(from, to),
        venueId: venue,
        coachId: coach || null,
        note: note.trim() || null,
        capacity: cap,
        priceKop,
        maxSeatsPerPlayer: settings.maxSeats,
        closeBeforeMin: CLOSE_BEFORE_MIN[closeBefore as keyof typeof CLOSE_BEFORE_MIN] ?? 120,
        openBeforeMin: null,
        publish: true,
        ...(isSeries ? { repeat: { weekdays: [...new Set(recurrence.dows.map(isoWeekday))].sort(), until: isoDate(last) } } : {}),
      },
      {
        onSuccess: r => {
          toast(
            isSeries
              ? `Создана серия · ${trainings(count)} (в расписании — ${r.created}, остальные добавятся по мере приближения)`
              : 'Тренировка создана · запись открыта',
          );
          router.push(CABINET_ROUTES.events);
        },
        onError: err => {
          const byField: Errors = {};
          for (const [k, v] of Object.entries(fieldErrors(err))) byField[API_FIELD[k.split('.')[0]] ?? 'form'] = v;
          setServerErrors(byField);
          if (!creditsRequired(err)) toast(errorText(err), { tone: 'danger' });
        },
      },
    );
  };

  return (
    <CabinetPage
      title={isSeries ? 'Новая серия' : 'Новая тренировка'}
      sub={isSeries ? `${trainings(count)}${!billing ? '' : unlimited ? ' · бесплатный период' : ' · по 1 credit за каждую'}` : !billing ? 'Создание события' : unlimited ? 'Создание события · бесплатный период' : noCredits ? `Создание события · на балансе ${credits} credits` : `Создание события · спишется 1 credit (останется ${credits - 1})`}
    >
      <form id={FORM_ID} noValidate onSubmit={submit} className={styles.layout}>
        <Card variant="paper" className={styles.main}>
          <h2 className={styles.sectionTitle}>Основное</h2>
          <div className={styles.grid}>
            <Field
              id={`${uid}-title`}
              label="Название"
              value={title}
              onChange={e => setTitle(e.target.value)}
              error={shown.title}
              required
              className={styles.wide}
            />
            <DatePicker
              id={`${uid}-date`}
              label={isSeries ? 'Первая тренировка' : 'Дата'}
              value={date}
              onChange={setDate}
              error={shown.date}
              name="date"
            />
            <div className={styles.pair}>
              <Field id={`${uid}-from`} type="time" label="Начало" icon="clock" value={from} onChange={e => setFrom(e.target.value)} />
              <Field id={`${uid}-to`} type="time" label="Конец" value={to} onChange={e => setTo(e.target.value)} error={shown.to} />
            </div>
            <Select
              id={`${uid}-venue`}
              label="Зал / площадка"
              icon="pin"
              options={venueOptions}
              value={venue}
              onChange={setVenue}
              action={{ label: 'Добавить зал', onSelect: () => setVenueDialog(true) }}
              placeholder="Выберите зал"
              error={shown.venue}
              name="venue"
              className={styles.wide}
            />
            <Select
              id={`${uid}-coach`}
              label="Тренер"
              icon="user"
              options={coachOptions}
              value={coach}
              onChange={setCoach}
              action={{ label: 'Добавить тренера', onSelect: () => setCoachDialog(true) }}
              error={shown.coach}
              name="coach"
              className={styles.wide}
            />
            <TextArea
              id={`${uid}-note`}
              label="Заметка для игроков — необязательно"
              rows={2}
              maxLength={300}
              showCount
              value={note}
              onChange={e => setNote(e.target.value)}
              hint="Увидят все в расписании: что взять, как пройти, формат"
              error={shown.note}
              className={styles.wide}
            />
            <div className={styles.wide}>
              <RecurrenceControls r={recurrence} />
            </div>
          </div>

          <Divider className={styles.divider} />

          {/* Места и стоимость */}
          <h3 className={styles.sectionTitle}>Места и стоимость</h3>
          <div className={styles.stack}>
            <div>
              <Stepper
                label="Количество мест"
                unit={plural(cap, ['место', 'места', 'мест'])}
                value={cap}
                onChange={setCap}
                min={CAPACITY.min}
                max={CAPACITY.max}
              />
              <p className={styles.hint}>Сверх лимита — лист ожидания.</p>
            </div>
            <div>
              <Field
                id={`${uid}-price`}
                label="Цена за место"
                inputMode="decimal"
                value={price}
                onChange={e => setPrice(e.target.value)}
                error={shown.price}
                suffix="BYN"
                required
              />
              <p className={styles.hint}>
                При полном составе соберётся <b className={styles.num}>{byn(priceNum > 0 ? priceNum * cap : 0)}</b>.
                {settings.subsOn ? ' Списание абонемента = 1 сессия.' : null}
              </p>
            </div>
            <div>
              <span id={`${uid}-close`} className={styles.label}>
                Запись закрывается
              </span>
              <div role="radiogroup" aria-labelledby={`${uid}-close`} className={styles.chips}>
                {CLOSE_BEFORE.map(t => (
                  <ChipButton key={t} size="md" role="radio" selected={closeBefore === t} onClick={() => setCloseBefore(t)}>
                    {t}
                  </ChipButton>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.actions}>
            <Button variant="ghost" onClick={cancel}>
              Отмена
            </Button>
            <Button type="submit" icon="check" disabled={create.isPending}>
              {isSeries ? `Создать ${trainings(count)}` : 'Создать'}
            </Button>
          </div>
        </Card>

        {/* Справа: что будет создано */}
        <SeriesPreview r={recurrence} balance={credits} charged={billing ? charged : 0} className={styles.side} />
      </form>

      <VenueDialog open={venueDialog} onClose={() => setVenueDialog(false)} onSaved={v => setVenue(v.id)} />
      <CoachDialog open={coachDialog} onClose={() => setCoachDialog(false)} onSaved={c => setCoach(c.id)} />
    </CabinetPage>
  );
}
