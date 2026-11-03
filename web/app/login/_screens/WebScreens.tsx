'use client';

import { useId, type FormEvent } from 'react';
import { Button, Card, Field, Icon, Notice, ToneIcon } from '@volley/design-system';
import { cx } from '../../_components/cx';
import { PUBLIC_HOST } from '../../_lib/site';
import { AuthShell } from '../_components/AuthShell/AuthShell';
import { AuthTitle } from '../_components/AuthTitle/AuthTitle';
import { OrgAvatar } from '../../_components/OrgAvatar/OrgAvatar';
import { OptionCard } from '../_components/OptionCard/OptionCard';
import { OrDivider } from '../_components/OrDivider/OrDivider';
import { Spinner } from '../_components/Spinner/Spinner';
import { NAME_MAX, NEW_ORG_DEFAULTS, previewSlug, type NewOrgErrors, type NewOrganization } from '../../cabinet/organizations/organizations.data';
import { AUTH_LINKS, type BlockedInfo, type Org, type PlayingGroup } from '../login.data';
import styles from './Screens.module.css';

/* Экраны входа в веб-кабинет (7 состояний: вход, проверка, выбор организации, новичок, игрок,
   новая организация, заблокировано).
   Экраны только рисуют состояние и зовут колбэки; переходы — в LoginFlow.
   illustration — копия для доски состояний: без h1, кнопки не реагируют. */

interface Common {
  illustration?: boolean;
}

const titleTag = (illustration?: boolean) => (illustration ? 'div' : 'h1');

/* ---------- 01 · Вход ---------- */

interface StartProps extends Common {
  onTelegram?: () => void;
  pending?: boolean;
  /** Что не так с последней попыткой входа. */
  error?: string | null;
  /** Локальный вход без Telegram (NEXT_PUBLIC_DEV_LOGIN_TG_ID): поле Telegram id. undefined — поля нет. */
  devTgId?: string;
  onDevTgIdChange?: (v: string) => void;
}

/** Вход только через Telegram (решение продукта, pages/login.md): email и одноразовых кодов нет. */
export function WebStart({ onTelegram, pending, error, devTgId, onDevTgIdChange, illustration }: StartProps) {
  return (
    <AuthShell logoHref={AUTH_LINKS.home} illustration={illustration}>
      <AuthTitle as={titleTag(illustration)} title="Кабинет организатора" />
      {error ? (
        <Notice tone="rose" icon="close" className={styles.notice} title="Не получилось войти">
          {error}
        </Notice>
      ) : null}
      {devTgId !== undefined && !illustration ? (
        <Field
          label="Telegram id · локальный вход"
          inputMode="numeric"
          value={devTgId}
          onChange={e => onDevTgIdChange?.(e.target.value)}
          className={styles.mt10}
        />
      ) : null}
      <div className={styles.tgBlock}>
        <Button variant="telegram" size="lg" fullWidth icon="tg" onClick={onTelegram} disabled={pending} decorative={illustration}>
          {pending ? 'Открываем Telegram…' : 'Войти через Telegram'}
        </Button>
      </div>
    </AuthShell>
  );
}

/* ---------- 04 · Проверка входа ---------- */

export interface LoadingStep {
  label: string;
  done: boolean;
}

export function WebLoading({ steps, illustration }: Common & { steps: LoadingStep[] }) {
  return (
    <AuthShell logoHref={AUTH_LINKS.home} illustration={illustration}>
      <AuthTitle
        as={titleTag(illustration)}
        title="Проверяем вход"
        sub="Секунду — Telegram подтвердил вход, подтягиваем ваши организации."
      />
      <ul className={styles.steps} role="status">
        {steps.map(s => (
          <li key={s.label} className={cx(styles.step, s.done && styles.stepDone)}>
            {s.done ? <Icon name="check" size={14} strokeWidth={2.4} className={styles.checkGrass} /> : <Spinner size="sm" tone="mute" />}
            {s.label}
          </li>
        ))}
      </ul>
    </AuthShell>
  );
}

/* ---------- 05 · Выбор организации ---------- */

