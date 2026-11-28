import { Card, Notice, RadioCard, Toggle } from '@volley/design-system';
import type { ReminderLead } from '../../../../../_lib/api/player';
import { Section } from '../../../../_components/Section/Section';
import styles from './RemindersView.module.css';

const LEADS: { value: ReminderLead; label: string; description: string }[] = [
  { value: '2h', label: 'За 2 часа', description: 'Успеете собраться и спокойно доехать' },
  { value: '1h', label: 'За час', description: 'Если площадка рядом с домом или работой' },
];

export interface RemindersViewProps {
  /** Напоминание в бот включено (по умолчанию — да, за 2 часа). */
  on: boolean;
  /** За сколько до начала. */
  lead: ReminderLead;
  /** Бот заблокирован — на экране только предупреждение: настройки ни на что не влияют, пока бот не разблокирован. */
  botBlocked?: boolean;
  onToggle: (on: boolean) => void;
  onLead: (lead: ReminderLead) => void;
}

/** Экран «Напоминания» (25.11.2026): подпись секции, тумблер с пояснением, выбор времени — только пока тумблер включён. */
export function RemindersView({ on, lead, botBlocked, onToggle, onLead }: RemindersViewProps) {
  if (botBlocked) {
    return (
      <Notice tone="amber" icon="tg" title="Бот заблокирован" className={styles.first}>
        Напоминания не дойдут, пока бот Volley Time в Telegram заблокирован. Разблокируйте его в чате с ботом.
      </Notice>
    );
  }

  return (
    <>
      <Section title="Напоминания в Telegram" className={styles.first}>
        <Card variant="paper" inset>
          <Toggle
            label="Напоминать о записи"
            description={
              on
                ? 'Бот напишет перед игрой, на которую вы записаны. В сообщении можно подтвердить участие или освободить место.'
                : 'Напоминание будет только в уведомлениях приложения'
            }
            checked={on}
            onChange={onToggle}
          />
        </Card>
      </Section>

      {on ? (
        <Section title="Когда напомнить">
          <Card variant="paper" inset>
            <div role="radiogroup" aria-label="Когда напомнить" className={styles.group}>
              {LEADS.map(l => (
                <RadioCard
                  key={l.value}
                  value={l.value}
                  label={l.label}
                  description={l.description}
                  checked={lead === l.value}
                  onChange={() => onLead(l.value)}
                />
              ))}
            </div>
          </Card>
        </Section>
      ) : null}
    </>
  );
}
