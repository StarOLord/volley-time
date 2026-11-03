import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { addMember, createEvent, demoOrg, json, newTgUser, openCabinet } from '../helpers';

/* Отмена оплаченного события (решение №3): наличные и переводы — задача «Вернуть деньги» на обзоре кабинета. */

test('организатор отменил оплаченную игру и отмечает возврат', async ({ page }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const event = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Возврат');
  const name = `${user.first_name} ${user.last_name}`;
  const { player } = await addMember(demo, DEMO_SLUG, user);
  const booking = await json<{ id: string }>(player.post(`/api/v1/events/${event.id}/bookings`, { data: { seats: 1 } }));
  await json(demo.owner.post(`/api/v1/bookings/${booking.id}/payments`, { data: { method: 'transfer', received: true } }));
  await json(demo.owner.post(`/api/v1/events/${event.id}/cancel`, { data: { reason: 'Зал закрыт' } }));

  await openCabinet(page, OWNER_TG_ID, 'VolleyTime Минск');
  const panel = page.getByRole('region', { name: /Вернуть деньги/ });
  await expect(panel).toContainText(name);
  await expect(panel).toContainText('−15,00 Br');
  await panel.getByRole('button', { name: `Вернул: ${name}, 15,00 Br` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Да, вернул' }).click();
  await expect(page.getByText('Возврат отмечен · −15,00 Br из кассы')).toBeVisible();
  await expect(page.getByRole('button', { name: `Вернул: ${name}, 15,00 Br` })).toHaveCount(0);
});
