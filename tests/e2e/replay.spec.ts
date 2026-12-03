import { test, expect, type BrowserContext, type Page } from '@playwright/test';

test.skip(!process.env.REPLAY_DATABASE_URL, 'Requires the replay PostgreSQL schema');
const post = (ctx: BrowserContext, body: object) => ctx.request.post('/api/replay', { data: body });
async function move(page: Page, label: string, step: number) {
  await page.getByRole('button', { name: label, exact: true }).click();
  if (step === 12) await expect(page.getByRole('heading', { name: '本局结果' })).toBeVisible();
  else await expect(page.getByText(`${step} / 12 步`, { exact: true })).toBeVisible();
}
test('two anonymous browsers resume, finish, and compare a shared daily replay', async ({ browser, baseURL, page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '开始今日复盘' }).click();
  await expect(page.getByText('0 / 12 步')).toBeVisible();
  await expect(page.getByRole('button', { name: '卖出', exact: true })).toBeDisabled();
  await move(page, '买入', 1);
  const url = page.url();
  const storage = await page.context().storageState();
  const resumed = await browser.newContext({ baseURL, storageState: storage });
  const again = await resumed.newPage();
  await again.goto(url);
  await expect(again.getByText('1 / 12 步')).toBeVisible();
  await expect(again.getByRole('button', { name: '买入', exact: true })).toBeDisabled();
  await move(again, '卖出', 2);
  for (let step = 3; step <= 12; step++) await move(again, '观望', step);
  const share = await again.getByLabel('邀请好友挑战同一段行情').inputValue();
  const other = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const friend = await other.newPage();
  await friend.goto(share);
  await expect(friend.getByText('0 / 12 步')).toBeVisible();
  const vs = new URL(share).searchParams.get('vs');
  const initial = await (await post(other, { type: 'open', vs })).json();
  expect(initial.bars).toHaveLength(12);
  expect(initial.result).toBeNull();
  expect(initial.opponent).toBeNull();
  expect(initial.actions).toEqual([]);
  expect(initial.bars.flat()).toHaveLength(48);
  for (let step = 1; step <= 12; step++) await move(friend, '观望', step);
  await expect(friend.getByRole('heading', { name: '逐步对比' })).toBeVisible();
  const rows = friend.locator('.replay-results tbody tr');
  await expect(rows).toHaveCount(12);
  await expect(rows.first().locator('td').nth(2)).toHaveText('观望');
  await expect(rows.first().locator('td').nth(3)).toHaveText('买入');
  expect(await friend.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const ownShare = await friend.getByLabel('邀请好友挑战同一段行情').inputValue();
  expect(ownShare).not.toBe(share);
  await again.goto(ownShare);
  await expect(again.getByRole('heading', { name: '逐步对比' })).toBeVisible();
  await resumed.close(); await other.close();
});

test('concurrent requests advance once and private progress persists', async ({ context, browser, baseURL }) => {
  const state = await (await post(context, { type: 'open' })).json();
  expect(state.actions).toEqual([]);
  const move = { type: 'move', day: state.day, step: 0, action: 'buy' };
  const results = await Promise.all([post(context, move), post(context, move)]);
  for (const result of results) {
    expect(result.status()).toBe(200);
    expect((await result.json()).actions).toEqual(['buy']);
  }
  expect((await post(context, { ...move, action: 'hold' })).status()).toBe(409);
  expect((await post(context, { ...move, step: 1 })).status()).toBe(409);
  expect((await post(context, { type: 'open', day: '2025-02-30' })).status()).toBe(400);
  const stranger = await browser.newContext({ baseURL });
  expect((await post(stranger, move)).status()).toBe(401);
  const independent = await (await post(stranger, { type: 'open', day: state.day })).json();
  expect(independent.actions).toEqual([]);
  expect(independent.bars).toHaveLength(12);
  await stranger.close();
});
