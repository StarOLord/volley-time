'use client';

import { Chip, Icon, Stepper, Toggle, useToast } from '@volley/design-system';
import { useGroupSettings } from '../../cabinet.settings';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import styles from './Tabs.module.css';

/** Записи и оплата: абонементы (вкл/выкл раздела) и мест на игрока. Цена события — всегда фиксированная за место. */
export function BookingTab() {
  const toast = useToast();
  const [s, set] = useGroupSettings();
  const { subsOn, maxSeats } = s;

  return (
    <div className={styles.stack}>
      <SettingsCard
        title="Абонементы"
        sub={
          subsOn
            ? 'Включены: игроки покупают планы и списывают сессии при записи. Раздел «Абонементы» виден в кабинете и в Mini App.'
            : 'Выключены: игроки платят за каждое посещение. Раздел «Абонементы» скрыт и в кабинете, и в Mini App.'
        }
        aside={<Chip size="sm">опционально</Chip>}
      >
        <Toggle
          className={styles.block}
          label="Включить абонементы в группе"
          description="Появятся планы, покупка и списание сессий при записи."
          checked={subsOn}
          onChange={next => {
            set('subsOn', next);
            toast(next ? 'Абонементы включены' : 'Абонементы выключены · раздел скрыт');
          }}
        />
        {!subsOn ? (
          <p className={styles.note}>
            <Icon name="bell" size={14} className={styles.noteIcon} />
            <span>Выключение не трогает уже купленные абонементы — они доживут свой срок, новые продаваться не будут.</span>
          </p>
        ) : null}
      </SettingsCard>

      <SettingsCard title="Мест на одного игрока" sub="Сколько мест игрок может занять одной записью — например, привести друзей.">
        <div className={styles.seats}>
          <Stepper
            value={maxSeats}
            onChange={v => set('maxSeats', v)}
            min={1}
            max={10}
            aria-label="Мест на одного игрока"
          />
          <p className={styles.seatsText}>
            {maxSeats === 1 ? (
              'Только своё место — приводить гостей нельзя.'
            ) : (
              <>
                Игрок займёт до <b>{maxSeats}</b> мест: своё и ещё {maxSeats - 1}. Оплата считается за каждое.
              </>
            )}
          </p>
        </div>
      </SettingsCard>

    </div>
  );
}
