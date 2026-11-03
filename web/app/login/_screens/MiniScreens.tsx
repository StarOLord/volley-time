import { Avatar, Button, Caption, Card, Heading, Icon, Logo } from '@volley/design-system';
import { cx } from '../../_components/cx';
import { OptionCard } from '../_components/OptionCard/OptionCard';
import { Spinner } from '../_components/Spinner/Spinner';
import { StateIcon } from '../_components/StateIcon/StateIcon';
import { AUTH_LINKS, type TgUser } from '../login.data';
import styles from './Screens.module.css';

/* Экраны авторизации Mini App (art → «Mini App · Telegram», 4 состояния).
   В Mini App логина нет: личность приходит из подписанного initData, экраны —
   только ожидание и отказы. Сами Mini App ещё не перенесены — экраны живут
   здесь и показываются на доске состояний (/login/states). */

interface Common {
  illustration?: boolean;
}

const titleTag = (illustration?: boolean) => (illustration ? 'div' : 'h1');

/* ---------- 01 · Splash: проверка initData ---------- */

export function MiniSplash({ illustration }: Common) {
  return (
    <div className={cx(styles.mini, styles.miniCenter)}>
      <Card variant="raised" className={styles.splashMark}>
        <Logo markOnly />
      </Card>
      <div className={styles.splashText}>
        <Heading as={titleTag(illustration)} size="2xl">
          Volley<span className={styles.wordAccent}>Time</span>
        </Heading>
        <p className={styles.splashSub}>Проверяем Telegram-аккаунт…</p>
      </div>
      <Spinner label={illustration ? undefined : 'Проверяем Telegram-аккаунт'} />
    </div>
  );
}

/* ---------- 02 · Ошибка входа: initData invalid ---------- */

export function MiniError({ code = 'AUTH_INITDATA_INVALID', onRetry, illustration }: Common & { code?: string; onRetry?: () => void }) {
  return (
    <div className={styles.mini}>
      <div className={styles.miniBody}>
        <StateIcon icon="close" tone="rose" className={styles.stateIcon} />
        <Heading as={titleTag(illustration)} size="3xl" className={styles.miniTitle}>
          Не удалось войти
        </Heading>
        <p className={styles.miniSub}>
          Telegram не передал данные авторизации. Обычно помогает перезапуск приложения из чата с ботом.
        </p>
        <Card className={styles.errorCode}>
          <Caption tone="mute">Код ошибки</Caption>
          <div className={styles.errorCodeValue}>{code}</div>
        </Card>
      </div>
      <div className={styles.miniActions}>
        <Button size="lg" fullWidth onClick={onRetry} decorative={illustration}>
          Попробовать снова
        </Button>
        <Button variant="ghost" fullWidth icon="tg" href={illustration ? undefined : AUTH_LINKS.supportMini} decorative={illustration}>
          Написать в поддержку
        </Button>
      </div>
    </div>
  );
}

/* ---------- 03 · Нет групп: нужен invite ---------- */

export function MiniNoOrg({ user, illustration }: Common & { user: TgUser }) {
  return (
    <div className={styles.mini}>
      <div className={styles.miniBody}>
        <div className={styles.userRow}>
          <Avatar size="lg" tone="flame">{user.initials}</Avatar>
          <div>
            <div className={styles.userName}>{user.name}</div>
            <div className={styles.userHandle}>
              <Icon name="tg" size={12} />
              {user.handle}
            </div>
          </div>
        </div>
        <Heading as={titleTag(illustration)} size="3xl" className={styles.miniTitle}>
          Вы вошли, но групп пока нет
        </Heading>
        <p className={styles.miniSub}>
          Чтобы записываться на тренировки, вступите в группу по ссылке от организатора — или создайте свою.
        </p>
        <div className={cx(styles.list, styles.mt20)}>
          <OptionCard
            lead={<Icon name="qr" size={20} />}
            title="У меня есть приглашение"
            sub="Ссылка или QR-код от организатора"
            decorative={illustration}
            size="lg"
          />
          <OptionCard
            lead={<Icon name="building" size={20} />}
            title="Я организатор"
            sub="Создать группу"
            decorative={illustration}
            size="lg"
          />
        </div>
      </div>
    </div>
  );
}

/* ---------- 04 · Доступ закрыт: забанен в группе ---------- */

interface BlockedGroup {
  name: string;
  organizer: string;
  organizerInitials: string;
}

export function MiniBlocked({ group, illustration }: Common & { group: BlockedGroup }) {
  return (
    <div className={styles.mini}>
      <div className={styles.miniBody}>
        <StateIcon icon="logout" tone="amber" className={styles.stateIcon} />
        <Heading as={titleTag(illustration)} size="3xl" className={styles.miniTitle}>
          Доступ к группе закрыт
        </Heading>
        <p className={styles.miniSub}>
          Организатор ограничил ваш доступ в «{group.name}». Записи и абонементы недоступны.
        </p>
        <Card variant="raised" className={styles.organizer}>
          <Avatar size="sm" tone="ink">{group.organizerInitials}</Avatar>
          <span className={styles.organizerText}>{group.organizer} · организатор</span>
          <Button variant="ghost" size="sm" decorative={illustration}>
            Написать
          </Button>
        </Card>
      </div>
      <div className={styles.miniActions}>
        <Button variant="ghost" fullWidth decorative={illustration}>
          Вступить в другую группу
        </Button>
      </div>
    </div>
  );
}
