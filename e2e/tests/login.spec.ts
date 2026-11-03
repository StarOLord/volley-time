import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { addMember, demoOrg, newTgUser } from '../helpers';

/* Вход в кабинет организатора. В E2E вместо окна Telegram — локальный вход по Telegram id
   (NEXT_PUBLIC_DEV_LOGIN_TG_ID): тот же POST → cookie-сессия → middleware /cabinet/*. */

test('владелец входит и выбирает организацию', async ({ page }) => {
  await page.goto('/cabinet');
  await expect(page).toHaveURL(/\/login/); // без сессии middleware ведёт на вход

  await page.getByLabel('Telegram id · локальный вход').fill(String(OWNER_TG_ID));
  await page.getByRole('button', { name: 'Войти через Telegram' }).click();

  await expect(page.getByRole('heading', { name: 'Выберите организацию' })).toBeVisible();
  await page.getByRole('button', { name: /VolleyTime Минск/ }).click();

  await expect(page).toHaveURL(/\/cabinet/);
  await expect(page.getByText('VolleyTime Минск').first()).toBeVisible();
});

/** Вход по Telegram id на уже открытой странице /login. */
async function devLogin(page: import('@playwright/test').Page, tgId: number) {
  await page.getByLabel('Telegram id · локальный вход').fill(String(tgId));
  await page.getByRole('button', { name: 'Войти через Telegram' }).click();
}

test('новичок без групп видит выбор роли, а не отказ', async ({ page }) => {
  const user = newTgUser('Новичок');
  await page.goto('/login');
  await devLogin(page, user.id);

  await expect(page.getByRole('heading', { name: 'Добро пожаловать' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Организовать группу/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Найти, где поиграть/ })).toBeVisible();
});

test('игрок в группе видит свои группы и Mini App', async ({ page }) => {
  const user = newTgUser('Игрок');
  await addMember(await demoOrg(OWNER_TG_ID, DEMO_SLUG), DEMO_SLUG, user);
  await page.goto('/login');
  await devLogin(page, user.id);

  await expect(page.getByRole('heading', { name: 'Ваши группы' })).toBeVisible();
  await expect(page.getByRole('link', { name: /VolleyTime Минск/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Открыть Mini App' })).toBeVisible();
});

test('организатор с лендинга сразу создаёт организацию и попадает в кабинет', async ({ page }) => {
  const user = newTgUser('Организатор');
  await page.goto('/');
  await page.getByRole('link', { name: 'Создать группу бесплатно' }).first().click();
  await expect(page).toHaveURL(/\/login\?intent=organizer/);
  await devLogin(page, user.id);

  await expect(page.getByRole('heading', { name: 'Новая организация' })).toBeVisible();
  const name = `E2E клуб ${user.id % 100_000}`;
  await page.getByLabel('Название').fill(name);
  await page.getByLabel('Город').fill('Минск');
  await page.getByRole('button', { name: 'Создать организацию' }).click();

  await expect(page).toHaveURL(/\/cabinet/);
  await expect(page.getByText(name).first()).toBeVisible();
});
