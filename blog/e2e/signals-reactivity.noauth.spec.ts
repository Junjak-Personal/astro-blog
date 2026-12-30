import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const ROUTES = {
  ko: '/blog/web/reactivity/signals-reactivity/',
  en: '/en/blog/web/reactivity/signals-reactivity/',
  jp: '/jp/blog/web/reactivity/signals-reactivity/',
} as const;

async function assertZeroHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: horizontal overflow detected (scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function waitForLabHydrated(page: Page, testId: string) {
  const lab = page.getByTestId(testId);
  await lab.scrollIntoViewIfNeeded();
  await expect(lab).toBeVisible();
  await page.waitForFunction((id) => {
    const node = document.querySelector(`[data-testid="${id}"]`);
    const island = node?.closest('astro-island');
    return island !== null && island !== undefined && !island.hasAttribute('ssr');
  }, testId);
  return lab;
}

function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error')
      return;
    const text = msg.text();
    // Giscus returns 404 for a brand-new post whose GitHub Discussion does not exist yet.
    if (text.includes('giscus.app') || (text.includes('404') && msg.location().url.includes('giscus.app')))
      return;
    consoleErrors.push(text);
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  return { consoleErrors, pageErrors };
}

test.describe('Signals Reactivity deep-dive post', () => {
  test.setTimeout(90_000);

  test('renders all 4 interactive labs and responds to primary controls without errors', async ({ page, isMobile }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const response = await page.goto(ROUTES.ko, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);
    await assertZeroHorizontalOverflow(page, 'KO initial');

    // Lab 1: GraphPropagationLab
    await waitForLabHydrated(page, 'signals-lab-graph');
    await page.getByTestId('graph-mode-step').click();
    await page.getByTestId('graph-action-a-inc').click();
    const beforeCount = await page.getByTestId('graph-event-count').textContent();
    expect(beforeCount).toMatch(/^1\/\d+/);
    await page.getByTestId('graph-next').click();
    const afterCount = await page.getByTestId('graph-event-count').textContent();
    expect(afterCount).toMatch(/^2\/\d+/);

    await page.getByTestId('graph-preset-dynamic').click();
    await page.getByTestId('graph-mode-auto').click();
    await page.getByTestId('graph-action-toggle').click();
    await expect(page.getByTestId('graph-edge-b-picked')).toBeVisible({ timeout: 10_000 });
    await assertZeroHorizontalOverflow(page, 'KO after Lab 1');

    // Lab 2: GlitchLab
    await waitForLabHydrated(page, 'signals-lab-glitch');
    await page.getByTestId('glitch-run').click();
    await expect(page.getByTestId('glitch-naive-glitches')).not.toHaveText('0', { timeout: 5_000 });
    await expect(page.getByTestId('glitch-pushpull-glitches')).toHaveText('0');
    await expect(page.getByTestId('glitch-pushpull-runs')).toHaveText('2');
    await assertZeroHorizontalOverflow(page, 'KO after Lab 2');

    // Lab 3: RenderHeatmapLab
    await waitForLabHydrated(page, 'signals-lab-heatmap');
    const board = page.getByTestId('heatmap-board');
    await expect(board).toHaveAttribute('data-mode', 'state');
    const cellCount = await board.locator('.hm-cell').count();
    expect(cellCount).toBe(isMobile ? 144 : 576);

    await page.getByTestId('heatmap-mode-signals').click();
    await expect(page.getByTestId('heatmap-board')).toHaveAttribute('data-mode', 'signals');
    await page.waitForTimeout(700);
    await expect(page.getByTestId('heatmap-stat-writes')).not.toHaveText('0');
    await page.getByTestId('heatmap-toggle').click();
    await assertZeroHorizontalOverflow(page, 'KO after Lab 3');

    // Lab 4: SpreadsheetLab
    await waitForLabHydrated(page, 'signals-lab-sheet');
    await page.getByTestId('sheet-input-C2').click();
    await expect(page.getByTestId('sheet-formula-input')).toHaveValue('=A5*(1+C1/100)');
    await expect(page.getByTestId('sheet-arrow')).toHaveCount(3);

    await page.getByTestId('sheet-make-cycle').click();
    await expect(page.getByTestId('sheet-cell-E1')).toHaveAttribute('data-kind', 'error');
    await expect(page.getByTestId('sheet-cell-F2')).toHaveAttribute('data-kind', 'error');

    await page.getByTestId('signals-lab-sheet-reset').click();
    await page.getByTestId('sheet-make-error').click();
    await expect(page.getByTestId('sheet-cell-F1')).toHaveAttribute('data-kind', 'error');
    await expect(page.getByTestId('sheet-cell-F2')).toHaveAttribute('data-kind', 'error');
    await assertZeroHorizontalOverflow(page, 'KO after Lab 4');

    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('\n')}`).toEqual([]);
  });

  test('serves ko, en, and jp routes with 200 and zero horizontal overflow on 375x667 touch and 1280 desktop', async ({ browser }) => {
    const viewports = [
      { label: '375-touch', opts: { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
      { label: '1280-desktop', opts: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 } },
    ] as const;

    for (const vp of viewports) {
      const context = await browser.newContext(vp.opts);
      const page = await context.newPage();
      const { consoleErrors, pageErrors } = attachErrorCollectors(page);

      for (const [locale, route] of Object.entries(ROUTES)) {
        const res = await page.goto(route, { waitUntil: 'networkidle' });
        expect(res?.status(), `${locale} (${vp.label}) status`).toBe(200);
        await assertZeroHorizontalOverflow(page, `${locale} ${vp.label}`);
        await expect(page.getByTestId('signals-lab-graph')).toBeVisible();
      }

      expect(consoleErrors, `${vp.label} console errors: ${consoleErrors.join('\n')}`).toEqual([]);
      expect(pageErrors, `${vp.label} page errors: ${pageErrors.join('\n')}`).toEqual([]);
      await context.close();
    }
  });
});
