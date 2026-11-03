'use client';

import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Field, Icon, TextArea, useToast } from '@volley/design-system';
import { errorText, fieldErrors } from '../../../_lib/api/client';
import { useCreateOrg } from '../../../_lib/api/orgs';
import { PUBLIC_HOST } from '../../../_lib/site';
import { clubUrl } from '../../../clubs/clubs.data';
import { CabinetPage } from '../../_components/CabinetPage/CabinetPage';
import { CABINET_ROUTES } from '../../routes';
import {
  NAME_MAX,
  NEW_ORG_DEFAULTS,
  previewSlug,
  validateNewOrg,
  type NewOrgErrors,
  type NewOrganization,
} from '../organizations.data';
import styles from './OrganizationNew.module.css';

/** Новая организация из кабинета (POST /orgs): название, город, описание.
 *  Короткую ссылку собирает бэкенд из названия (в форме — предпросмотр, только для чтения),
 *  часовой пояс — автоматически по устройству. Создатель становится владельцем; новая организация
 *  сразу становится текущей в переключателе. */
export default function OrganizationNewPage() {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();

  const [form, setForm] = useState<NewOrganization>(NEW_ORG_DEFAULTS);
  const [submitted, setSubmitted] = useState(false);
  /** Ошибки полей из ответа 422 — до правки этого поля. */
  const [serverErrors, setServerErrors] = useState<NewOrgErrors>({});

  const set = <K extends keyof NewOrganization>(key: K, value: NewOrganization[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setServerErrors(({ [key]: _, ...rest }) => rest);
  };
  const slug = previewSlug(form.name);

  const errors = validateNewOrg(form);
  const shown: NewOrgErrors = { ...serverErrors, ...(submitted ? errors : {}) };

  const create = useCreateOrg();
  const pending = create.isPending || create.isSuccess;

  const onError = (e: unknown) => {
    const byField = fieldErrors(e);
    const fields: NewOrgErrors = { name: byField.name, city: byField.city };
    const first = (['name', 'city'] as const).find(k => fields[k]);
    if (first) {
      setServerErrors(Object.fromEntries(Object.entries(fields).filter(([, v]) => v)));
      document.getElementById(`${uid}-${first}`)?.focus();
    }
    toast(first ? 'Проверьте поля формы' : errorText(e), { tone: 'danger' });
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    const first = Object.keys(errors)[0];
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
      toast('Проверьте поля формы', { tone: 'danger' });
      return;
    }
    create.mutate(form, {
      onSuccess: org => {
        toast(`Организация «${org.name}» создана — вы владелец. Ссылка: ${clubUrl(org.slug)}`);
        router.push(CABINET_ROUTES.dashboard);
      },
      onError,
    });
  };

  return (
    <CabinetPage
      back={{ href: CABINET_ROUTES.dashboard, label: 'В кабинет' }}
      title="Новая организация"
      sub="Отдельная группа со своими событиями, игроками и кассой"
    >
      <form noValidate onSubmit={submit} className={styles.layout}>
        <Card variant="paper" className={styles.card}>
          <h2 className={styles.title}>Об организации</h2>
          <div className={styles.grid}>
            <Field
              id={`${uid}-name`}
              label="Название"
              placeholder="Как группу увидят игроки"
              value={form.name}
              maxLength={NAME_MAX}
              onChange={e => set('name', e.target.value)}
              error={shown.name}
              required
              className={styles.full}
            />
            <div className={styles.full}>
              <Field
                label="Короткая ссылка"
                prefix={`${PUBLIC_HOST}/`}
                placeholder="появится после названия"
                value={slug}
                readOnly
                tabIndex={-1}
                aria-describedby={`${uid}-slug-hint`}
              />
              <p id={`${uid}-slug-hint`} className={styles.hint}>
                Формируется автоматически из названия. Если такая уже занята, система добавит номер: «-2», «-3».
              </p>
            </div>
            <Field
              id={`${uid}-city`}
              label="Город"
              placeholder="Город"
              value={form.city}
              onChange={e => set('city', e.target.value)}
              error={shown.city}
              required
              className={styles.full}
            />
            <TextArea
              label="Описание — необязательно"
              rows={3}
              maxLength={2000}
              placeholder="Уровень, дни тренировок, зал"
              value={form.description}
              onChange={e => set('description', e.target.value)}
              className={styles.full}
            />
          </div>

          <p className={styles.note}>
            <Icon name="user" size={14} className={styles.noteIcon} />
            Вы станете владельцем. Часовой пояс определится автоматически, логотип и остальное — в «Настройках».
          </p>

          <Button type="submit" icon="check" fullWidth disabled={pending} className={styles.submit}>
            {pending ? 'Создаём…' : 'Создать организацию'}
          </Button>
        </Card>
      </form>
    </CabinetPage>
  );
}
