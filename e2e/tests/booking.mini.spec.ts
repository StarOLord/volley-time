import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { addMember, createEvent, demoOrg, newTgUser, openMini } from '../helpers';

/* Запись на игру в Mini App: главная → событие → «Записаться» → только места → «Вы записаны»;
   способ оплаты — потом, в событии («Оплатить тренировку», решение продукта 22.10.2026). */

test('игрок записывается на игру без выбора оплаты, оплата — из события', async ({ page }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const event = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Игрок');
  await addMember(demo, DEMO_SLUG, user);

  await openMini(page, user);
  await page.getByRole('button', { name: new RegExp(event.title) }).click();
  await expect(page.getByRole('heading', { level: 1, name: event.title })).toBeVisible();

  await page.getByRole('button', { name: 'Записаться · 15,00 Br' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Запись' })).toBeVisible();
  // В форме — только места: выбора способа оплаты нет
  await expect(page.getByRole('radiogroup', { name: 'Как оплатите' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Записаться · 15,00 Br' }).click();

  await expect(page.getByText('Вы записаны', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Я оплатил · 15,00 Br' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Оплатить тренировку · 15,00 Br' }).click();
  const sheet = page.getByRole('dialog', { name: 'Как оплатить тренировку?' });
  await expect(sheet.getByRole('button', { name: /^Наличными/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Переводом/ })).toBeVisible();
});

test('игрок занимает два места', async ({ page }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const event = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Игрок');
  await addMember(demo, DEMO_SLUG, user);

  await openMini(page, user, `/mini/events/${event.id}/book`);
  await page.getByRole('button', { name: 'Увеличить' }).click();
  await expect(page.getByRole('group').locator('output')).toHaveText('2');
  await page.getByRole('button', { name: 'Записаться · 2 места · 30,00 Br' }).click();

  await expect(page.getByText('Вы записаны · 2 места')).toBeVisible();
});
