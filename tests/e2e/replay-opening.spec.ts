import { devices, expect, test } from '@playwright/test';

test.skip(!process.env.REPLAY_DATABASE_URL && !process.env.TEST_BASE_URL, 'Requires a running replay service with PostgreSQL');

for (const [name, device] of [
  ['desktop', devices['Desktop Chrome']],
  ['mobile', devices['Pixel 7']]
] as const) {
  test(`opening candles are visible before any decision on slow ${name}`, async ({ browser, baseURL }, info) => {
    test.setTimeout(150_000);
    const context = await browser.newContext({ ...device, baseURL, locale: 'zh-CN' });
    try {
      const page = await context.newPage();
      const network = await context.newCDPSession(page);
      await network.send('Network.enable');
      await network.send('Network.setCacheDisabled', { cacheDisabled: true });
      await network.send('Network.emulateNetworkConditions', {
        offline: false, latency: 400, downloadThroughput: 128 * 1024, uploadThroughput: 48 * 1024,
        connectionType: 'cellular3g'
      });

      const commands: string[] = [];
      page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/replay') {
          commands.push(request.postDataJSON().type);
        }
      });
      await page.goto('/replay', { waitUntil: 'commit' });
      await expect(page.getByRole('status').filter({ hasText: '正在加载本局 K 线' })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByText('0 / 12 步', { exact: true })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole('button', { name: '观望', exact: true })).toBeEnabled({ timeout: 15_000 });

      // Inspect the plotted pane itself. A blank canvas with axes also passes a visibility check.
      const pane = page.getByRole('img', { name: 'BTC 历史 K 线及本局买卖点' }).locator('canvas').first();
      const bands = await pane.evaluate((canvas: HTMLCanvasElement) => {
        const { width, height } = canvas;
        const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
        let previous = false, candles = 0;
        for (let x = 0; x < width; x++) {
          let streak = 0, longest = 0;
          for (let y = 0; y < height; y++) {
            const i = (y * width + x) * 4;
            const up = pixels[i] === 130 && pixels[i + 1] === 222 && pixels[i + 2] === 177;
            const down = pixels[i] === 235 && pixels[i + 1] === 135 && pixels[i + 2] === 145;
            streak = up || down ? streak + 1 : 0;
            longest = Math.max(longest, streak);
          }
          // Exclude the thin horizontal last-price line between candles.
          const painted = longest > Math.ceil(devicePixelRatio);
          if (painted && !previous) candles++;
          previous = painted;
        }
        return candles;
      });
      expect(bands).toBe(12);
      expect(commands).toEqual(['open']);
      await page.screenshot({ path: info.outputPath(`opening-${name}.png`), fullPage: true });
    } finally {
      await context.close();
    }
  });
}
