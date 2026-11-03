'use client';

import { Button, Card, Chip, EmptyState, Menu, useToast } from '@volley/design-system';
import { SettingsList, SettingsRow } from '../../../settings/_components/SettingsRow/SettingsRow';
import { useOrgData } from '../../../org.data';
import styles from './ScheduleTemplates.module.css';

/** Шаблоны расписания: регулярные слоты, по которым события создаются на неделю вперёд.
 *  Вкладка «Шаблоны» на странице «События» (раньше — в настройках). */
export function ScheduleTemplates() {
  const toast = useToast();
  const { scheduleSlots } = useOrgData();
  return (
    <Card variant="paper" as="section" className={styles.card} aria-labelledby="schedule-templates">
      <div className={styles.head}>
        <div>
          <h2 id="schedule-templates" className={styles.title}>
            Шаблоны расписания
          </h2>
          <p className={styles.sub}>Регулярные слоты — события создаются автоматически на неделю вперёд.</p>
        </div>
        <Button variant="ghost" size="sm" icon="plus" onClick={() => toast('Добавление слота')}>
          Добавить слот
        </Button>
      </div>
      {scheduleSlots.length === 0 ? (
        <EmptyState
          size="sm"
          titleAs="h3"
          icon="calendar"
          tone="bone"
          title="Слотов пока нет"
          description="Добавьте день и время регулярной тренировки — события будут создаваться сами."
          className={styles.list}
        />
      ) : (
        <SettingsList gap="sm" className={styles.list}>
          {scheduleSlots.map(slot => (
            <SettingsRow
              key={slot.id}
              tone="filled"
              compact
              lead={
                <>
                  <Chip tone="solid" size="sm">
                    {slot.day}
                  </Chip>
                  <span className={styles.time}>{slot.time}</span>
                </>
              }
              title={
                <span>
                  {slot.name} · <span className={styles.venue}>{slot.venue}</span>
                </span>
              }
              trail={
                <Menu
                  label={`Действия со слотом ${slot.day} ${slot.time}`}
                  items={[
                    { icon: 'edit', label: 'Изменить', onSelect: () => toast('Изменение слота') },
                    { icon: 'trash', tone: 'danger', label: 'Удалить слот', onSelect: () => toast('Слот удалён') },
                  ]}
                />
              }
            />
          ))}
        </SettingsList>
      )}
    </Card>
  );
}
