'use client';

import Link from 'next/link';
import { Button, Chip, EmptyState, Field, Icon, RadioCard, Toggle, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { CLUBS_ROUTES, clubRoute, clubUrl } from '../../../clubs/clubs.data';
import { useCabinetOrgs } from '../../org.store';
import { useOrgPrivacy, type JoinMode, type OrgPrivacy } from '../../privacy.store';
import { CABINET_ROUTES } from '../../routes';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import styles from './Tabs.module.css';

const JOIN_OPTIONS: { value: JoinMode; label: string; description: string }[] = [
  {
    value: 'open',
    label: 'Свободный вход',
    description: 'Игрок нажимает «Вступить» на странице группы и сразу может записываться на игры.',
  },
  {
    value: 'approval',
    label: 'По заявке',
    description: 'Игрок отправляет заявку, вы принимаете или отклоняете её в разделе «Игроки» или прямо в боте. Ответ придёт игроку в бот.',
  },
];

/** Доступ и видимость: публичная страница группы, показ в каталоге, режим вступления.
 *  `requestsHref` — куда ведёт «Игроки» → «Заявки» (кабинет или Mini App).
 *  Значения — GET / PATCH /orgs/:id/privacy (privacy.store.ts): каталог /clubs и страница /<slug> читают их же. */
export function AccessTab({ requestsHref = CABINET_ROUTES.members }: { requestsHref?: string } = {}) {
  const toast = useToast();
  // Slug — из GET /me; пока не загрузился, адреса нет и кнопки недоступны
  const slug = useCabinetOrgs().current?.slug;
  const { privacy, error, save } = useOrgPrivacy();

  /** Сохранить на бэкенде; тост — после ответа, ошибка откатывает переключатель. */
  const set = <K extends keyof OrgPrivacy>(key: K, value: OrgPrivacy[K], done: string) =>
    save({ [key]: value }).then(
      () => toast(done),
      e => toast(errorText(e), { tone: 'danger' }),
    );
  const pageHref = slug ? clubRoute(slug) : undefined;

  const copy = () => {
    if (!slug) return;
    navigator.clipboard?.writeText(`https://${clubUrl(slug)}`).catch(() => undefined);
    toast(`Ссылка скопирована: ${clubUrl(slug)}`);
  };

  return (
    <div className={styles.stack}>
      <SettingsCard
        title="Страница группы"
        sub="Публичная страница: расписание, цены, залы и кнопка вступления. Открывается по ссылке всем — и тем, у кого нет Telegram-бота."
      >
        <div className={styles.invite}>
          <Field label="Адрес страницы" value={slug ? clubUrl(slug) : ''} readOnly className={styles.inviteField} />
          <Button variant="ghost" icon="copy" onClick={copy} disabled={!slug}>Копировать</Button>
          <Button variant="ghost" icon="link" href={pageHref} target="_blank" rel="noreferrer" disabled={!slug}>Открыть</Button>
        </div>
      </SettingsCard>

      {privacy ? (
        <>
          <SettingsCard
            title="Каталог групп"
            sub={
              privacy.listed
                ? 'Группа видна в каталоге: игроки находят её по городу.'
                : 'Группа скрыта из каталога. Страница по-прежнему открывается по прямой ссылке и invite-ссылке.'
            }
            aside={<Chip size="sm" tone={privacy.listed ? 'grass' : 'neutral'}>{privacy.listed ? 'в каталоге' : 'скрыта'}</Chip>}
          >
            <Toggle
              className={styles.block}
              label="Показывать группу в каталоге"
              description={`Каталог — volleytime.app${CLUBS_ROUTES.catalog}, город — из профиля организации.`}
              checked={privacy.listed}
              onChange={next => void set('listed', next, next ? 'Группа появилась в каталоге' : 'Группа скрыта из каталога · доступна по ссылке')}
            />
          </SettingsCard>

          <SettingsCard title="Вступление в группу" sub="Как новые игроки попадают в группу со страницы и из каталога.">
            <div role="radiogroup" aria-label="Режим вступления" className={styles.radios}>
              {JOIN_OPTIONS.map(o => (
                <RadioCard
                  key={o.value}
                  value={o.value}
                  label={o.label}
                  description={o.description}
                  checked={privacy.joinMode === o.value}
                  onChange={() => {
                    if (privacy.joinMode === o.value) return;
                    void set('joinMode', o.value, o.value === 'open' ? 'Свободный вход включён' : 'Вступление по заявке включено');
                  }}
                />
              ))}
            </div>
            <p className={styles.note}>
              <Icon name="link" size={14} className={styles.noteIcon} />
              <span>
                Invite-ссылка из бота пускает без заявки в любом режиме — вы сами отправили её игроку.
                {privacy.joinMode === 'approval' ? (
                  <>
                    {' '}Новые заявки — в разделе <Link href={requestsHref} className={styles.link}>«Игроки»</Link>.
                  </>
                ) : null}
              </span>
            </p>
          </SettingsCard>
        </>
      ) : error ? (
        <SettingsCard title="Каталог и вступление">
          <EmptyState size="sm" icon="close" tone="rose" title="Не удалось загрузить настройки" description={errorText(error)} />
        </SettingsCard>
      ) : null}
    </div>
  );
}
