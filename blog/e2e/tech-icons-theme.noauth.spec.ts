import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

type Theme = 'light' | 'dark';

const VIEWPORTS = [
  { width: 375, height: 667 },
  { width: 1280, height: 800 },
] as const;
const THEMES: Theme[] = ['light', 'dark'];

/** 저장된 테마는 첫 진입에만 심는다. 매 이동마다 심으면 토글한 값이 덮인다 */
async function storeTheme(page: Page, theme: Theme) {
  await page.addInitScript((value) => {
    if (!localStorage.getItem('theme'))
      localStorage.setItem('theme', value);
  }, theme);
}

/** client:visible 카드가 모두 화면에 들어와 hydrate 될 때까지 내려간다 */
async function hydrateAll(page: Page) {
  const islands = page.locator('astro-island[client="visible"]:has(.tech-icon)');
  const count = await islands.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await islands.nth(i).scrollIntoViewIfNeeded();
    await expect(islands.nth(i)).not.toHaveAttribute('ssr');
  }
}

/** 화면에 보이는 아이콘 중 테마와 맞지 않는 것 */
function wrongIcons(page: Page, theme: Theme) {
  return page.evaluate((want) => {
    const other = want === 'light' ? '/tech-stack/dark/' : '/tech-stack/light/';
    // 두 테마가 같은 파일을 쓰는 컬러 로고
    const shared = /\/(?:naive-ui\.svg|handsontable\.png)$/;
    return [...document.querySelectorAll('.tech-icon')].flatMap((box) => {
      const shown = [...box.querySelectorAll('img')].filter((img) => getComputedStyle(img).display !== 'none');
      const srcs = shown.map((img) => img.getAttribute('src') ?? '');
      const ok = srcs.length === 1 && srcs[0] !== '' && (!srcs[0].includes(other) || shared.test(srcs[0]));
      return ok ? [] : [srcs.join(' + ') || '(none)'];
    });
  }, theme);
}

async function expectThemedIcons(page: Page, theme: Theme) {
  await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
  expect(await page.locator('.tech-icon').count()).toBeGreaterThan(0);
  expect(await wrongIcons(page, theme)).toEqual([]);
}

/**
 * 아이콘을 실제 배경색 위에 그려, 배경과 구분되는(명암비 1.5 이상) 픽셀이 5% 미만인 것을 찾는다.
 * 반대 테마 아이콘은 명암비가 약 1.1~1.2 라서 0% 로 나온다.
 */
function invisibleIcons(page: Page) {
  return page.evaluate(async () => {
    const luminance = (r: number, g: number, b: number) => {
      const [lr, lg, lb] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
    };
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx)
      throw new Error('no 2d context');
    const bad: string[] = [];
    for (const box of document.querySelectorAll('.tech-icon')) {
      const img = [...box.querySelectorAll('img')].find((el) => getComputedStyle(el).display !== 'none');
      if (!img) {
        bad.push('(none)');
        continue;
      }
      img.loading = 'eager';
      await img.decode().catch(() => bad.push(`load failed: ${img.src}`));
      ctx.fillStyle = getComputedStyle(box).backgroundColor;
      ctx.fillRect(0, 0, 48, 48);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      const base = luminance(r, g, b);
      ctx.drawImage(img, 0, 0, 48, 48);
      const { data } = ctx.getImageData(0, 0, 48, 48);
      let distinct = 0;
      for (let i = 0; i < data.length; i += 4) {
        const l = luminance(data[i], data[i + 1], data[i + 2]);
        if ((Math.max(l, base) + 0.05) / (Math.min(l, base) + 0.05) >= 1.5)
          distinct++;
      }
      if (distinct / (48 * 48) < 0.05)
        bad.push(img.src);
    }
    return bad;
  });
}

test.describe('tech stack icons follow the theme', () => {
  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      for (const path of ['/playground/', '/project/', '/about/']) {
        test(`${path} ${theme} ${viewport.width}: every icon matches and stands out`, async ({ page }) => {
          await page.setViewportSize(viewport);
          await storeTheme(page, theme);
          await page.goto(path);
          await hydrateAll(page);
          if (path === '/about/') {
            await page.locator('.chronicle').scrollIntoViewIfNeeded();
            await expect(page.locator('astro-island[ssr]:has(.chronicle), .chronicle astro-island[ssr]')).toHaveCount(0);
            const closed = page.locator('.chronicle .collapsible button[aria-expanded="false"]');
            while (await closed.count() > 0)
              await closed.first().click();
            expect(await page.locator('.project-card-content .tech-icon').count()).toBeGreaterThan(0);
          }
          await expectThemedIcons(page, theme);
          expect(await invisibleIcons(page)).toEqual([]);
        });
      }
    }
  }

  test('server HTML shows the right icons before any island hydrates', async ({ page }) => {
    await page.route(/\.(?:js|mjs|tsx?)(?:\?|$)/, (route) => route.abort());
    await storeTheme(page, 'light');
    await page.goto('/playground/', { waitUntil: 'domcontentloaded' });
    await expectThemedIcons(page, 'light');
  });

  for (const theme of THEMES) {
    test(`system ${theme} with nothing stored`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/playground/');
      await hydrateAll(page);
      await expectThemedIcons(page, theme);
    });
  }

  test('toggling updates hydrated cards and cards that hydrate later', async ({ page }) => {
    await storeTheme(page, 'dark');
    await page.goto('/playground/');
    const toggle = page.getByTestId('theme-toggle-click');
    await expect(page.locator('astro-island[ssr]:has([data-testid="theme-toggle-click"])')).toHaveCount(0);
    await toggle.click();
    await expectThemedIcons(page, 'light');
    await hydrateAll(page);
    await expectThemedIcons(page, 'light');
    await page.evaluate(() => window.scrollTo(0, 0));
    await toggle.click();
    await expectThemedIcons(page, 'dark');
  });

  test('client-side navigation into the list', async ({ page }) => {
    await storeTheme(page, 'light');
    await page.goto('/project/');
    await hydrateAll(page);
    await page.evaluate(() => {
      Object.assign(window, { __sameDocument: true });
      const link = document.createElement('a');
      link.href = '/playground/';
      document.body.append(link);
      link.click();
    });
    await page.waitForURL('**/playground/');
    await expect(page.locator('.project-article')).not.toHaveCount(0);
    expect(await page.evaluate(() => '__sameDocument' in window)).toBe(true);
    await hydrateAll(page);
    await expectThemedIcons(page, 'light');
  });
});
