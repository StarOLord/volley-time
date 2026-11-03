'use client';

import { Button, Card, Chip, Heading, Icon, useConfirm, useToast } from '@volley/design-system';
import { errorText, isApiError } from '../../../_lib/api/client';
import { useMe } from '../../../_lib/api/me';
import { JOIN_LABEL, miniAppLink, type Club } from '../../../clubs/clubs.data';
import { useMembershipAction, type Membership } from '../../../clubs/clubs.store';
import styles from './JoinPanel.module.css';

/** Панель вступления на странице группы. Состояния: не вступал → (свободный вход) «Вступить» /
 *  (по заявке) «Подать заявку» → заявка на рассмотрении → в группе или заявка отклонена
 *  (решение организатора в кабинете «Игроки» → «Заявки»; можно подать снова); заблокирован — вступить нельзя.
 *  В группе — только «Открыть Mini App»: выход из группы — в Mini App, не на публичной странице.
 *  Вступление — POST /clubs/:slug/join от имени вошедшего игрока; без входа — сначала вход через Telegram.
 *  demo — пример страницы: кнопка не вступает, а объясняет, что группа вымышленная. */
export function JoinPanel({ club, state, demo = false }: { club: Club; state: Membership; demo?: boolean }) {
  const confirm = useConfirm();
  const toast = useToast();
  const me = useMe();
  const action = useMembershipAction(club.slug);
  const { joinMode, listed } = club.privacy;
  const open = joinMode === 'open';
  const declined = state === 'declined';
  const organizer = club.organizer?.name ?? 'Организатор';

  const run = (kind: 'join' | 'leave', done: (r: unknown) => string) =>
    action.mutateAsync(kind).then(
      r => toast(done(r)),
      e => !isApiError(e, 401) && toast(errorText(e), { tone: 'danger' }),
    );

  const join = async () => {
    if (demo) {
      toast('Это пример страницы с вымышленной группой — вступить в неё нельзя');
      return;
    }
    if (isApiError(me.error, 401)) {
      const ok = await confirm({
        title: 'Войдите через Telegram',
        description: open
          ? `Вступить в «${club.name}» можно после входа — это одно касание в Telegram.`
          : `Заявку в «${club.name}» отправим от вашего Telegram-аккаунта — организатор увидит, кто вы.`,
        confirmLabel: 'Войти через Telegram',
      });
      if (ok) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    const ok = await confirm(
      open
        ? {
            title: `Вступить в «${club.name}»?`,
            description: 'Группа появится в Mini App @volleytime_bot, и на игру можно записаться сразу.',
            confirmLabel: 'Вступить',
          }
        : {
            title: `Заявка в «${club.name}»`,
            description: `Заявку рассмотрит организатор — ${organizer}. Ответ придёт сообщением от @volleytime_bot.`,
            confirmLabel: 'Отправить заявку',
          },
    );
    if (!ok) return;
    await run('join', r =>
      (r as { status?: string }).status === 'active' ? `Вы в группе «${club.name}»` : 'Заявка отправлена организатору',
    );
  };

  const withdraw = async () => {
    const ok = await confirm({ title: 'Отозвать заявку?', description: 'Подать новую можно в любой момент.', confirmLabel: 'Отозвать', danger: true });
    if (ok) await run('leave', () => 'Заявка отозвана');
  };

  return (
    <Card variant="raised" float radius="block" className={styles.panel}>
      <div className={styles.chips}>
        {state === 'member' ? (
          <Chip tone="grass" size="md" pill dot>Вы в группе</Chip>
        ) : state === 'requested' ? (
          <Chip tone="amber" size="md" pill dot>Заявка на рассмотрении</Chip>
        ) : declined ? (
          <Chip tone="rose" size="md" pill dot>Заявка отклонена</Chip>
        ) : state === 'blocked' ? (
          <Chip tone="rose" size="md" pill dot>Доступ закрыт</Chip>
        ) : (
          <Chip tone={open ? 'grass' : 'amber'} size="md" pill dot>{JOIN_LABEL[joinMode]}</Chip>
        )}
        {!listed ? <Chip size="md" pill>Только по ссылке</Chip> : null}
      </div>

      {state === 'member' ? (
        <>
          <Heading as="h2" size="3xl" className={styles.title}>Записывайтесь на игры</Heading>
          <p className={styles.text}>Запись, оплата и лист ожидания — в Mini App. Бот напомнит об игре за сутки и за два часа.</p>
          <div className={styles.actions}>
            <Button variant="telegram" size="lg" icon="tg" fullWidth href={miniAppLink(club.slug)} target="_blank" rel="noreferrer">
              Открыть Mini App
            </Button>
          </div>
        </>
      ) : state === 'requested' ? (
        <>
          <Heading as="h2" size="3xl" className={styles.title}>Заявка у организатора</Heading>
          <p className={styles.text}>
            {organizer} получил заявку. Как только он её примет, бот пришлёт сообщение — и можно записываться.
          </p>
          <div className={styles.actions}>
            <Button variant="ghost" fullWidth onClick={withdraw} disabled={action.isPending}>Отозвать заявку</Button>
          </div>
        </>
      ) : state === 'blocked' ? (
        <>
          <Heading as="h2" size="3xl" className={styles.title}>Вступить нельзя</Heading>
          <p className={styles.text}>Организатор закрыл вам доступ к группе. Если это ошибка — напишите ему в Telegram.</p>
        </>
      ) : (
        <>
          <Heading as="h2" size="3xl" className={styles.title}>
            {declined ? 'Заявку не приняли' : open ? 'Вступайте и играйте' : 'Вход по заявке'}
          </Heading>
          <p className={styles.text}>
            {declined
              ? `${organizer} пока не принял заявку. Можно подать новую или написать организатору в Telegram и уточнить.`
              : open
                ? 'Вступление — в одно касание через Telegram. Сразу после него можно записаться на ближайшую игру.'
                : 'Организатор знакомится с новыми игроками. Отправьте заявку — ответ придёт в Telegram.'}
          </p>
          <div className={styles.actions}>
            <Button variant="accent" size="lg" icon="arrowR" fullWidth onClick={join} disabled={action.isPending}>
              {open ? 'Вступить в группу' : declined ? 'Подать заявку снова' : 'Подать заявку'}
            </Button>
          </div>
          <p className={styles.note}>
            <Icon name="tg" size={16} className={styles.noteIcon} />
            Через @volleytime_bot · без регистрации и паролей
          </p>
        </>
      )}
    </Card>
  );
}
