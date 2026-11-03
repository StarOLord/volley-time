import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Caption, Card, Heading } from '@volley/design-system';
import { DEMO_BLOCKED, DEMO_GROUP, DEMO_ORGS, DEMO_PLAYING, DEMO_TG_USER } from '../login.data';
import { MiniBlocked, MiniError, MiniNoOrg, MiniSplash } from '../_screens/MiniScreens';
import { WebBlocked, WebCreateOrg, WebLoading, WebOrgPick, WebPlayer, WebStart, WebWelcome } from '../_screens/WebScreens';
import styles from './States.module.css';

export const metadata: Metadata = {
  title: 'Вход · все состояния — Volley Time',
  robots: { index: false },
};

const WEB: [string, string, string, ReactNode][] = [
  ['01', 'Вход', 'только Telegram', <WebStart key="s" illustration />],
  [
    '02',
    'Проверка входа',
    'loading',
    <WebLoading
      key="l"
      steps={[
        { label: 'Telegram подтвердил вход', done: true },
        { label: 'Аккаунт найден', done: true },
        { label: 'Загрузка организаций', done: false },
      ]}
      illustration
    />,
  ],
  ['03', 'Выбор организации', 'несколько org', <WebOrgPick key="p" orgs={DEMO_ORGS} illustration />],
  ['04', 'Добро пожаловать', 'новичок: ни организаций, ни групп', <WebWelcome key="w" illustration />],
  ['05', 'Ваши группы', 'игрок, своей организации нет', <WebPlayer key="pl" groups={DEMO_PLAYING} illustration />],
  [
    '06',
    'Новая организация',
    'intent=organizer или выбор «Организовать»',
    <WebCreateOrg key="c" form={{ name: 'СпайкКлуб Гомель', city: 'Гомель', description: '' }} illustration />,
  ],
  ['07', 'Заблокировано', 'org приостановлена', <WebBlocked key="b" info={DEMO_BLOCKED} illustration />],
];

const MINI: [string, string, string, ReactNode][] = [
  ['01', 'Splash', 'проверка initData', <MiniSplash key="s" illustration />],
  ['02', 'Ошибка входа', 'initData invalid', <MiniError key="e" illustration />],
  ['03', 'Нет групп', 'нужен invite', <MiniNoOrg key="n" user={DEMO_TG_USER} illustration />],
  ['04', 'Доступ закрыт', 'забанен в группе', <MiniBlocked key="b" group={DEMO_GROUP} illustration />],
];

const RULES = [
  ['Telegram — источник истины', 'В Mini App логина нет вообще: личность приходит из подписанного initData. Экран входа появляется только в вебе.'],
  ['Без паролей и email', 'В вебе — Telegram Login Widget: подтверждение в Telegram, дальше cookie-сессия кабинета. Других способов входа нет.'],
  ['Не отказываем, а ведём', 'Без своей организации — не «нет доступа»: новичку — выбор роли, игроку — его группы и Mini App, организатору с лендинга — сразу создание организации. «Заблокировано» говорит причину и ведёт в поддержку.'],
];

/** Экран-иллюстрация недоступен для фокуса и кликов (React 18 не знает булев inert — передаём строкой). */
const INERT = { inert: '' } as object;

function FrameLabel({ n, t, d }: { n: string; t: string; d?: string }) {
  return (
    <div className={styles.label}>
      <span className={styles.n}>{n}</span>
      <span className={styles.t}>{t}</span>
      {d ? <span className={styles.d}>{d}</span> : null}
    </div>
  );
}

/** Доска состояний входа — та же композиция, что в art/Volley Time Авторизация.html.
 *  Экраны — те же компоненты, что на /login, в режиме иллюстрации. */
export default function LoginStatesPage() {
  return (
    <div className={styles.board}>
      <main className={styles.wrap}>
        <header className={styles.head}>
          <div>
            <Caption tone="mute">06 · Авторизация</Caption>
            <Heading as="h1" size="5xl" className={styles.h1}>Вход</Heading>
            <p className={styles.lead}>
              Один аккаунт на всю платформу: Telegram — основной способ, email с одноразовым кодом — резервный для веба.
              Ниже все состояния, включая ошибки и отказы в доступе.
            </p>
          </div>
          <p className={styles.meta}>
            better-auth · Telegram initData
            <br />
            email OTP · 6 цифр · 10 мин
          </p>
        </header>

        <h2 className={styles.section}>
          <span>Web-кабинет · desktop</span>
          <span className={styles.count}>{WEB.length} состояний</span>
        </h2>
        <div className={styles.gridWeb}>
          {WEB.map(([n, t, d, el]) => (
            <section key={n} aria-label={`${n} · ${t}`}>
              <FrameLabel n={n} t={t} d={d} />
              <Card variant="paper" className={styles.win}>
                <div className={styles.chrome} aria-hidden>
                  <i className={styles.dotRose} />
                  <i className={styles.dotAmber} />
                  <i className={styles.dotGrass} />
                  <span className={styles.url}>volleytime.app/login</span>
                </div>
                <div className={styles.winBody} {...INERT}>
                  {el}
                </div>
              </Card>
            </section>
          ))}
        </div>

        <h2 className={styles.section}>
          <span>Mini App · Telegram</span>
          <span className={styles.count}>{MINI.length} состояния</span>
        </h2>
        <div className={styles.gridMini}>
          {MINI.map(([n, t, d, el]) => (
            <section key={n} aria-label={`${n} · ${t}`}>
              <FrameLabel n={n} t={t} />
              <div className={styles.d}>{d}</div>
              <div className={styles.phone}>
                <div className={styles.screen} {...INERT}>
                  {el}
                </div>
              </div>
            </section>
          ))}
        </div>

        <Card variant="hero" className={styles.note}>
          <Caption tone="onHero">Правила</Caption>
          <div className={styles.rules}>
            {RULES.map(([title, text]) => (
              <div key={title}>
                <div className={styles.ruleTitle}>{title}</div>
                <div className={styles.ruleText}>{text}</div>
              </div>
            ))}
          </div>
        </Card>
      </main>
    </div>
  );
}
