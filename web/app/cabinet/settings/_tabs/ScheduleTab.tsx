'use client';

import { Button, ChipButton, Chip, Icon, Toggle, useToast } from '@volley/design-system';
import { CANCEL_CUTOFFS, useGroupSettings } from '../../cabinet.settings';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import { cx } from '../../../_components/cx';
import styles from './Tabs.module.css';

/** Отмена записи: глобальная политика для всех тренировок. Шаблоны расписания — на странице «События» (вкладка «Шаблоны»). */
export function ScheduleTab() {
  const toast = useToast();
  const [s, set] = useGroupSettings();
  const { cancelAllowed, cancelCutoff } = s;

  return (
    <SettingsCard
      title="Политика отмены записи"
      sub="Действует на все тренировки организации. На уровне отдельной тренировки не настраивается."
      aside={<Chip size="sm">глобально</Chip>}
      footer={
        <Button variant="primary" size="sm" onClick={() => toast('Расписание сохранено')}>
          Сохранить
        </Button>
      }
    >
      <Toggle
        className={styles.block}
        label="Разрешить игрокам отменять запись"
        description="При отмене сессия абонемента возвращается, место уходит листу ожидания."
        checked={cancelAllowed}
        onChange={next => {
          set('cancelAllowed', next);
          toast(next ? 'Отмена записи включена' : 'Отмена записи выключена');
        }}
      />

      <div className={styles.block}>
        <span id="cancel-cutoff-label" className={cx(styles.label, !cancelAllowed && styles.dim)}>
          Крайний срок отмены до начала тренировки
        </span>
        <div role="radiogroup" aria-labelledby="cancel-cutoff-label" aria-disabled={!cancelAllowed || undefined} className={styles.chips}>
          {CANCEL_CUTOFFS.map(t => (
            <ChipButton
              key={t}
              role="radio"
              size="md"
              selected={cancelCutoff === t}
              disabled={!cancelAllowed}
              onClick={() => {
                set('cancelCutoff', t);
                toast(`Отмена — ${t}`);
              }}
            >
              {t}
            </ChipButton>
          ))}
        </div>
        <p className={cx(styles.note, !cancelAllowed && styles.dim)}>
          <Icon name="clock" size={14} className={styles.noteIcon} />
          <span>
            {!cancelAllowed
              ? 'Отмена записи выключена — игроки не смогут отменить запись сами.'
              : cancelCutoff === 'в любое время'
                ? 'Игроки смогут отменять запись вплоть до начала тренировки.'
                : `Позже срока «${cancelCutoff}» до начала отменить запись будет нельзя — место не успеет уйти листу ожидания.`}
          </span>
        </p>
      </div>

    </SettingsCard>
  );
}
