'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Button,
  Card,
  Chip,
  ChipButton,
  Dialog,
  EmptyState,
  Field,
  Menu,
  Stepper,
  Table,
  TextArea,
  useConfirm,
  useToast,
  type MenuEntry,
  type TableColumn,
} from '@volley/design-system';
import { errorText } from '../_lib/api/client';
import { useAdminAction, useAdminOrgs, type AdminAction, type AdminOrg } from '../_lib/api/admin';
import { AdminPage } from './_components/AdminPage/AdminPage';
import { ACCESS_TABS, ADMIN_ROUTES, accessChip, dateLabel, daysWord } from './admin.data';
import styles from './Admin.module.css';

type Tab = (typeof ACCESS_TABS)[number]['value'];
const isTab = (v: string | null): v is Tab => ACCESS_TABS.some(t => t.value === v);

/** Окно действия над организацией: бесплатный период на N дней, начисление credits, блокировка. */
type Dlg = { kind: 'trial' | 'grant' | 'block'; org: AdminOrg } | null;

const TRIAL_DAYS = [14, 30, 60, 90];

export default function AdminOrgsPage() {
  return (
    <Suspense>
      <AdminOrgs />
    </Suspense>
  );
}

/** Организации платформы — GET /admin/orgs. Запросы бесплатного периода — сверху (сортирует API).
 *  Фильтр доступа и блокировки — в адресе (?tab=requested), поиск — по названию, slug и городу. */
