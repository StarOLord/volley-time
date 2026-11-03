'use client';

import { Avatar, Button, Caption, Card, EmptyState, Heading, Icon, Numeral } from '@volley/design-system';
import { OrgAvatar } from '../_components/OrgAvatar/OrgAvatar';
import { ParticleField } from '../_components/ParticleField/ParticleField';
import { Reveal } from '../_components/Reveal/Reveal';
import { CLUBS_ROUTES, br, playersWord, tgLink } from '../clubs/clubs.data';
import type { ClubPageDto } from '../clubs/clubs.api';
import { useClubPage } from '../clubs/clubs.store';
import { PublicShell } from '../clubs/_components/PublicShell/PublicShell';
import { ClubEventRow } from './_components/ClubEventRow/ClubEventRow';
import { JoinPanel } from './_components/JoinPanel/JoinPanel';
import { ReportClub } from './_components/ReportClub/ReportClub';
import styles from '../Landing.module.css';
import cs from './Club.module.css';

/** Публичная страница группы (описание — pages/club.md): шапка с панелью вступления,
 *  расписание, о группе, цены, правила, залы, организатор. Видна всем по прямой ссылке,
 *  даже если организатор скрыл группу из каталога.
 *  demo — пример с лендинга организаторов (/demo): без шапки и каталога, «На главную» ведёт обратно на лендинг,
 *  короткий подвал; данные не перечитываются, вступить нельзя, жалобы нет. */
export function ClubPage({ initial, demo = false }: { initial: ClubPageDto; demo?: boolean }) {
  const { club, membership } = useClubPage(initial, { live: !demo });
  const member = membership === 'member';
  const about = club.about.filter(p => p.trim());

  const stats: [string, string][] = [
    [String(club.players), playersWord(club.players)],
    [String(club.perWeek), 'игр в неделю'],
    ...(club.price !== null ? [[br(club.price), 'разовая игра'] as [string, string]] : []),
    [club.since, 'с какого года'],
  ];

  return (
    <PublicShell
      current={club.privacy.listed ? CLUBS_ROUTES.catalog : undefined}
      nav={!demo}
      footer={demo ? 'short' : 'players'}
      footerNote="Пример страницы группы: данные вымышленные."
    >
      <div className={cs.top}>
        <div className={styles.wrap}>
          {demo ? (
            <Button variant="ghost" size="sm" icon="chevronL" href={CLUBS_ROUTES.organizers}>На главную</Button>
          ) : (
            <Button variant="ghost" size="sm" icon="chevronL" href={CLUBS_ROUTES.catalog}>Все группы</Button>
          )}

          <Card variant="hero" radius="stage" className={cs.hero}>
            <div className={cs.orb} />
            <ParticleField density={9000} />
            <div className={cs.heroInfo}>
              <OrgAvatar org={{ id: club.slug, name: club.name, logo: club.logo }} size="lg" />
              <Caption tone="onHero" className={cs.where}>
                {[club.city, club.district].filter(Boolean).join(' · ')}
              </Caption>
              <Heading as="h1" size="display-2" className={cs.name}>{club.name}</Heading>
              {club.tagline ? <p className={cs.tagline}>{club.tagline}</p> : null}
              <dl className={cs.stats}>
                {stats.map(([value, label]) => (
                  <div key={label}>
                    <dt className={cs.statLabel}>{label}</dt>
                    <dd className={cs.statValue}><Numeral size="5xl">{value}</Numeral></dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className={cs.heroPanel}>
              <JoinPanel club={club} state={membership} demo={demo} />
            </div>
          </Card>
        </div>
      </div>

      <div className={`${styles.wrap} ${cs.body}`}>
        <div className={cs.main}>
          <Reveal as="section" aria-labelledby="schedule">
            <div className={cs.sectionHead}>
              <Heading as="h2" id="schedule" size="title-3">Ближайшие игры</Heading>
              <span className={cs.days}>{club.days}</span>
            </div>
            {club.events.length ? (
              <>
                <ul className={cs.events}>
                  {club.events.map(e => (
                    <ClubEventRow key={e.id} event={e} slug={club.slug} member={member} />
                  ))}
                </ul>
                {!member ? <p className={cs.hint}>Записаться на игру можно после вступления в группу.</p> : null}
              </>
            ) : (
              <Card radius="block" className={cs.empty}>
                <EmptyState
                  icon="calendar"
                  tone="cool"
                  title="Игр пока нет"
                  description="Организатор готовит расписание. Вступите в группу — игры появятся в Mini App, как только он их добавит."
                />
              </Card>
            )}
          </Reveal>

          {/* «О группе» — только когда организатор заполнил описание */}
          {about.length ? (
            <Reveal as="section" aria-labelledby="about" className={cs.block}>
              <Heading as="h2" id="about" size="title-3">О группе</Heading>
              {about.map(p => (
                <p key={p} className={cs.about}>{p}</p>
              ))}
            </Reveal>
          ) : null}
        </div>

        <aside className={cs.aside}>
          <Reveal as={Card} radius="block" className={cs.tile}>
            <Heading as="h2" size="2xl">Цены</Heading>
            <ul className={cs.prices}>
              {club.price !== null ? (
                <li className={cs.price}>
                  <span className={cs.priceName}>Разовая игра</span>
                  <Numeral size="2xl">{br(club.price)}</Numeral>
                </li>
              ) : (
                <li className={cs.price}>
                  <span className={cs.priceName}>Цены появятся вместе с расписанием</span>
                </li>
              )}
              {club.plans.map(p => (
                <li key={p.name} className={cs.price}>
                  <span className={cs.priceName}>
                    Абонемент · {p.name}
                    <span className={cs.priceNote}>{p.note}</span>
                  </span>
                  <Numeral size="2xl">{br(p.price)}</Numeral>
                </li>
              ))}
            </ul>
            <p className={cs.tileNote}>Деньги идут организатору — Volley Time не берёт комиссию.</p>
          </Reveal>

          <Reveal as={Card} index={1} radius="block" className={cs.tile}>
            <Heading as="h2" size="2xl">Правила записи</Heading>
            <ul className={cs.rules}>
              {club.rules.map(r => (
                <li key={r}>
                  <Icon name="check" size={18} strokeWidth={2.4} className={styles.checkGrass} />
                  {r}
                </li>
              ))}
            </ul>
          </Reveal>

          {club.venues.length ? (
            <Reveal as={Card} index={2} radius="block" className={cs.tile}>
              <Heading as="h2" size="2xl">Где играем</Heading>
              <ul className={cs.rules}>
                {club.venues.map(v => (
                  <li key={v.name}>
                    <Icon name="pin" size={18} className={cs.pin} />
                    <span>
                      <span className={cs.venue}>{v.name}</span>
                      <span className={cs.priceNote}>{club.city}, {v.address}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Reveal>
          ) : null}

          {club.organizer ? (
            <Reveal as={Card} index={3} variant="warm" radius="block" className={cs.tile}>
              <Caption>Организатор</Caption>
              <div className={cs.organizer}>
                <Avatar tone={club.organizer.tone} src={club.organizer.photo} size="md">{club.organizer.init}</Avatar>
                <span className={cs.venue}>{club.organizer.name}</span>
              </div>
              {club.organizer.tg ? (
                <Button variant="ghost" icon="send" href={tgLink(club.organizer.tg)} target="_blank" rel="noreferrer" className={cs.write}>
                  Написать в Telegram
                </Button>
              ) : null}
            </Reveal>
          ) : null}

          {demo ? null : <ReportClub slug={club.slug} name={club.name} className={cs.report} />}
        </aside>
      </div>
    </PublicShell>
  );
}
