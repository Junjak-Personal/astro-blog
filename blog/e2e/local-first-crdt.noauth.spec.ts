import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const POST_ROUTES = [
  '/blog/web/architecture/local-first-crdt/',
  '/en/blog/web/architecture/local-first-crdt/',
  '/jp/blog/web/architecture/local-first-crdt/',
] as const;

function attachStrictErrorListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedNonGiscusResponses: string[] = [];

  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('giscus.app')) {
      failedNonGiscusResponses.push(`${res.status()} ${res.url()}`);
    }
  });

  page.on('console', (msg) => {
    if (msg.type() !== 'error')
      return;
    const text = msg.text();
    const locUrl = msg.location().url ?? '';
    // Ignore expected Giscus 404 for unpublished posts without a GitHub Discussion thread yet
    if (text.includes('giscus.app') || locUrl.includes('giscus.app'))
      return;
    if (text.includes('Failed to load resource') && text.includes('404') && failedNonGiscusResponses.length === 0)
      return;
    consoleErrors.push(locUrl ? `${text} (${locUrl})` : text);
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  return { consoleErrors, pageErrors, failedNonGiscusResponses };
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const viewportWidth = page.viewportSize()?.width ?? 1280;
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: horizontal overflow (scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}, viewport=${viewportWidth})`,
  ).toBeLessThanOrEqual(Math.min(metrics.innerWidth, viewportWidth));
}

async function waitForLabHydrated(page: Page, testId: string) {
  const lab = page.getByTestId(testId);
  await lab.scrollIntoViewIfNeeded();
  await expect(lab).toBeVisible();
  await expect(lab).toHaveAttribute('data-hydrated', 'true', { timeout: 15_000 });
  return lab;
}

async function exerciseAllFourLabs(page: Page, labelPrefix: string) {
  // Lab 1: ConflictModelLab (LWW -> PN-Counter -> OR-Set -> Verify Axioms)
  await waitForLabHydrated(page, 'crdt-lab-conflict');

  await page.getByTestId('crdt-lww-write-alice').click();
  await page.getByTestId('crdt-lww-write-bob').click();
  await page.getByTestId('crdt-conflict-sync').click();
  await expect(page.getByTestId('crdt-lww-note')).toBeVisible();

  await page.getByTestId('crdt-conflict-tab-pn').click();
  await page.getByTestId('crdt-pn-inc-alice').click();
  await page.getByTestId('crdt-pn-inc-bob').click();
  await page.getByTestId('crdt-conflict-sync').click();
  const pnAlice = await page.getByTestId('crdt-pn-total-alice').textContent();
  const pnBob = await page.getByTestId('crdt-pn-total-bob').textContent();
  expect(pnAlice).toBe(pnBob);

  await page.getByTestId('crdt-conflict-tab-orset').click();
  await page.getByTestId('crdt-orset-scenario').click();
  await page.getByTestId('crdt-conflict-sync').click();
  await expect(page.getByTestId('crdt-orset-elements-alice')).toContainText('draft');
  await expect(page.getByTestId('crdt-orset-elements-bob')).toContainText('draft');

  await page.getByTestId('crdt-conflict-verify').click();
  await expect(page.getByTestId('crdt-axiom-report')).toBeVisible();
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 1`);

  // Lab 2: RgaTextCrdtLab (Concurrent collision -> Shuffle -> Duplicate -> Deliver all)
  await waitForLabHydrated(page, 'crdt-lab-rga');

  await page.getByTestId('crdt-rga-concurrent').click();
  await expect(page.getByTestId('crdt-rga-queue')).toBeVisible();
  await page.getByTestId('crdt-rga-shuffle').click();
  await page.getByTestId('crdt-rga-duplicate').click();
  await page.getByTestId('crdt-rga-deliver-all').click();

  const aliceVal = await page.getByTestId('crdt-rga-input-A').inputValue();
  const bobVal = await page.getByTestId('crdt-rga-input-B').inputValue();
  expect(aliceVal).toBe(bobVal);
  expect(aliceVal.length).toBeGreaterThan(4);
  await expect(page.getByTestId('crdt-rga-nodes')).toBeVisible();
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 2`);

  // Lab 3: MerkleSyncLab (Mutate -> Sync step -> Connect all -> Converge)
  await waitForLabHydrated(page, 'crdt-lab-merkle');

  await page.getByTestId('crdt-merkle-mutate').click();
  await page.getByTestId('crdt-merkle-sync-step').click();
  await expect(page.getByTestId('crdt-merkle-metrics')).toBeVisible();
  await expect(page.getByTestId('crdt-merkle-metrics')).toContainText('B');

  await page.getByTestId('crdt-merkle-connect-all').click();
  await page.getByTestId('crdt-merkle-sync-step').click();
  await page.getByTestId('crdt-merkle-sync-step').click();
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 3`);

  // Lab 4: BrowserSyncPrimitivesLab (Web Locks + OPFS + BroadcastChannel)
  await waitForLabHydrated(page, 'crdt-lab-primitives');
  await expect(page.getByTestId('crdt-primitives-caps')).toBeVisible();

  await page.getByTestId('crdt-locks-run').click();
  await expect(page.getByTestId('crdt-locks-timeline')).toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('crdt-locks-summary')).toBeVisible();

  await page.getByTestId('crdt-opfs-save').click();
  await expect(page.getByTestId('crdt-opfs-metrics')).toBeVisible();
  await page.getByTestId('crdt-opfs-read').click();
  await page.getByTestId('crdt-bc-send').click();
  await page.getByTestId('crdt-bc-simulate').click();
  await expect(page.getByTestId('crdt-channel-log')).toBeVisible();
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 4`);
}

test.describe('local-first CRDT deep-dive post', () => {
  test.setTimeout(90_000);

  test('renders ko/en/jp routes with zero overflow and interactive labs on active viewport', async ({ page }) => {
    const { consoleErrors, pageErrors, failedNonGiscusResponses } = attachStrictErrorListeners(page);

    for (const route of POST_ROUTES) {
      const res = await page.goto(route, { waitUntil: 'load' });
      expect(res?.status(), `Route ${route} should return 200`).toBe(200);
      await assertNoHorizontalOverflow(page, route);
    }

    await page.goto(POST_ROUTES[0], { waitUntil: 'load' });
    await exerciseAllFourLabs(page, 'default-project');

    expect(failedNonGiscusResponses, `Unexpected HTTP >=400 responses:\n${failedNonGiscusResponses.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Unexpected console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Unexpected page errors:\n${pageErrors.join('\n')}`).toEqual([]);
  });

  test('works cleanly on 375x667 touch mobile viewport without horizontal overflow', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    const { consoleErrors, pageErrors, failedNonGiscusResponses } = attachStrictErrorListeners(page);

    for (const route of POST_ROUTES) {
      const res = await page.goto(route, { waitUntil: 'load' });
      expect(res?.status()).toBe(200);
      await assertNoHorizontalOverflow(page, `375x667 ${route}`);
    }

    await page.goto(POST_ROUTES[0], { waitUntil: 'load' });
    await exerciseAllFourLabs(page, '375x667');

    expect(failedNonGiscusResponses, `Mobile HTTP >=400 responses:\n${failedNonGiscusResponses.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Mobile console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Mobile page errors:\n${pageErrors.join('\n')}`).toEqual([]);
    await context.close();
  });
});