function AdminOrgs() {
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = isTab(tabParam) ? tabParam : 'all';
  const setTab = (t: Tab) => router.replace(t === 'all' ? pathname : `${pathname}?tab=${t}`, { scroll: false });

  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const list = useAdminOrgs({
    q: query,
    access: tab === 'all' || tab === 'blocked' ? undefined : tab,
    blocked: tab === 'blocked' ? true : undefined,
  });
  const act = useAdminAction();
  const rows = list.data ?? [];
  const requests = rows.filter(o => o.access.kind === 'requested').length;

  const [dlg, setDlg] = useState<Dlg>(null);
  const [days, setDays] = useState(30);
  const [credits, setCredits] = useState(10);
  const [text, setText] = useState('');
  const open = (kind: NonNullable<Dlg>['kind'], org: AdminOrg) => {
    setDays(30);
    setCredits(10);
    setText('');
    setDlg({ kind, org });
  };

  const run = (a: AdminAction, done: string) =>
    act.mutateAsync(a).then(
      () => {
        toast(done);
        return true;
      },
      e => {
        toast(errorText(e), { tone: 'danger' });
        return false;
      },
    );

  const decline = async (o: AdminOrg) => {
    const ok = await confirm({
      title: `Отказать «${o.name}»?`,
      description: 'Бесплатный период не включится; владелец получит уведомление и сможет купить credits.',
      confirmLabel: 'Отказать',
      danger: true,
    });
    if (ok) await run({ kind: 'trialDecline', orgId: o.id }, `«${o.name}»: отказ в бесплатном периоде`);
  };

  const unblock = async (o: AdminOrg) => {
    const ok = await confirm({ title: `Разблокировать «${o.name}»?`, description: 'Кабинет и Mini App группы снова заработают.', confirmLabel: 'Разблокировать' });
    if (ok) await run({ kind: 'unblockOrg', orgId: o.id }, `«${o.name}» разблокирована`);
  };

  const toggleCatalog = async (o: AdminOrg) => {
    const hide = !o.catalogHidden;
    const ok = await confirm(
      hide
        ? { title: `Скрыть «${o.name}» из каталога?`, description: 'Страница по ссылке и запись игроков продолжат работать.', confirmLabel: 'Скрыть' }
        : { title: `Вернуть «${o.name}» в каталог?`, description: 'Группа снова появится в поиске, если владелец не скрыл её сам.', confirmLabel: 'Вернуть' },
    );
    if (ok) await run({ kind: 'catalog', orgId: o.id, hidden: hide, reason: null }, hide ? `«${o.name}» скрыта из каталога` : `«${o.name}» снова в каталоге`);
  };

  const menuFor = (o: AdminOrg): MenuEntry[] => [
    ...(o.access.kind === 'requested'
      ? ([
          { icon: 'check', label: 'Одобрить бесплатный период…', onSelect: () => open('trial', o) },
          { icon: 'close', tone: 'danger', label: 'Отказать', onSelect: () => void decline(o) },
          'divider',
        ] satisfies MenuEntry[])
      : ([
          {
            icon: 'gift',
            label: o.access.unlimited ? 'Продлить бесплатный период…' : 'Включить бесплатный период…',
            sub: o.access.unlimited ? `сейчас ещё ${o.access.daysLeft} ${daysWord(o.access.daysLeft)}` : undefined,
            onSelect: () => open('trial', o),
          },
        ] satisfies MenuEntry[])),
    { icon: 'plus', label: 'Начислить credits…', onSelect: () => open('grant', o) },
    { icon: 'link', label: 'Страница группы', onSelect: () => void window.open(`/${o.slug}`, '_blank', 'noopener') },
    { icon: 'clock', label: 'Журнал организации', onSelect: () => router.push(`${ADMIN_ROUTES.audit}?org=${o.id}`) },
    { icon: 'flag', label: o.catalogHidden ? 'Вернуть в каталог' : 'Скрыть из каталога', onSelect: () => void toggleCatalog(o) },
    'divider',
    o.blocked
      ? { icon: 'check', label: 'Разблокировать', onSelect: () => void unblock(o) }
      : { icon: 'close', tone: 'danger', label: 'Заблокировать…', onSelect: () => open('block', o) },
  ];

  const columns: TableColumn<AdminOrg>[] = [
    {
      key: 'name',
      header: 'Организация',
      width: '2fr',
      render: o => (
        <div className={styles.cell}>
          <span className={styles.name}>{o.name}</span>
          <span className={styles.muted}>
            {o.city} · /{o.slug}
            {o.archived ? ' · в архиве' : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Владелец',
      width: '1.4fr',
      render: o =>
        o.owner ? (
          <div className={styles.cell}>
            <span>{o.owner.name}</span>
            <span className={styles.muted}>{o.owner.tg ? `@${o.owner.tg}` : 'без ника'}</span>
          </div>
        ) : (
          <span className={styles.muted}>—</span>
        ),
    },
    {
      key: 'access',
      header: 'Доступ',
      width: '1.3fr',
      render: o => {
        const c = accessChip(o.access);
        return (
          <div className={styles.chips}>
            <Chip tone={c.tone}>{c.label}</Chip>
            {o.blocked ? <Chip tone="rose">Заблокирована</Chip> : null}
            {o.catalogHidden ? <Chip tone="amber">Скрыта из каталога</Chip> : null}
            {o.openReports ? <Chip tone="amber">{`Жалобы: ${o.openReports}`}</Chip> : null}
          </div>
        );
      },
    },
    { key: 'balance', header: 'Credits', width: '80px', align: 'right', render: o => <span className={styles.num}>{o.balance}</span> },
    { key: 'players', header: 'Игроки', width: '80px', align: 'right', render: o => <span className={styles.num}>{o.players}</span> },
    { key: 'created', header: 'Создана', width: '110px', render: o => <span className={styles.muted}>{dateLabel(o.createdAt)}</span> },
    { key: 'menu', header: '', width: '40px', align: 'right', render: o => <Menu align="right" label={`Действия: ${o.name}`} items={menuFor(o)} /> },
  ];

  const org = dlg?.org;
  /** Окно не закрывается само: закроется после ответа API, ошибка — тостом. */
  const confirmDlg = () => {
    void submitDlg();
    return false;
  };
  const submitDlg = async () => {
    if (!dlg || !org || act.isPending) return;
    const ok =
      dlg.kind === 'trial'
        ? await run({ kind: 'trial', orgId: org.id, days }, `«${org.name}»: бесплатный период на ${days} ${daysWord(days)}`)
        : dlg.kind === 'grant'
          ? await run({ kind: 'grant', orgId: org.id, credits, comment: text.trim() }, `«${org.name}»: +${credits} credits`)
          : await run({ kind: 'blockOrg', orgId: org.id, reason: text.trim() || null }, `«${org.name}» заблокирована`);
    if (ok) setDlg(null);
  };

  return (
    <AdminPage title="Организации" sub={requests ? `${requests} ждут решения по бесплатному периоду` : 'Доступ, credits и блокировки групп'}>
      <div className={styles.toolbar}>
        <div role="radiogroup" aria-label="Доступ" className={styles.tabs}>
          {ACCESS_TABS.map(t => (
            <ChipButton key={t.value} role="radio" size="md" selected={tab === t.value} onClick={() => setTab(t.value)}>
              {t.label}
            </ChipButton>
          ))}
        </div>
        <Field
          size="sm"
          icon="search"
          aria-label="Поиск организации"
          placeholder="Название, slug, город"
          value={q}
          onChange={e => setQ(e.target.value)}
          className={styles.search}
        />
      </div>

      {list.error && !list.data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="building"
            tone="rose"
            title="Не удалось загрузить организации"
            description={errorText(list.error)}
            actions={
              <Button size="sm" onClick={() => void list.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : (
        <Table
          variant="paper"
          aria-label="Организации"
          columns={columns}
          rows={rows}
          rowKey={o => o.id}
          dimRow={o => !!o.blocked || o.archived}
          empty={list.isLoading ? 'Загружаем…' : 'Ничего не нашлось'}
          minWidth={960}
        />
      )}

      <Dialog
        open={!!dlg}
        onClose={() => setDlg(null)}
        size={dlg?.kind === 'trial' ? 'md' : 'sm'}
        title={
          dlg?.kind === 'trial'
            ? org?.access.kind === 'requested'
              ? 'Одобрить бесплатный период'
              : 'Бесплатный период'
            : dlg?.kind === 'grant'
              ? 'Начислить credits'
              : 'Заблокировать организацию'
        }
        description={
          dlg?.kind === 'trial'
            ? `«${org?.name}»: события публикуются без credits до конца срока. После — начислим бонусные credits.`
            : dlg?.kind === 'grant'
              ? `«${org?.name}», на балансе ${org?.balance}. Начисление попадёт в историю группы.`
              : `«${org?.name}»: кабинет и Mini App группы перестанут работать, участники увидят «Доступ приостановлен».`
        }
        confirmLabel={
          dlg?.kind === 'trial' ? `Включить на ${days} ${daysWord(days)}` : dlg?.kind === 'grant' ? `Начислить ${credits}` : 'Заблокировать'
        }
        danger={dlg?.kind === 'block'}
        onConfirm={confirmDlg}
      >
        {dlg?.kind === 'trial' ? (
          <div className={styles.form}>
            <div role="radiogroup" aria-label="Срок" className={styles.tabs}>
              {TRIAL_DAYS.map(d => (
                <ChipButton key={d} role="radio" size="md" selected={days === d} onClick={() => setDays(d)}>
                  {d} {daysWord(d)}
                </ChipButton>
              ))}
            </div>
            <Stepper label="Срок, дней" unit={daysWord(days)} value={days} onChange={setDays} min={1} max={365} />
          </div>
        ) : dlg?.kind === 'grant' ? (
          <div className={styles.form}>
            <Stepper label="Credits" unit="credits" value={credits} onChange={setCredits} min={1} max={10000} />
            <Field label="Комментарий" placeholder="Например: компенсация за сбой" maxLength={200} value={text} onChange={e => setText(e.target.value)} />
          </div>
        ) : dlg?.kind === 'block' ? (
          <TextArea label="Причина (увидит владелец)" maxLength={300} rows={3} value={text} onChange={e => setText(e.target.value)} />
        ) : null}
      </Dialog>
    </AdminPage>
  );
}
