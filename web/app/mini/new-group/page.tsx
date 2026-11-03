'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Caption, Card, Field, Heading, TextArea, useToast } from '@volley/design-system';
import { errorText, fieldErrors } from '../../_lib/api/client';
import { useCreateOrg } from '../../_lib/api/orgs';
import { useInviteLink } from '../../cabinet/members/members.api';
import { clubUrl } from '../../clubs/clubs.data';
import {
  NAME_MAX,
  NEW_ORG_DEFAULTS,
  previewSlug,
  validateNewOrg,
  type NewOrgErrors,
  type NewOrganization,
} from '../../cabinet/organizations/organizations.data';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { MINI_ROUTES } from '../routes';
import styles from './NewGroup.module.css';

const STEPS = ['Группа', 'Готово'];

interface Created {
  id: string;
  name: string;
  slug: string;
  city: string;
}

/** Своя группа (POST /orgs, как «Новая организация» кабинета): название, город, описание → группа создана,
 *  ссылка-приглашение (GET / POST /orgs/:id/invites). Создатель — владелец; группа сразу становится текущей
 *  в режиме организатора. Расписание — первой тренировкой («Новая тренировка», можно с повтором). */
export default function NewGroupPage() {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState<NewOrganization>(NEW_ORG_DEFAULTS);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<NewOrgErrors>({});
  const [created, setCreated] = useState<Created | null>(null);
  const create = useCreateOrg();
  const invite = useInviteLink(created?.id);
  const [link, setLink] = useState<string>();

  // Ссылка-приглашение новой группы: есть — показываем, нет — создаём
  const getInvite = invite.get;
  useEffect(() => {
    if (!created) return;
    getInvite().then(setLink, e => toast(errorText(e), { tone: 'danger' }));
    // один раз на созданную группу (get() меняется вместе с её id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getInvite]);

  const set = <K extends keyof NewOrganization>(key: K, value: NewOrganization[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setServerErrors(({ [key]: _, ...rest }) => rest);
  };
  const errors = validateNewOrg(form);
  const shown: NewOrgErrors = { ...serverErrors, ...(submitted ? errors : {}) };
  const slug = previewSlug(form.name);

  const submit = () => {
    setSubmitted(true);
    if (Object.keys(errors).length || create.isPending) return;
    create.mutate(form, {
      onSuccess: org => setCreated({ id: org.id, name: org.name, slug: org.slug, city: form.city.trim() }),
      onError: e => {
        const byField = fieldErrors(e);
        const fields = Object.fromEntries(Object.entries({ name: byField.name, city: byField.city }).filter(([, v]) => v));
        setServerErrors(fields);
        toast(Object.keys(fields).length ? 'Проверьте поля формы' : errorText(e), { tone: 'danger' });
      },
    });
  };

  const copy = () => {
    if (!link) return;
    navigator.clipboard?.writeText(link).catch(() => undefined);
    toast('Ссылка-приглашение скопирована');
  };

  const step = created ? 1 : 0;

  return (
    <MiniPage
      title="Своя группа"
      sub={`Шаг ${step + 1} из ${STEPS.length}`}
      back={created ? undefined : MINI_ROUTES.profile}
      footer={
        created ? (
          <div className={styles.footer}>
            <Button variant="ghost" size="lg" onClick={() => router.push(MINI_ROUTES.org)} className={styles.skip}>
              К группе
            </Button>
            <Button size="lg" icon="plus" onClick={() => router.push(MINI_ROUTES.orgEventNew)} className={styles.next}>
              Первая тренировка
            </Button>
          </div>
        ) : (
          <Button size="lg" fullWidth onClick={submit} disabled={create.isPending}>
            {create.isPending ? 'Создаём…' : 'Создать группу'}
          </Button>
        )
      }
    >
      <ol className={styles.steps} aria-label="Шаги">
        {STEPS.map((s, i) => (
          <li key={s} className={i <= step ? styles.stepOn : styles.step} aria-current={i === step ? 'step' : undefined}>
            <span className={styles.stepBar} />
            {s}
          </li>
        ))}
      </ol>

      {!created ? (
        <div className={styles.form}>
          <Heading as="h2" size="2xl" font="body">
            Как назовём группу?
          </Heading>
          <p className={styles.lead}>Название увидят игроки в приглашении, в боте и в каталоге групп.</p>
          <Field
            label="Название"
            placeholder="Например, Волейбол по средам"
            value={form.name}
            maxLength={NAME_MAX}
            onChange={e => set('name', e.target.value)}
            error={shown.name}
            required
          />
          {slug ? <p className={styles.hint}>Ссылка группы: {clubUrl(slug)}</p> : null}
          <Field label="Город" placeholder="Город" value={form.city} onChange={e => set('city', e.target.value)} error={shown.city} required />
          <TextArea
            label="Описание — необязательно"
            rows={3}
            maxLength={2000}
            placeholder="Уровень, дни тренировок, зал"
            value={form.description}
            onChange={e => set('description', e.target.value)}
          />
          <p className={styles.lead}>Вы станете владельцем. Логотип, залы и способы оплаты — в «Настройках группы».</p>
        </div>
      ) : (
        <div className={styles.form}>
          <Card variant="hero" className={styles.done}>
            <Caption tone="onHero">Группа создана</Caption>
            <Heading as="h2" size="3xl" font="body">
              {created.name}
            </Heading>
            <span className={styles.doneSub}>
              {created.city} · {clubUrl(created.slug)}
            </span>
          </Card>
          <Card variant="paper" className={styles.invite}>
            <span className={styles.inviteTitle}>Пригласите игроков</span>
            <span className={styles.inviteSub}>По ссылке игрок откроет Mini App и сразу вступит в группу.</span>
            <code className={styles.link}>{link ? link.replace(/^https:\/\//, '') : 'Готовим ссылку…'}</code>
            <Button size="sm" variant="ghost" icon="copy" onClick={copy} disabled={!link}>
              Скопировать
            </Button>
          </Card>
        </div>
      )}
    </MiniPage>
  );
}
