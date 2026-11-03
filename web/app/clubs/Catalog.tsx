'use client';

import { Suspense, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, ChipButton, EmptyState, Field, Heading } from '@volley/design-system';
import { Reveal } from '../_components/Reveal/Reveal';
import { ClubCard } from './_components/ClubCard/ClubCard';
import { PublicShell } from './_components/PublicShell/PublicShell';
import { CLUBS_ROUTES, citiesOf, citiesWord, groupsWord, type Club } from './clubs.data';
import styles from '../Landing.module.css';
import cs from './Clubs.module.css';

/** Ищем без регистра и без «ё»: «могилев» найдёт «Могилёв». */
const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е');

/** Каталог групп: фильтры живут в URL (`?city=&open=1&q=`) — ссылкой можно поделиться,
 *  на неё ведут плитки городов лендинга. Группы — с сервера (page.tsx, GET /api/v1/clubs);
 *  null — API недоступен. */
function CatalogBody({ clubs: all }: { clubs: Club[] | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const clubs = all ?? [];

  const city = params.get('city');
  const openOnly = params.get('open') === '1';
  const q = params.get('q') ?? '';

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const cities = useMemo(() => citiesOf(clubs), [clubs]);
  const shown = clubs.filter(c => {
    if (city && c.city !== city) return false;
    if (openOnly && c.privacy.joinMode !== 'open') return false;
    if (q.trim()) {
      const hay = norm([c.name, c.city, c.district, c.tagline, ...c.venues.map(v => v.name)].join(' '));
      if (!hay.includes(norm(q.trim()))) return false;
    }
    return true;
  });
  const filtered = Boolean(city || openOnly || q);

  return (
    <>
      <section className={cs.head}>
        <div className={styles.wrap}>
          <Reveal className={styles.secHead}>
            <Heading as="h1" size="display-3">Волейбольные<br />группы</Heading>
            <p className={styles.secNote}>
              {clubs.length} {groupsWord(clubs.length)} в {cities.length} {citiesWord(cities.length)}. Выберите город —
              на странице группы видно расписание, цены и как вступить.
            </p>
          </Reveal>

          <Reveal as={Card} index={1} radius="block" className={cs.filters}>
            <Field
              icon="search"
              placeholder="Название группы, район или зал"
              aria-label="Поиск группы"
              value={q}
              onChange={e => setParam('q', e.target.value || null)}
            />
            <div className={cs.filterRow} role="group" aria-label="Город и вход">
              <ChipButton size="md" selected={!city} count={clubs.length} onClick={() => setParam('city', null)}>
                Все города
              </ChipButton>
              {cities.map(c => (
                <ChipButton key={c.city} size="md" selected={city === c.city} count={c.count} onClick={() => setParam('city', city === c.city ? null : c.city)}>
                  {c.city}
                </ChipButton>
              ))}
              <span className={cs.sep} aria-hidden />
              <ChipButton size="md" icon="check" selected={openOnly} onClick={() => setParam('open', openOnly ? null : '1')}>
                Только свободный вход
              </ChipButton>
            </div>
          </Reveal>
        </div>
      </section>

      <section className={cs.results}>
        <div className={styles.wrap}>
          <p className={cs.count} aria-live="polite">
            {filtered ? `Найдено: ${shown.length} ${groupsWord(shown.length)}` : `Все группы · ${shown.length}`}
          </p>
          {all === null ? (
            <Card radius="block" className={cs.empty}>
              <EmptyState
                icon="search"
                tone="rose"
                title="Каталог не загрузился"
                description="Сервер не ответил. Обновите страницу через минуту."
                actions={<Button variant="ink" onClick={() => router.refresh()}>Обновить</Button>}
              />
            </Card>
          ) : shown.length ? (
            <div className={cs.grid}>
              {shown.map((c, i) => (
                <Reveal key={c.slug} index={i % 3}>
                  <ClubCard club={c} />
                </Reveal>
              ))}
            </div>
          ) : (
            <Card radius="block" className={cs.empty}>
              <EmptyState
                icon="search"
                tone="flame"
                title="Таких групп пока нет"
                description="Попробуйте другой город или сбросьте фильтры. Закрытые группы в каталоге не показываются — их открывают по ссылке организатора."
                actions={<Button variant="ink" onClick={() => router.replace(pathname, { scroll: false })}>Сбросить фильтры</Button>}
              />
            </Card>
          )}

          <div className={cs.more}>
            <Reveal as={Card} index={0} radius="block" className={cs.moreTile}>
              <Heading as="h2" size="title-3">Не нашли свою группу?</Heading>
              <p className={cs.moreText}>
                Организатор мог скрыть её из каталога. Такая группа открывается только по прямой ссылке — попросите её у
                организатора или у друзей из группы.
              </p>
            </Reveal>
            <Reveal as={Card} index={1} variant="night" radius="block" className={cs.moreTile}>
              <Heading as="h2" size="title-3">Ведёте группу?</Heading>
              <p className={cs.moreTextOnNight}>
                Создайте группу в Volley Time — у неё появится своя страница, и новые игроки найдут вас в каталоге.
              </p>
              <Button variant="accent" icon="arrowR" href={CLUBS_ROUTES.organizers} className={cs.moreCta}>Для организаторов</Button>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}

export function Catalog({ clubs }: { clubs: Club[] | null }) {
  return (
    <PublicShell current={CLUBS_ROUTES.catalog}>
      <Suspense fallback={null}>
        <CatalogBody clubs={clubs} />
      </Suspense>
    </PublicShell>
  );
}
