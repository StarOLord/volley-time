'use client';

import { useRouter } from 'next/navigation';
import { Avatar, Card, Chip, Icon, List, ListRow, Stat, useActionSheet, useConfirm, useToast } from '@volley/design-system';
import { OrgAvatar } from '../../_components/OrgAvatar/OrgAvatar';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { Section } from '../_components/Section/Section';
import { useQueryClient } from '@tanstack/react-query';
import { api, errorText, unwrap } from '../../_lib/api/client';
import { initialsOf, toneOf } from '../../_lib/api/format';
import { useMe } from '../../_lib/api/me';
import { useCabinetOrgs } from '../../cabinet/org.store';
import { useMyBookings, useNotificationSettings, type PlayerGroup } from '../../_lib/api/player';
import { remindersLabel } from '../mini.data';
import { setGroup, useGroup } from '../mini.store';
import { MINI_ROUTES } from '../routes';
import styles from './Profile.module.css';

/** Профиль игрока: имя из Telegram (GET /me), посещения (GET /me/bookings?scope=past), группы, настройки.
 *  Уровень игрока скрыт во всём продукте. Имя и фото — из Telegram, редактирования и выхода нет: вход — сам Telegram. */
export default function ProfilePage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const openSheet = useActionSheet();
  const qc = useQueryClient();
  const me = useMe().data;
  const { group: current, groups } = useGroup();
  const managed = useCabinetOrgs();
  const past = useMyBookings('past').data?.bookings ?? [];
  const reminders = useNotificationSettings().data?.reminders;
  const attended = past.filter(b => b.status === 'attended' || (b.status === 'active' && b.event.status === 'finished')).length;
  const cancelled = past.filter(b => b.status === 'cancelled').length;
  const noShow = past.filter(b => b.status === 'no_show').length;
  const name = me ? [me.user.firstName, me.user.lastName].filter(Boolean).join(' ') : '';
  const ROLE: Record<string, string> = { owner: 'Владелец', organizer: 'Организатор', player: 'Игрок', guest: 'Гость' };

  const groupMenu = (g: PlayerGroup) =>
    openSheet({
      title: g.name,
      sub: ROLE[g.role] ?? g.role,
      items: [
        ...(g.id !== current?.id ? [{ icon: 'check' as const, label: 'Сделать текущей', onSelect: () => setGroup(g.id) }] : []),
        { icon: 'bell', label: 'Напоминания', sub: reminders ? remindersLabel(reminders) : undefined, onSelect: () => router.push(MINI_ROUTES.reminders) },
        'divider',
        {
          icon: 'logout',
          label: 'Покинуть группу',
          tone: 'danger',
          onSelect: async () => {
            const ok = await confirm({ title: 'Покинуть группу?', description: `Записи в «${g.name}» отменятся, абонемент останется у организатора.`, confirmLabel: 'Покинуть', danger: true });
            if (!ok) return;
            try {
              await unwrap(api.DELETE('/api/v1/clubs/{slug}/join', { params: { path: { slug: g.slug } } }));
              await qc.invalidateQueries({ queryKey: ['me'] });
              toast('Вы покинули группу');
            } catch (e) {
              toast(errorText(e), { tone: 'danger' });
            }
          },
        },
      ],
    });

  const language = () =>
    openSheet({
      title: 'Язык',
      items: [
        { label: 'Русский', checked: true },
        { label: 'Беларуская', onSelect: () => toast('Перевод — скоро') },
        { label: 'English', onSelect: () => toast('Перевод — скоро') },
      ],
    });

  return (
    <MiniPage title="Профиль" tabs="player">
      <Card variant="paper" className={styles.me}>
        <Avatar size="lg" tone={me ? toneOf(me.user.id) : 'neutral'} src={me?.user.photoUrl ?? undefined}>
          {initialsOf(name)}
        </Avatar>
        <div className={styles.meText}>
          <span className={styles.name}>{name}</span>
          {me?.user.username ? (
            <span className={styles.handle}>
              <Icon name="tg" size={12} />@{me.user.username}
            </span>
          ) : null}
        </div>
      </Card>

      <div className={styles.stats}>
        <Stat variant="paper" label="тренировок" value={String(attended)} />
        <Stat variant="paper" label="отмен" value={String(cancelled)} />
        <Stat variant="paper" label="пропусков" value={String(noShow)} />
      </div>

      {/* Режим организатора: управляет группой — вход в /mini/org, иначе — создать свою */}
      <Section title="Организатор">
        <List>
          {managed.current ? (
            <ListRow
              lead={<OrgAvatar org={{ id: managed.current.id, name: managed.current.name, logo: managed.current.logoUrl ?? undefined }} size="md" label={false} />}
              title="Управление группой"
              sub={managed.orgs.length > 1 ? `${managed.current.name} и ещё ${managed.orgs.length - 1}` : managed.current.name}
              chevron
              onClick={() => router.push(MINI_ROUTES.org)}
            />
          ) : null}
          <ListRow lead={<Icon name="building" size={16} />} title="Создать свою группу" chevron onClick={() => router.push(MINI_ROUTES.newGroup)} />
        </List>
      </Section>

      <Section title="Мои группы">
        <List>
          {groups.map(g => (
            <ListRow
              key={g.id}
              lead={<OrgAvatar org={{ id: g.id, name: g.name, logo: g.logoUrl ?? undefined }} size="md" label={false} />}
              title={g.name}
              sub={ROLE[g.role] ?? g.role}
              meta={g.id === current?.id ? <Chip tone="mine">Текущая</Chip> : undefined}
              onClick={() => groupMenu(g)}
            />
          ))}
          <ListRow lead={<Icon name="plus" size={16} />} title="Вступить по ссылке" chevron onClick={() => router.push(MINI_ROUTES.join)} />
        </List>
      </Section>

      <Section title="Настройки">
        <List>
          <ListRow lead={<Icon name="calendar" size={16} />} title="Мои записи" sub="предстоящие и прошедшие" chevron onClick={() => router.push(MINI_ROUTES.bookings)} />
          <ListRow lead={<Icon name="bell" size={16} />} title="Напоминания" sub={reminders ? remindersLabel(reminders) : undefined} chevron onClick={() => router.push(MINI_ROUTES.reminders)} />
          <ListRow lead={<Icon name="globe" size={16} />} title="Язык" sub="Русский" chevron onClick={language} />
        </List>
      </Section>
    </MiniPage>
  );
}
