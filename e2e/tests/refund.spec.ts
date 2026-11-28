import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { addMember, createEvent, demoOrg, json, newTgUser, openCabinet } from '../helpers';

/* Отмена оплаченного события (с 26.11.2026): наличные, перевод и свой ЕРИП организатор не возвращает —
   деньги остаются предоплатой игрока в группе (BACKEND_PLAN → «Предоплата»). Задачи «Вернуть деньги» нет,
   в «Игроках» у игрока — «+15,00 Br». */

test('организатор отменил оплаченную игру — оплата становится предоплатой игрока', async ({ page }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const event = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Предоплата');
  const name = `${user.first_name} ${user.last_name}`;
  const { player } = await addMember(demo, DEMO_SLUG, user);
  const booking = await json<{ id: string }>(player.post(`/api/v1/events/${event.id}/bookings`, { data: { seats: 1 } }));
  await json(demo.owner.post(`/api/v1/bookings/${booking.id}/payments`, { data: { method: 'transfer', received: true } }));
  await json(demo.owner.post(`/api/v1/events/${event.id}/cancel`, { data: { reason: 'Зал закрыт' } }));

  // Перевод не попадает в «Вернуть деньги»
  const due = await json<{ items: { event: { id: string } | null }[] }>(demo.owner.get(`/api/v1/orgs/${demo.orgId}/payments?status=refund_due`));
  expect(due.items.filter(p => p.event?.id === event.id)).toHaveLength(0);

  await openCabinet(page, OWNER_TG_ID, 'VolleyTime Минск');
  await page.goto('/cabinet/members');
  // Таблица листается страницами (28.11.2026) — строку ищем поиском над таблицей
  await page.getByRole('searchbox', { name: 'Поиск: Участники группы' }).fill(name);
  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('+15,00 Br');
});
