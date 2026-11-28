import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { addMember, createEvent, demoOrg, newTgUser, openEventFromSchedule, openMini } from '../helpers';

/* Запись на игру в Mini App: главная → «Расписание» → событие → «Записаться» → шторка «сколько мест» → шторка
   «Вы записаны!» (25.11.2026: отдельного экрана записи нет). Способ оплаты — потом: «Оплатить сейчас» или в событии. */

test('игрок записывается на игру без выбора оплаты, оплата — из события', async ({ page }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const event = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Игрок');
  await addMember(demo, DEMO_SLUG, user);

  await openMini(page, user);
  await openEventFromSchedule(page, event);
  await expect(page.getByRole('heading', { level: 1, name: event.title })).toBeVisible();

  await page.getByRole('button', { name: 'Записаться · 15,00 Br' }).click();
  // Шторка «сколько мест» — только места: выбора способа оплаты нет
  const seats = page.getByRole('dialog', { name: 'Запись на тренировку' });
  await expect(seats.getByRole('radiogroup', { name: 'Как оплатите' })).toHaveCount(0);
  await seats.getByRole('button', { name: 'Записаться · 15,00 Br' }).click();

  const done = page.getByRole('dialog', { name: 'Вы записаны' });
  await expect(done.getByRole('heading', { name: 'Вы записаны!' })).toBeVisible();
  await done.getByRole('button', { name: 'Оплатить сейчас · 15,00 Br' }).click();
  const sheet = page.getByRole('dialog', { name: 'Как оплатить тренировку?' });
  await expect(sheet.getByRole('button', { name: /^Наличными/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Переводом/ })).toBeVisible();
});

test('игрок занимает два места', async ({ page }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const event = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Игрок');
  await addMember(demo, DEMO_SLUG, user);

  await openMini(page, user, `/mini/events/${event.id}`);
  await page.getByRole('button', { name: 'Записаться · 15,00 Br' }).click();
  const seats = page.getByRole('dialog', { name: 'Запись на тренировку' });
  await seats.getByRole('button', { name: 'Увеличить' }).click();
  await expect(seats.getByRole('group').locator('output')).toHaveText('2');
  await seats.getByRole('button', { name: 'Записаться · 2 места · 30,00 Br' }).click();

  // «Оплачу позже» — на главную; в событии — «Вы записаны · 2 места»
  await page.getByRole('dialog', { name: 'Вы записаны' }).getByRole('button', { name: 'Оплачу позже' }).click();
  await expect(page).toHaveURL(/\/mini(\?|$)/);
  await page.goto(`/mini/events/${event.id}`);
  await expect(page.getByText('Вы записаны · 2 места')).toBeVisible();
});
