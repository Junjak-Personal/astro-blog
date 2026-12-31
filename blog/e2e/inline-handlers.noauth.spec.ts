import type { Page } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';
import { emulateRocketLoader, fetchRocketLoader } from './helpers/rocketLoader';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const DIARY = '/blog/diary/25-01-tokyo/01_01-20';

/** 목록을 연 뒤 링크를 눌러 ClientRouter 로 들어간다. 목록에 스크립트가 다 실행된 다음에 누른다. */
async function openFromList(page: Page, list: string, path: string) {
  await page.goto(list, { waitUntil: 'load' });
  await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
  const link = page.locator(`a[href="${path}"]`).first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await page.waitForURL(new RegExp(`${path}/?$`));
  expect(await page.evaluate(() => '__sameDocument' in window), 'stayed in ClientRouter').toBe(true);
}

function sourcePath(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => {
    const img = el as HTMLImageElement;
    return img.complete && img.naturalWidth > 0 ? decodeURIComponent(new URL(img.currentSrc).pathname) : 'not loaded';
  });
}

test.describe('with the real Rocket Loader', () => {
  let rocketLoader: string | null = null;
  test.beforeAll(async () => {
    rocketLoader = await fetchRocketLoader();
  });

  for (const path of ['/project/crowfoot', '/project/memo', '/project/pic-blog', DIARY, '/playground/zorn-test']) {
    test(`${path} finishes loading`, async ({ page, request }) => {
      test.skip(!rocketLoader, 'the production Rocket Loader script is not reachable');
      test.skip((await (await request.get(`${path}/`)).text()).includes('/@vite/client'), 'needs the production build');
      await emulateRocketLoader(page, rocketLoader ?? undefined);
      // 큰 원본 동영상과 외부 요청을 기다리지 않는다
      await page.route(/\.(?:mov|mp4)$|^https?:\/\/(?!localhost)/i, (route) => route.abort());
      await page.goto(`${path}/`, { waitUntil: 'commit' });
      await expect.poll(() => page.evaluate(() => document.readyState)).toBe('complete');
    });
  }
});

test.describe('broken images', () => {
  const COVER = 'img[data-lightbox]';

  test('show the fallback image when the page is opened directly', async ({ page }) => {
    await page.route('**/images/project/crowfoot/**', (route) => route.abort());
    await page.goto('/project/crowfoot/', { waitUntil: 'load' });
    await expect.poll(() => sourcePath(page, COVER)).toBe('/fallbackImg.svg');
  });

  test('show the fallback image after entering from the list', async ({ page }) => {
    await page.route('**/images/project/crowfoot/**', (route) => route.abort());
    await openFromList(page, '/project/', '/project/crowfoot');
    await expect.poll(() => sourcePath(page, COVER)).toBe('/fallbackImg.svg');
  });

  test('show the fallback image when they fail before the script runs', async ({ page }) => {
    await page.route('**/images/project/crowfoot/**', (route) => route.abort());
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/_astro/*.js', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/project/crowfoot/', { waitUntil: 'commit' });
    await expect.poll(() => page.locator(COVER).first().evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth === 0)).toBe(true);
    release();
    await expect.poll(() => sourcePath(page, COVER)).toBe('/fallbackImg.svg');
  });

  test('try the original before the fallback image', async ({ page, request }) => {
    await page.route('**/files/**', (route) => /-(?:480|960|1600)\.webp$/.test(route.request().url())
      ? route.abort()
      : route.fulfill({ contentType: 'image/png', body: PIXEL }));
    // 화면에서는 곧바로 바뀌므로 기대값은 서버가 준 HTML 에서 읽는다
    const original = (await (await request.get('/project/blog/')).text()).match(/data-full="([^"]+)"/)?.[1];
    expect(original).toBeTruthy();
    await page.goto('/project/blog/', { waitUntil: 'load' });
    const image = page.locator('img[data-lightbox][data-full]').first();
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => sourcePath(page, 'img[data-lightbox][data-full]')).toBe(original);
  });

  for (const entry of ['directly', 'from the list'] as const) {
    test(`scrapbook photos use the original (${entry})`, async ({ page }) => {
      await page.route('**/files/**', (route) => /-480\.webp$/.test(route.request().url())
        ? route.abort()
        : route.fulfill({ contentType: 'image/png', body: PIXEL }));
      if (entry === 'directly') {
        await page.goto(`${DIARY}/`, { waitUntil: 'load' });
      }
      else {
        // 목록은 나눠서 보여 주므로 링크를 만들어 누른다
        await page.goto('/blog/', { waitUntil: 'load' });
        await page.evaluate((path) => {
          const link = document.createElement('a');
          link.href = path;
          document.body.append(link);
          link.click();
        }, DIARY);
        await page.waitForURL(new RegExp(`${DIARY}/?$`));
      }
      const photo = page.locator('[data-polaroid-card] img').first();
      await photo.scrollIntoViewIfNeeded();
      await expect.poll(() => sourcePath(page, '[data-polaroid-card] img')).toMatch(/\/files\/.*(?<!-480)\.webp$/);
    });
  }
});

test('video player menu buttons still work', async ({ page }) => {
  await page.route(/\.mov$/i, (route) => route.abort());
  await page.goto('/playground/zorn-test/', { waitUntil: 'load' });
  const player = page.locator('#zorn-player-Junjak222');
  const press = (name: string | RegExp) => player.locator('button', { hasText: name }).first().evaluate((el) => (el as HTMLElement).click());
  const shown = (id: string) => player.locator(id).evaluate((el) => (el as HTMLElement).style.display);

  await press('Speed');
  expect(await shown('#zorn-menu-playbackrate')).toBe('flex');
  expect(await shown('#zorn-menu-primary')).toBe('none');
  await press(/^2x/);
  expect(await player.locator('video').evaluate((el) => (el as HTMLVideoElement).playbackRate)).toBe(2);
  expect(await shown('#zorn-menu-playbackrate')).toBe('none');
  await press('Subtitles');
  expect(await shown('#zorn-menu-subtitles')).toBe('flex');
});
