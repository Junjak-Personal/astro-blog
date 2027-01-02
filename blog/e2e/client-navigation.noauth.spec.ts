import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { emulateRocketLoader } from './helpers/rocketLoader';

// data-cfasync 는 빌드가 끝날 때 붙으므로 빌드 결과(astro preview)에서만 뜻이 있다.
//   E2E_BASE_URL=http://localhost:4377 bun x playwright test client-navigation
const SLUGS = ['tokyo-vending', 'dithering-lab', 'fourier-lab', 'pixel-normal-lab'] as const;
const WIDTHS = [375, 1280] as const;

async function expectStarted(page: Page) {
  const islands = page.locator('astro-island[client="load"]');
  await expect(islands.first()).toBeAttached();
  await expect(page.locator('astro-island[client="load"][ssr]')).toHaveCount(0);
}

test.beforeEach(async ({ page, request }) => {
  const html = await (await request.get('/playground/')).text();
  test.skip(html.includes('/@vite/client'), 'needs the production build');
  await emulateRocketLoader(page);
});

for (const width of WIDTHS) {
  test.describe(`behind Rocket Loader ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const slug of SLUGS) {
      test(`${slug} starts from the list and when opened directly`, async ({ page }) => {
        const pageErrors: string[] = [];
        page.on('pageerror', (err) => {
          // 모바일 흉내에서 뷰포트가 바뀌면 Chrome 이 전환 효과만 취소한다. 페이지 이동은 그대로 끝난다.
          if (!err.message.startsWith('Transition was aborted'))
            pageErrors.push(err.message);
        });
        const prefetches: string[] = [];
        page.on('request', (req) => {
          if (req.headers()['sec-purpose'] === 'prefetch' || req.headers().purpose === 'prefetch')
            prefetches.push(req.url());
        });

        await page.goto('/playground/', { waitUntil: 'load' });
        await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
        const card = page.locator(`a[href="/playground/${slug}"]`).first();
        await card.scrollIntoViewIfNeeded();
        await card.hover();
        await page.waitForTimeout(400);
        await card.click();
        await page.waitForURL(new RegExp(`/playground/${slug}/?$`));
        await expectStarted(page);
        expect(await page.evaluate(() => '__sameDocument' in window), 'stayed in ClientRouter').toBe(true);
        expect(prefetches).toEqual([]);

        await page.goto(`/playground/${slug}/`, { waitUntil: 'load' });
        await expectStarted(page);
        expect(pageErrors).toEqual([]);
      });
    }
  });
}
