import { expect, test } from '@playwright/test';
import { newTgUser, openMini, signInitData } from '../helpers';
import { API_URL } from '../env';

/* Вход в Mini App: логина нет — личность приходит из initData, подписанного ботом.
   openMini() кладёт в страницу объект Telegram.WebApp с initData, подписанным тестовым бот-токеном. */

test('новый пользователь входит по initData и видит, что он пока не в группе', async ({ page }) => {
  await openMini(page, newTgUser('Новичок'));
  await expect(page.getByText('Вы пока не в группе')).toBeVisible();
});

test('initData с чужой подписью не принимается', async ({ request }) => {
  const forged = signInitData(newTgUser()).replace(/hash=[0-9a-f]+/, `hash=${'0'.repeat(64)}`);
  const r = await request.post(`${API_URL}/api/v1/auth/telegram/webapp`, { data: { initData: forged } });
  expect(r.status()).toBe(401);
});