export function WebOrgPick({ orgs, onPick, illustration }: Common & { orgs: Org[]; onPick?: (org: Org) => void }) {
  return (
    <AuthShell logoHref={AUTH_LINKS.home} illustration={illustration}>
      <AuthTitle
        as={titleTag(illustration)}
        title="Выберите организацию"
        sub="Вы состоите в нескольких. Можно переключаться в любой момент."
      />
      <div className={styles.list}>
        {orgs.map(o => (
          <OptionCard
            key={o.id}
            lead={<OrgAvatar org={o} size="md" label={false} />}
            title={o.name}
            sub={o.role}
            variant="tone"
            onClick={() => onPick?.(o)}
            decorative={illustration}
          />
        ))}
      </div>
      <OrDivider />
      <Button variant="ghost" fullWidth icon="plus" href={illustration ? undefined : AUTH_LINKS.createOrg} decorative={illustration}>
        Создать новую организацию
      </Button>
    </AuthShell>
  );
}

/* ---------- 06 · Добро пожаловать: новичок ---------- */

/** Ни своих организаций, ни групп: человек ещё не выбрал роль — спрашиваем, а не отказываем. */
export function WebWelcome({ onCreateOrg, onSwitchAccount, illustration }: Common & { onCreateOrg?: () => void; onSwitchAccount?: () => void }) {
  return (
    <AuthShell logoHref={AUTH_LINKS.home} illustration={illustration}>
      <AuthTitle as={titleTag(illustration)} title="Добро пожаловать" sub="Вы вошли через Telegram. С чего начнём?" />
      <div className={styles.list}>
        <OptionCard
          lead={<ToneIcon icon="building" tone="flame" size="xs" />}
          title="Организовать группу"
          sub="Расписание, запись и оплаты — в кабинете"
          variant="tone"
          onClick={onCreateOrg}
          decorative={illustration}
        />
        <OptionCard
          lead={<ToneIcon icon="ball" tone="grass" size="xs" />}
          title="Найти, где поиграть"
          sub="Каталог групп, запись — в Mini App"
          variant="tone"
          href={AUTH_LINKS.players}
          decorative={illustration}
        />
      </div>
      <Button variant="ghost" fullWidth className={styles.mt12} onClick={onSwitchAccount} decorative={illustration}>
        Войти другим аккаунтом
      </Button>
    </AuthShell>
  );
}

/* ---------- 07 · Ваши группы: игрок ---------- */

/** Сколько групп показать списком; остальные — строкой «и ещё N». */
const GROUPS_SHOWN = 3;

/** Игрок без своей организации: его группы и Mini App; стать организатором — второстепенно. */
export function WebPlayer({
  groups,
  onCreateOrg,
  onSwitchAccount,
  illustration,
}: Common & { groups: PlayingGroup[]; onCreateOrg?: () => void; onSwitchAccount?: () => void }) {
  const rest = groups.length - GROUPS_SHOWN;
  return (
    <AuthShell logoHref={AUTH_LINKS.home} illustration={illustration}>
      <AuthTitle
        as={titleTag(illustration)}
        title="Ваши группы"
        sub="Вы играете в Volley Time. Записываться на игры удобнее в Mini App — прямо в Telegram."
      />
      <div className={styles.list}>
        {groups.slice(0, GROUPS_SHOWN).map(g => (
          <OptionCard
            key={g.id}
            lead={<OrgAvatar org={g} size="md" label={false} />}
            title={g.name}
            sub="Игрок · страница группы"
            variant="tone"
            href={`/${g.slug}`}
            decorative={illustration}
          />
        ))}
      </div>
      {rest > 0 ? <p className={styles.more}>и ещё {rest} — все в Mini App</p> : null}
      <Button variant="telegram" size="lg" fullWidth icon="tg" className={styles.mt12} href={illustration ? undefined : AUTH_LINKS.bot} decorative={illustration}>
        Открыть Mini App
      </Button>
      <OrDivider />
      <Button variant="ghost" fullWidth icon="plus" onClick={onCreateOrg} decorative={illustration}>
        Создать свою организацию
      </Button>
      <Button variant="ghost" fullWidth className={styles.mt8} onClick={onSwitchAccount} decorative={illustration}>
        Войти другим аккаунтом
      </Button>
    </AuthShell>
  );
}

