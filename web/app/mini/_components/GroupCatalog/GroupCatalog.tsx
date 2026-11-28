'use client';

import { useEffect, useState } from 'react';
import { Button, Card, Chip, EmptyState, List, ListRow, Select, useActionSheet, useToast } from '@volley/design-system';
import { OrgAvatar } from '../../../_components/OrgAvatar/OrgAvatar';
import { errorText } from '../../../_lib/api/client';
import { useCatalogCities, useCatalogClubs, useJoinClub, usePlayerGroups, type CatalogClub } from '../../../_lib/api/player';
import { JOIN_LABEL } from '../../../clubs/clubs.data';
import { openExternal } from '../../_lib/telegram';
import { plural } from '../../mini.data';
import { setGroup } from '../../mini.store';
import { Section } from '../Section/Section';
import styles from './GroupCatalog.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

const CITY_KEY = 'vt-mini-city';

/** Ближайшая игра «ср 22 окт, 20:00» — в часовом поясе группы; игр нет — null. */
function nextLabel(c: CatalogClub) {
  if (!c.nextEvent) return null;
  const d = new Date(c.nextEvent.startsAt);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleString('ru-RU', { ...o, timeZone: c.timezone }).replace('.', '');
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric', month: 'short' })}, ${part({ hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

/** Каталог групп города для игрока без группы (GET /clubs?city): город — выбор игрока, запоминается в браузере;
 *  по умолчанию — город, где больше всего групп. Нажатие — шторка «Вступить» / «Подать заявку» (POST /clubs/:slug/join). */
export function GroupCatalog() {
  const toast = useToast();
  const openSheet = useActionSheet();
  const cities = useCatalogCities();
  const { requested } = usePlayerGroups();
  const join = useJoinClub();

  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    try {
      setSaved(window.localStorage.getItem(CITY_KEY));
    } catch {
      /* хранилище недоступно — город по умолчанию */
    }
  }, []);
  const list = cities.data ?? [];
  const city = list.find(c => c.city === saved)?.city ?? list[0]?.city;
  const clubs = useCatalogClubs(city);

  const pickCity = (v: string) => {
    setSaved(v);
    try {
      window.localStorage.setItem(CITY_KEY, v);
    } catch {
      /* не запомнится — выбор действует до перезагрузки */
    }
  };

  const doJoin = (c: CatalogClub) =>
    join.mutate(c.slug, {
      onSuccess: r => {
        if (r.status === 'active') {
          setGroup(r.orgId);
          toast(r.already ? `Вы уже в «${r.name}»` : `Добро пожаловать в «${r.name}»!`);
        } else toast(`Заявка в «${r.name}» отправлена — организатор рассмотрит её`);
      },
      onError: e => toast(errorText(e), { tone: 'danger' }),
    });

  const open = (c: CatalogClub) =>
    openSheet({
      title: c.name,
      sub: c.tagline || undefined,
      items: [
        requested.has(c.slug)
          ? { icon: 'clock' as const, label: 'Заявка отправлена', sub: 'ждёт организатора' }
          : { icon: 'plus' as const, label: c.joinMode === 'open' ? 'Вступить в группу' : 'Подать заявку', onSelect: () => doJoin(c) },
        { icon: 'globe' as const, label: 'Страница группы', onSelect: () => openExternal(`${window.location.origin}/${c.slug}`) },
      ],
    });

  // Каталог пуст или недоступен — остаётся карточка «Вы пока не в группе» (ссылка-приглашение открывает Mini App сама)
  if (cities.error || (cities.data && !list.length)) return null;
  if (!city) return null;

  return (
    <Section
      title="Группы в городе"
      aside={
        <Select
          size="sm"
          icon="pin"
          aria-label="Город"
          value={city}
          onChange={pickCity}
          options={list.map(c => ({ value: c.city, label: c.city, sub: `${c.count} ${plural(c.count, ['группа', 'группы', 'групп'])}` }))}
        />
      }
    >
      {clubs.error && !clubs.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            size="sm"
            icon="users"
            tone="rose"
            title="Не удалось загрузить группы"
            description={errorText(clubs.error)}
            actions={<Button size="sm" onClick={() => void clubs.refetch()}>Повторить</Button>}
          />
        </Card>
      ) : !clubs.data ? (
        <ListSkeleton rows={4} label="Загружаем группы" />
      ) : !clubs.data.length ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="users" title={`В городе ${city} групп пока нет`} description="Выберите другой город или попросите у организатора ссылку-приглашение." />
        </Card>
      ) : (
        <List>
          {clubs.data.map(c => (
            <ListRow
              key={c.slug}
              lead={<OrgAvatar org={{ id: c.slug, name: c.name, logo: c.logoUrl ?? undefined }} size="md" label={false} />}
              title={c.name}
              sub={[c.district, `${c.players} ${plural(c.players, ['игрок', 'игрока', 'игроков'])}`, nextLabel(c)].filter(Boolean).join(' · ')}
              meta={
                requested.has(c.slug) ? (
                  <Chip tone="amber">Заявка</Chip>
                ) : (
                  <Chip tone={c.joinMode === 'open' ? 'grass' : 'state'}>{c.joinMode === 'open' ? 'Открыта' : JOIN_LABEL.approval}</Chip>
                )
              }
              onClick={() => open(c)}
            />
          ))}
        </List>
      )}
    </Section>
  );
}
