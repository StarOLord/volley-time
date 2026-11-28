'use client';

import { useRouter } from 'next/navigation';
import { Icon, List, ListRow, useActionSheet, useToast } from '@volley/design-system';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { Section } from '../_components/Section/Section';
import { initialsOf, toneOf } from '../../_lib/api/format';
import { useMe } from '../../_lib/api/me';
import { useNotificationSettings } from '../../_lib/api/player';
import { remindersLabel } from '../mini.data';
import { MINI_ROUTES } from '../routes';
import { ProfileCard } from './_components/ProfileCard/ProfileCard';

/** Профиль игрока (25.11.2026): карточка из Telegram (GET /me) и настройки — значение справа, как в iOS / Telegram.
 *  Группы, режим организатора и «Мои записи» — не здесь: шторка групп на главной.
 *  Уровень игрока скрыт во всём продукте. Имя и фото — из Telegram, редактирования и выхода нет: вход — сам Telegram. */
export default function ProfilePage() {
  const router = useRouter();
  const toast = useToast();
  const openSheet = useActionSheet();
  const me = useMe().data;
  const reminders = useNotificationSettings().data?.reminders;
  const name = me ? [me.user.firstName, me.user.lastName].filter(Boolean).join(' ') : '';

  const language = () =>
    openSheet({
      title: 'Язык',
      cancelLabel: 'Закрыть',
      items: [
        // Как в Telegram: название на самом языке, под ним — по-русски; перевода пока нет — «скоро»
        { label: 'Русский', description: 'Русский', checked: true },
        { label: 'Беларуская', description: 'Белорусский · скоро', onSelect: () => toast('Перевод — скоро') },
        { label: 'English', description: 'Английский · скоро', onSelect: () => toast('Перевод — скоро') },
      ],
    });

  return (
    <MiniPage tabs="player">
      <ProfileCard
        name={name}
        initials={initialsOf(name)}
        tone={me ? toneOf(me.user.id) : 'neutral'}
        photo={me?.user.photoUrl ?? undefined}
        username={me?.user.username ?? undefined}
      />

      <Section title="Настройки">
        <List>
          <ListRow lead={<Icon name="bell" size={16} />} title="Напоминания" value={reminders ? remindersLabel(reminders) : undefined} chevron onClick={() => router.push(MINI_ROUTES.reminders)} />
          <ListRow lead={<Icon name="globe" size={16} />} title="Язык" value="Русский" chevron onClick={language} />
        </List>
      </Section>
    </MiniPage>
  );
}
