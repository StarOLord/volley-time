'use client';

import { useRouter } from 'next/navigation';
import { Button, Card, Icon, Numeral, Skeleton, ToneIcon, useToast, type IconName, type ToneIconTone } from '@volley/design-system';
import { useBilling, useBillingEnabled, isUnlimited } from '../../../_lib/api/billing';
import { useCreditsSaleSoon } from '../../../_components/useCreditsSaleSoon';
import { OrgAvatar } from '../../../_components/OrgAvatar/OrgAvatar';
import { useCabinetOrgs } from '../../../cabinet/org.store';
import { orgPlayersLabel, plural } from '../../mini.data';
import { MINI_ROUTES } from '../../routes';
import styles from './GroupMenu.module.css';

export interface GroupMenuProps {
  /** Закрыть шторку — перед переходом или открытием другой шторки. */
  onClose: () => void;
  /** «Сменить» — шторка «Мои группы» организатора. */
  onSwitch: () => void;
}

interface Tile {
  key: string;
  icon: IconName;
  label: string;
  tone: ToneIconTone;
  href: string;
}

const TILES: Tile[] = [
  { key: 'events', icon: 'calendar', label: 'События', tone: 'flame', href: MINI_ROUTES.orgEvents },
  { key: 'plans', icon: 'ticket', label: 'Абонементы', tone: 'amber', href: MINI_ROUTES.orgPlans },
  { key: 'reports', icon: 'chart', label: 'Отчёт', tone: 'grass', href: MINI_ROUTES.orgReports },
  // Справочники группы (25.11.2026): тренеры и площадки — разделы, как в кабинете
  { key: 'coaches', icon: 'user', label: 'Тренеры', tone: 'cool', href: MINI_ROUTES.orgCoaches },
  { key: 'venues', icon: 'pin', label: 'Площадки', tone: 'orange', href: MINI_ROUTES.orgVenues },
];

/** «Меню группы» организатора (решение 25.11.2026, вариант 5 — сетка 3 × 3): шапка группы со «Сменить»,
 *  плитки разделов. Встаёт в ActionSheet через `content`; «Перейти в режим игрока» — строка-ссылка шторки под ним.
 *  «Сменить» — только если под управлением больше одной группы: к группам, где он игрок, — через режим игрока.
 *  Credits — только при включённом биллинге: баланс числом, в бесплатном периоде — дни до конца.
 *  Сетка 3 × 3 без дыр: «Создать тренировку» — всегда на две колонки; без плитки credits — и «Настройки».
 *  «Тренеры» и «Площадки» (25.11.2026) — справочники группы, как разделы кабинета. Уведомлений здесь нет — они на главной. */
export function GroupMenu({ onClose, onSwitch }: GroupMenuProps) {
  const router = useRouter();
  const toast = useToast();
  const { orgs, current } = useCabinetOrgs();
  const billingEnabled = useBillingEnabled();
  const billing = useBilling(billingEnabled ? current?.id : undefined).data;
  const saleSoon = useCreditsSaleSoon(current?.id, 'mini');
  const trial = isUnlimited(billing?.access);
  const daysLeft = billing?.access.daysLeft ?? 0;

  const go = (href: string) => {
    onClose();
    router.push(href);
  };
  const buyCredits = () => {
    onClose();
    if (!saleSoon({ access: billing?.access })) toast('Покупка credits — в веб-кабинете');
  };

  return (
    <div className={styles.menu}>
      {current ? (
        <div className={styles.group}>
          <OrgAvatar org={{ id: current.id, name: current.name, logo: current.logoUrl ?? undefined }} size="lg" label={false} />
          <span className={styles.text}>
            <span className={styles.name}>{current.name}</span>
            <span className={styles.sub}>{orgPlayersLabel(current.role, current.players)}</span>
          </span>
          {orgs.length > 1 ? (
            <Button
              variant="ghost"
              icon="building"
              onClick={() => {
                onClose();
                onSwitch();
              }}
            >
              Сменить
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className={styles.grid}>
        <Card as="button" type="button" variant="hero" radius="tile" className={`${styles.tile} ${styles.wide}`} onClick={() => go(MINI_ROUTES.orgEventNew)}>
          <Icon name="plus" size={26} strokeWidth={2.2} />
          <span className={styles.label}>Создать тренировку</span>
        </Card>
        {TILES.map(t => (
          <Card key={t.key} as="button" type="button" radius="tile" className={styles.tile} onClick={() => go(t.href)}>
            <ToneIcon icon={t.icon} tone={t.tone} size="sm" />
            <span className={styles.label}>{t.label}</span>
          </Card>
        ))}
        {billingEnabled ? (
          <Card as="button" type="button" radius="tile" className={styles.tile} onClick={buyCredits}>
            <span className={styles.value}>
              {billing ? (
                <Numeral size="2xl" weight={600}>
                  {trial ? daysLeft : billing.balance}
                </Numeral>
              ) : (
                <Skeleton shape="block" width={32} height={24} />
              )}
            </span>
            <span className={styles.label}>{trial ? `${plural(daysLeft, ['день', 'дня', 'дней'])} бесплатно` : 'Credits'}</span>
          </Card>
        ) : null}
        <Card as="button" type="button" radius="tile" className={[styles.tile, billingEnabled ? '' : styles.wide].filter(Boolean).join(' ')} onClick={() => go(MINI_ROUTES.orgSettings)}>
          <ToneIcon icon="settings" tone="bone" size="sm" />
          <span className={styles.label}>Настройки</span>
        </Card>
      </div>
    </div>
  );
}
