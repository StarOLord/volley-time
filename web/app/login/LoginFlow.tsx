'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { errorText, fieldErrors, isApiError } from '../_lib/api/client';
import { ME_KEY } from '../_lib/api/me';
import {
  AUTH_LINKS,
  DEV_LOGIN_TG_ID,
  LoginError,
  completeTelegramLogin,
  createOrganization,
  loadAuthResult,
  preloadTelegramWidget,
  signIn,
  signInRedirect,
  signOut,
  takeRedirectAuth,
  type AuthResult,
  type WidgetUser,
  type BlockedInfo,
  type LoginIntent,
  type LoginState,
  type Org,
  type PlayingGroup,
} from './login.data';
import {
  NEW_ORG_DEFAULTS,
  detectTimezone,
  validateNewOrg,
  type NewOrgErrors,
  type NewOrganization,
} from '../cabinet/organizations/organizations.data';
import { WebBlocked, WebCreateOrg, WebLoading, WebOrgPick, WebPlayer, WebStart, WebWelcome, type LoadingStep } from './_screens/WebScreens';
import styles from './Login.module.css';

const TG_STEPS = ['Telegram подтвердил вход', 'Аккаунт найден', 'Загрузка организаций'];
/** Пауза между шагами проверки — чтобы список шагов читался, а не мигал. */
const STEP_MS = 350;

