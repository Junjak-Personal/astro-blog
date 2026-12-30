import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const SCREENSHOT_DIR = process.env.WFC_SCREENSHOT_DIR
  ? path.resolve(process.env.WFC_SCREENSHOT_DIR)
  : null;

function maybeScreenshot(name: string): string | null {
  if (!SCREENSHOT_DIR)
    return null;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

function isAllowedConsoleError(text: string, url: string): boolean {
  const isGiscus = /giscus\.app/i.test(url) || /giscus\.app/i.test(text);
  return isGiscus && /404|Failed to load resource/i.test(text);
}

function trackErrors(page: import('@playwright/test').Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isAllowedConsoleError(msg.text(), msg.location().url))
      consoleErrors.push(`${msg.text()} (${msg.location().url})`);
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
}

async function assertNoHorizontalOverflow(page: import('@playwright/test').Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: scrollWidth (${metrics.scrollWidth}) must not exceed innerWidth (${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function canvasMaxStdev(locator: import('@playwright/test').Locator): Promise<number> {
  const png = await locator.screenshot({ type: 'png' });
  const stats = await sharp(png).stats();
  return Math.max(...stats.channels.slice(0, 3).map((ch) => ch.stdev));
}

async function overlayHasVisiblePixels(locator: import('@playwright/test').Locator): Promise<boolean> {
  return locator.evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx || canvas.width === 0 || canvas.height === 0)
      return false;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 10)
        return true;
    }
    return false;
  });
}

const LOCALE_ROUTES = [
  {
    locale: 'ko',
    indexPath: '/playground',
    pagePath: '/playground/wfc-lab/',
    cardHref: '/playground/wfc-lab',
    title: 'WFC 맵 생성기',
  },
  {
    locale: 'en',
    indexPath: '/en/playground',
    pagePath: '/en/playground/wfc-lab/',
    cardHref: '/en/playground/wfc-lab',
    title: 'WFC Map Generator',
  },
  {
    locale: 'jp',
    indexPath: '/jp/playground',
    pagePath: '/jp/playground/wfc-lab/',
    cardHref: '/jp/playground/wfc-lab',
    title: 'WFCマップ生成',
  },
] as const;

