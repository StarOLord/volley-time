'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { detectTimezone, type NewOrganization } from '../../cabinet/organizations/organizations.data';
import { setCurrentOrg } from '../../cabinet/org.store';
import { api, unwrap } from './client';
import { ME_KEY } from './me';

/* POST /orgs — новая организация (кабинет и Mini App). Создатель — владелец; часовой пояс — по устройству.
   Новая организация попадает в /me и сразу становится текущей в переключателе. */

export function useCreateOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form: NewOrganization) =>
      unwrap(
        api.POST('/api/v1/orgs', {
          body: { name: form.name.trim(), city: form.city.trim(), description: form.description.trim(), timezone: detectTimezone() },
        }),
      ),
    onSuccess: async org => {
      // Выбираем её, когда список в /me уже обновлён — иначе переключатель откатится на первую
      await qc.invalidateQueries({ queryKey: ME_KEY });
      setCurrentOrg({ id: org.id, slug: org.slug });
    },
  });
}