/** Поля новой организации, которые проверяются, — в порядке на экране. */
const ORG_FIELDS = ['name', 'city'] as const;
type OrgField = (typeof ORG_FIELDS)[number];

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Вход, который Telegram вернул в адресе (#tgAuthResult): разбирается и отправляется один раз на загрузку
 *  страницы — StrictMode запускает эффект дважды, второй запуск ждёт тот же запрос. */
let redirect: { user: WidgetUser | null; login?: Promise<void> } | null = null;
function redirectLogin(): Promise<void> | null {
  redirect ??= { user: takeRedirectAuth() };
  const { user } = redirect;
  if (!user) return null;
  return (redirect.login ??= completeTelegramLogin(user).finally(() => void (redirect = { user: null })));
}

/** Окно Telegram закрылось без результата, хотя вход в Telegram мог быть подтверждён (Safari режет
 *  сторонние cookie oauth.telegram.org). Следующее нажатие — вход в этой вкладке, без окна. */
const NO_RESULT =
  'Telegram не передал подтверждение на эту страницу — так бывает в Safari. Нажмите «Войти через Telegram» ещё раз: вход откроется в этой вкладке.';

/** Вход в веб-кабинет через Telegram. `next` — куда вернуть после входа (страница группы, раздел кабинета);
 *  `intent` — зачем пришёл: organizer (CTA лендинга) без своей организации сразу попадает в её создание. */
export function LoginFlow({ next, intent }: { next?: string; intent?: LoginIntent }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<LoginState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devTgId, setDevTgId] = useState(DEV_LOGIN_TG_ID);
  const [steps, setSteps] = useState<LoadingStep[]>(TG_STEPS.map(label => ({ label, done: false })));
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [blocked, setBlocked] = useState<BlockedInfo | null>(null);
  const [groups, setGroups] = useState<PlayingGroup[]>([]);
  /** Откуда открыли «Новую организацию»: welcome / player — есть «Назад»; null — пришёл организатором с лендинга. */
  const [createFrom, setCreateFrom] = useState<'welcome' | 'player' | null>(null);
  const [orgForm, setOrgForm] = useState<NewOrganization>(NEW_ORG_DEFAULTS);
  const [orgSubmitted, setOrgSubmitted] = useState(false);
  /** Ошибки полей из ответа 422 — до правки этого поля. */
  const [orgServerErrors, setOrgServerErrors] = useState<NewOrgErrors>({});
  /** Окно Telegram уже подвело — следующий вход полным переходом (signInRedirect). */
  const [redirectNext, setRedirectNext] = useState(false);

  // Отменяет «шаги проверки», если человек ушёл со страницы.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // StrictMode монтирует эффект дважды
    return () => void (alive.current = false);
  }, []);

  // Переход между экранами — фокус на заголовок нового экрана (для клавиатуры и скринридера).
  useEffect(() => {
    if (state) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }, [state]);

  const finish = useCallback(
    (result: AuthResult) => {
      // Игрок пришёл со страницы группы — возвращаем туда, кабинет ему не нужен.
      if (next && !next.startsWith(AUTH_LINKS.cabinet)) return void window.location.assign(next);
      if (result.kind === 'newcomer' || result.kind === 'player') {
        if (result.kind === 'player') setGroups(result.groups);
        // Пришёл с лендинга «Создать группу» — не спрашиваем, кто он, сразу создание организации.
        if (intent === 'organizer') return setState('create-org');
        return setState(result.kind === 'player' ? 'player' : 'welcome');
      }
      if (result.kind === 'blocked') {
        setBlocked(result.info);
        return setState('blocked');
      }
      if (result.orgs.length === 1) return enterCabinet(result.orgs[0], next);
      setOrgs(result.orgs);
      setState('org');
    },
    [next, intent],
  );

  // Telegram вернул вход в адресе (#tgAuthResult) — завершаем его; иначе сессия уже есть — сразу итог, без кнопки входа.
  useEffect(() => {
    preloadTelegramWidget();
    const login = redirectLogin();
    if (login) {
      setSteps(TG_STEPS.map((label, i) => ({ label, done: i === 0 })));
      setState('loading');
      login
        .then(loadAuthResult)
        .then(r => {
          queryClient.removeQueries({ queryKey: ME_KEY });
          if (alive.current) finish(r);
        })
        .catch(e => {
          if (!alive.current) return;
          setError(isApiError(e, 401) ? 'Telegram не подтвердил вход — попробуйте ещё раз' : errorText(e));
          setState('start');
        });
      return;
    }
    loadAuthResult()
      .then(r => alive.current && finish(r))
      .catch(() => alive.current && setState('start'));
  }, [finish, queryClient]);

  /** Экран «Проверяем вход»: шаги закрываются по очереди, затем — итог из /me. */
  const runChecks = async () => {
    setSteps(TG_STEPS.map((label, i) => ({ label, done: i === 0 })));
    setState('loading');
    const result = loadAuthResult();
    for (let i = 1; i < TG_STEPS.length; i++) {
      await wait(STEP_MS);
      if (!alive.current) return;
      setSteps(s => s.map((step, j) => (j === i ? { ...step, done: true } : step)));
    }
    try {
      const r = await result;
      queryClient.removeQueries({ queryKey: ME_KEY });
      if (alive.current) finish(r);
    } catch (e) {
      setError(errorText(e));
      setState('start');
    }
  };

  const telegram = async () => {
    setError(null);
    setPending(true);
    try {
      if (redirectNext) return signInRedirect();
      if (await signIn(devTgId)) void runChecks();
      else {
        setRedirectNext(true);
        setError(NO_RESULT);
      }
    } catch (e) {
      setError(e instanceof LoginError ? e.message : isApiError(e, 401) ? 'Telegram не подтвердил вход — попробуйте ещё раз' : errorText(e));
    } finally {
      setPending(false);
    }
  };

  const switchAccount = async () => {
    await signOut();
    queryClient.clear();
    setState('start');
  };

  const openCreateOrg = (from: 'welcome' | 'player') => {
    setCreateFrom(from);
    setError(null);
    setState('create-org');
  };

  const setOrgField = <K extends keyof NewOrganization>(key: K, value: NewOrganization[K]) => {
    setOrgForm(f => ({ ...f, [key]: value }));
    setOrgServerErrors(({ [key]: _, ...rest }) => rest);
  };
  const orgErrors = validateNewOrg(orgForm);

  /** Новая организация → сразу в кабинет: создатель — владелец, организация открывается текущей.
   *  Возвращает поле с ошибкой — экран переводит на него фокус. */
  const createOrg = async (): Promise<OrgField | undefined> => {
    setOrgSubmitted(true);
    setError(null);
    const first = ORG_FIELDS.find(k => orgErrors[k]);
    if (first) return first;
    setPending(true);
    try {
      const org = await createOrganization({ ...orgForm, timezone: detectTimezone() });
      queryClient.removeQueries({ queryKey: ME_KEY });
      enterCabinet({ id: org.id, name: org.name, role: '' });
    } catch (e) {
      const byField = fieldErrors(e);
      const fields = ORG_FIELDS.filter(k => byField[k]);
      setPending(false);
      if (!fields.length) return void setError(errorText(e));
      setOrgServerErrors(Object.fromEntries(fields.map(k => [k, byField[k]])));
      return fields[0];
    }
  };

  let screen = null;
  switch (state) {
    case 'start':
      screen = (
        <WebStart
          onTelegram={telegram}
          pending={pending}
          error={error}
          devTgId={DEV_LOGIN_TG_ID ? devTgId : undefined}
          onDevTgIdChange={setDevTgId}
        />
      );
      break;
    case 'loading':
      screen = <WebLoading steps={steps} />;
      break;
    case 'org':
      screen = <WebOrgPick orgs={orgs} onPick={o => enterCabinet(o, next)} />;
      break;
    case 'welcome':
      screen = <WebWelcome onCreateOrg={() => openCreateOrg('welcome')} onSwitchAccount={switchAccount} />;
      break;
    case 'player':
      screen = <WebPlayer groups={groups} onCreateOrg={() => openCreateOrg('player')} onSwitchAccount={switchAccount} />;
      break;
    case 'create-org':
      screen = (
        <WebCreateOrg
          form={orgForm}
          onChange={setOrgField}
          errors={{ ...orgServerErrors, ...(orgSubmitted ? orgErrors : {}) }}
          error={error}
          pending={pending}
          onSubmit={createOrg}
          onBack={createFrom ? () => setState(createFrom) : undefined}
          onSwitchAccount={switchAccount}
        />
      );
      break;
    case 'blocked':
      screen = blocked ? <WebBlocked info={blocked} /> : null;
      break;
  }

  return <div className={styles.page}>{screen}</div>;
}

/** Выбор организации → кабинет: `?org=<id>` открывает её (CabinetShell) и убирается из адреса. */
function enterCabinet(org: Org, next?: string) {
  const target = new URL(next && next.startsWith(AUTH_LINKS.cabinet) ? next : AUTH_LINKS.cabinet, window.location.origin);
  target.searchParams.set('org', org.id);
  window.location.assign(target.pathname + target.search);
}