/* ---------- 08 · Новая организация ---------- */

interface CreateOrgProps extends Common {
  form?: NewOrganization;
  onChange?: <K extends keyof NewOrganization>(key: K, value: NewOrganization[K]) => void;
  errors?: NewOrgErrors;
  /** Ошибка запроса (не поля). */
  error?: string | null;
  pending?: boolean;
  /** Отправка; вернула поле с ошибкой — на него переходит фокус. */
  onSubmit?: () => Promise<keyof NewOrgErrors | undefined> | keyof NewOrgErrors | undefined;
  /** Пришёл с экрана выбора — «Назад»; пришёл с лендинга организатора — «Войти другим аккаунтом». */
  onBack?: () => void;
  onSwitchAccount?: () => void;
}

/** Первая организация — в карточке входа: кабинет без организации не открывается. Описание, логотип и
 *  остальное — потом, в «Настройках» кабинета. */
export function WebCreateOrg({
  form = NEW_ORG_DEFAULTS,
  onChange,
  errors = {},
  error,
  pending,
  onSubmit,
  onBack,
  onSwitchAccount,
  illustration,
}: CreateOrgProps) {
  const uid = useId();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const invalid = await onSubmit?.();
    if (invalid) document.getElementById(`${uid}-${invalid}`)?.focus();
  };
  return (
    <AuthShell logoHref={AUTH_LINKS.home} illustration={illustration}>
      <AuthTitle
        as={titleTag(illustration)}
        title="Новая организация"
        sub="Группа, куда вы будете собирать игроков. Вы станете её владельцем."
      />
      {error ? (
        <Notice tone="rose" icon="close" className={styles.notice} title="Не получилось создать">
          {error}
        </Notice>
      ) : null}
      <form noValidate onSubmit={submit} className={styles.form}>
        <Field
          id={`${uid}-name`}
          label="Название"
          placeholder="Как группу увидят игроки"
          value={form.name}
          maxLength={NAME_MAX}
          onChange={e => onChange?.('name', e.target.value)}
          error={errors.name}
          required
        />
        <Field
          label="Ссылка на группу"
          prefix={`${PUBLIC_HOST}/`}
          placeholder="появится после названия"
          value={previewSlug(form.name)}
          readOnly
          tabIndex={-1}
        />
        <Field
          id={`${uid}-city`}
          label="Город"
          placeholder="Город"
          value={form.city}
          onChange={e => onChange?.('city', e.target.value)}
          error={errors.city}
          required
        />
        <Button type="submit" size="lg" fullWidth icon="check" disabled={pending} className={styles.mt8} decorative={illustration}>
          {pending ? 'Создаём…' : 'Создать организацию'}
        </Button>
      </form>
      <Button variant="ghost" fullWidth className={styles.mt8} onClick={onBack ?? onSwitchAccount} decorative={illustration}>
        {onBack ? 'Назад' : 'Войти другим аккаунтом'}
      </Button>
    </AuthShell>
  );
}

/* ---------- 09 · Заблокировано ---------- */

export function WebBlocked({ info, illustration }: Common & { info: BlockedInfo }) {
  return (
    <AuthShell logoHref={AUTH_LINKS.home} illustration={illustration}>
      <AuthTitle as={titleTag(illustration)} title="Доступ приостановлен" />
      <Notice tone="rose" icon="logout" className={styles.notice} title="Организация заблокирована">
        Обратитесь в поддержку платформы — расскажем причину и что делать.
      </Notice>
      <Card className={styles.factsCard}>
        <dl className={styles.facts}>
          <dt>Организация</dt>
          <dd className={styles.strong}>{info.org}</dd>
          <dt>Дата</dt>
          <dd className={styles.num}>{info.date}</dd>
          {info.reason ? (
            <>
              <dt>Причина</dt>
              <dd>{info.reason}</dd>
            </>
          ) : null}
        </dl>
      </Card>
      <Button
        variant="ink"
        size="lg"
        fullWidth
        icon="tg"
        className={styles.mt12}
        href={illustration ? undefined : AUTH_LINKS.supportBlocked}
        decorative={illustration}
      >
        Написать в поддержку
      </Button>
    </AuthShell>
  );
}