test.describe('WFC Lab routes and playground index cards', () => {
  for (const entry of LOCALE_ROUTES) {
    test(`[${entry.locale}] lists card without clipped title and serves ${entry.pagePath} with HTTP 200`, async ({ page }) => {
      const indexRes = await page.goto(entry.indexPath, { waitUntil: 'networkidle' });
      expect(indexRes?.status()).toBe(200);

      const cardLink = page.locator(`a[href="${entry.cardHref}"], a[href="${entry.pagePath}"]`).first();
      await expect(cardLink).toBeVisible();

      const titleEl = cardLink.locator('h3.article-title');
      await expect(titleEl).toHaveText(entry.title);
      const titleMetrics = await titleEl.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      }));
      expect(titleMetrics.scrollWidth).toBeLessThanOrEqual(titleMetrics.clientWidth + 1);
      expect(titleMetrics.scrollHeight).toBeLessThanOrEqual(titleMetrics.clientHeight + 1);

      const thumb = cardLink.locator('img.project-thumbnail');
      await expect(thumb).toBeVisible();
      await thumb.scrollIntoViewIfNeeded();
      await expect.poll(() => thumb.evaluate((el) => {
        const img = el as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      })).toBe(true);

      // Clear index page before attaching strict error listeners so lazy /files/* thumbnails
      // on older playground cards do not leak 404s into the wfc-lab route check.
      await page.goto('about:blank');
      const { consoleErrors, pageErrors } = trackErrors(page);
      const pageRes = await page.goto(entry.pagePath, { waitUntil: 'networkidle' });
      expect(pageRes?.status()).toBe(200);

      const lab = page.getByTestId('wfc-lab');
      await expect(lab).toBeVisible();
      await expect(lab).toHaveAttribute('data-status', 'done');
      await expect(page.locator('.project-info h1')).toHaveText(entry.title);
      await expect(page.getByTestId('wfc-stat-progress')).toHaveText('100%');
      await expect(page.getByTestId('wfc-stat-time')).toContainText('ms');

      const stdev = await canvasMaxStdev(page.getByTestId('wfc-canvas'));
      expect(stdev).toBeGreaterThan(4);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('WFC Lab desktop (1280px) interactive workflow', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('tilesets, overlays, stepping, pinning, seed determinism, export, and dark mode', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chrome', 'Desktop-specific 1280px test');

    const { consoleErrors, pageErrors } = trackErrors(page);
    const res = await page.goto('/playground/wfc-lab/', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    const lab = page.getByTestId('wfc-lab');
    const baseCanvas = page.getByTestId('wfc-canvas');
    const overlayCanvas = page.getByTestId('wfc-overlay');
    await expect(lab).toBeVisible();
    await expect(lab).toHaveAttribute('data-status', 'done');
    await expect(lab).toHaveAttribute('data-cols', '32');
    await expect(lab).toHaveAttribute('data-rows', '20');
    await assertNoHorizontalOverflow(page, 'wfc-lab desktop initial');

    const islandHash = await lab.getAttribute('data-hash');
    expect(await canvasMaxStdev(baseCanvas)).toBeGreaterThan(4);

    const shotIsland = maybeScreenshot('wfc-1280-light-island.png');
    if (shotIsland) {
      await lab.scrollIntoViewIfNeeded();
      await page.screenshot({ path: shotIsland });
    }

    // Switch tileset to Circuit and verify non-blank output + hash change
    await page.getByTestId('wfc-tileset-circuit').click();
    await expect(lab).toHaveAttribute('data-tileset', 'circuit');
    await expect(lab).toHaveAttribute('data-status', 'done');
    const circuitHash = await lab.getAttribute('data-hash');
    expect(circuitHash).not.toBe(islandHash);
    expect(await canvasMaxStdev(baseCanvas)).toBeGreaterThan(4);

    const shotCircuit = maybeScreenshot('wfc-1280-light-circuit.png');
    if (shotCircuit)
      await page.screenshot({ path: shotCircuit });

    // Switch tileset to Town (roads) and verify non-blank output
    await page.getByTestId('wfc-tileset-roads').click();
    await expect(lab).toHaveAttribute('data-tileset', 'roads');
    await expect(lab).toHaveAttribute('data-status', 'done');
    const roadsHash = await lab.getAttribute('data-hash');
    expect(roadsHash).not.toBe(circuitHash);
    expect(await canvasMaxStdev(baseCanvas)).toBeGreaterThan(4);

    const shotRoads = maybeScreenshot('wfc-1280-light-roads.png');
    if (shotRoads)
      await page.screenshot({ path: shotRoads });

    // Return to Island and test seed determinism
    await page.getByTestId('wfc-tileset-island').click();
    await expect(lab).toHaveAttribute('data-tileset', 'island');
    await expect(lab).toHaveAttribute('data-hash', islandHash!);

    const seedInput = page.getByTestId('wfc-seed');
    await seedInput.fill('cedar');
    await expect(lab).toHaveAttribute('data-seed', 'cedar');
    await expect(lab).toHaveAttribute('data-status', 'done');
    const cedarHash = await lab.getAttribute('data-hash');
    expect(cedarHash).not.toBe(islandHash);

    await seedInput.fill('moss');
    await expect(lab).toHaveAttribute('data-seed', 'moss');
    await expect(lab).toHaveAttribute('data-hash', islandHash!);

    // Restart -> Step -> Entropy heatmap overlay -> Complete
    await page.getByTestId('wfc-restart').click();
    await expect(lab).toHaveAttribute('data-status', 'running');
    await expect(page.getByTestId('wfc-stat-steps')).toHaveText('0');

    await page.getByTestId('wfc-step').click();
    await expect(page.getByTestId('wfc-stat-steps')).toHaveText('1');
    for (let i = 0; i < 6; i += 1)
      await page.getByTestId('wfc-step').click();
    await expect(page.getByTestId('wfc-stat-steps')).toHaveText('7');

    const heatmapToggle = page.getByTestId('wfc-heatmap');
    await heatmapToggle.check();
    await expect(heatmapToggle).toBeChecked();
    await expect.poll(() => overlayHasVisiblePixels(overlayCanvas)).toBe(true);

    const shotEntropy = maybeScreenshot('wfc-1280-light-entropy.png');
    if (shotEntropy)
      await page.screenshot({ path: shotEntropy });

    await page.getByTestId('wfc-complete').click();
    await expect(lab).toHaveAttribute('data-status', 'done');
    await expect(page.getByTestId('wfc-stat-progress')).toHaveText('100%');
    await heatmapToggle.uncheck();

    // Cell pin popover: open by clicking center of overlay canvas, pick a tile, verify pin count & clear
    const box = await overlayCanvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
    const picker = page.getByTestId('wfc-picker');
    await expect(picker).toBeVisible();
    await assertNoHorizontalOverflow(page, 'wfc-lab desktop picker open');

    await picker.locator('button[data-tile]').first().click();
    await expect(picker).toBeHidden();
    await expect(lab).toHaveAttribute('data-pins', '1');
    await expect(page.getByTestId('wfc-clear-pins')).toBeVisible();

    await page.getByTestId('wfc-clear-pins').click();
    await expect(lab).toHaveAttribute('data-pins', '0');

    // Weight slider changes output
    const weightSlider = page.getByTestId('wfc-weight-0');
    await weightSlider.fill('80');
    await expect(page.getByTestId('wfc-weight-value-0')).not.toHaveText('×1.0');
    await page.getByTestId('wfc-weights-reset').click();
    await expect(page.getByTestId('wfc-weight-value-0')).toHaveText('×1.0');

    // PNG export triggers download
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('wfc-export').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^wfc-island-moss-\d+x\d+\.png$/);

    // Dark mode check & screenshots
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await page.waitForTimeout(120);
    await assertNoHorizontalOverflow(page, 'wfc-lab desktop dark');
    expect(await canvasMaxStdev(baseCanvas)).toBeGreaterThan(4);

    const shotDarkIsland = maybeScreenshot('wfc-1280-dark-island.png');
    if (shotDarkIsland)
      await page.screenshot({ path: shotDarkIsland });

    await page.getByTestId('wfc-tileset-circuit').click();
    await expect(lab).toHaveAttribute('data-tileset', 'circuit');
    await page.waitForTimeout(80);
    const shotDarkCircuit = maybeScreenshot('wfc-1280-dark-circuit.png');
    if (shotDarkCircuit)
      await page.screenshot({ path: shotDarkCircuit });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('WFC Lab mobile (375×667 touch) workflow', () => {
  test.use({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
  });

  test('renders reduced grid, zero horizontal overflow, touch pin popover, overlays, and dark mode', async ({ page }) => {
    const { consoleErrors, pageErrors } = trackErrors(page);
    const res = await page.goto('/playground/wfc-lab/', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    const lab = page.getByTestId('wfc-lab');
    const baseCanvas = page.getByTestId('wfc-canvas');
    const overlayCanvas = page.getByTestId('wfc-overlay');
    await expect(lab).toBeVisible();
    await expect(lab).toHaveAttribute('data-status', 'done');
    await expect(lab).toHaveAttribute('data-cols', '16');
    await expect(lab).toHaveAttribute('data-rows', '10');
    await assertNoHorizontalOverflow(page, 'wfc-lab mobile 375 initial');

    // Seed input font size >= 16px on mobile to avoid iOS auto-zoom
    const seedFontSize = await page.getByTestId('wfc-seed').evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
    expect(seedFontSize).toBeGreaterThanOrEqual(16);

    expect(await canvasMaxStdev(baseCanvas)).toBeGreaterThan(4);

    const shotMobileLight = maybeScreenshot('wfc-375-light-island.png');
    if (shotMobileLight)
      await lab.screenshot({ path: shotMobileLight });

    // Switch tilesets on mobile
    await page.getByTestId('wfc-tileset-circuit').tap();
    await expect(lab).toHaveAttribute('data-tileset', 'circuit');
    await expect(lab).toHaveAttribute('data-status', 'done');
    await assertNoHorizontalOverflow(page, 'wfc-lab mobile 375 circuit');
    expect(await canvasMaxStdev(baseCanvas)).toBeGreaterThan(4);

    await page.getByTestId('wfc-tileset-island').tap();
    await expect(lab).toHaveAttribute('data-tileset', 'island');

    // Restart, step, enable entropy heatmap on mobile
    await page.getByTestId('wfc-restart').tap();
    await expect(lab).toHaveAttribute('data-status', 'running');
    await page.getByTestId('wfc-step').tap();
    await page.getByTestId('wfc-step').tap();
    await page.getByTestId('wfc-step').tap();
    await expect(page.getByTestId('wfc-stat-steps')).toHaveText('3');

    await page.getByTestId('wfc-heatmap').check();
    await expect.poll(() => overlayHasVisiblePixels(overlayCanvas)).toBe(true);
    await assertNoHorizontalOverflow(page, 'wfc-lab mobile 375 heatmap');

    const shotMobileEntropy = maybeScreenshot('wfc-375-light-entropy.png');
    if (shotMobileEntropy)
      await lab.screenshot({ path: shotMobileEntropy });

    await page.getByTestId('wfc-complete').tap();
    await expect(lab).toHaveAttribute('data-status', 'done');
    await page.getByTestId('wfc-heatmap').uncheck();

    // Touch tap on canvas opens pin popover without overflowing 375px width
    await overlayCanvas.scrollIntoViewIfNeeded();
    await overlayCanvas.tap();
    const picker = page.getByTestId('wfc-picker');
    await expect(picker).toBeVisible();
    await assertNoHorizontalOverflow(page, 'wfc-lab mobile 375 picker open');

    await picker.locator('button[data-tile]').first().tap();
    await expect(picker).toBeHidden();
    await expect(lab).toHaveAttribute('data-pins', '1');

    await page.getByTestId('wfc-clear-pins').tap();
    await expect(lab).toHaveAttribute('data-pins', '0');

    // Dark mode on mobile
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await page.waitForTimeout(120);
    await assertNoHorizontalOverflow(page, 'wfc-lab mobile 375 dark');

    const shotMobileDark = maybeScreenshot('wfc-375-dark-island.png');
    if (shotMobileDark)
      await lab.screenshot({ path: shotMobileDark });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
