import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const POST_ROUTES = [
  '/blog/web/performance/main-thread-scheduling-inp/',
  '/en/blog/web/performance/main-thread-scheduling-inp/',
  '/jp/blog/web/performance/main-thread-scheduling-inp/',
] as const;

const LIST_CHECKS = [
  { listRoute: '/blog/', title: '메인 스레드 스케줄링과 INP', hrefPart: '/blog/web/performance/main-thread-scheduling-inp' },
  { listRoute: '/en/blog/', title: 'Main Thread Scheduling & INP', hrefPart: '/en/blog/web/performance/main-thread-scheduling-inp' },
  { listRoute: '/jp/blog/', title: 'メインスレッドのスケジューリングとINP', hrefPart: '/jp/blog/web/performance/main-thread-scheduling-inp' },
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
    if (text.includes('giscus.app') || locUrl.includes('giscus.app'))
      return;
    if (text.includes('Failed to load resource') && text.includes('404') && failedNonGiscusResponses.length === 0)
      return;
    consoleErrors.push(locUrl ? `${text} (${locUrl})` : text);
  });

  page.on('pageerror', (err) => {
    if (!err.message.startsWith('Transition was aborted'))
      pageErrors.push(err.message);
  });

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

async function assertProseRendering(page: Page, label: string) {
  const checks = await page.evaluate(() => {
    const entry = document.querySelector('.article-entry');
    if (!entry)
      return null;

    const brInParagraphs = entry.querySelectorAll('p br').length;
    const katexBlocks = entry.querySelectorAll('.katex-display').length;
    const katexErrors = entry.querySelectorAll('.katex-error').length;
    const mermaidSvgs = Array.from(entry.querySelectorAll('[data-mermaid-static] svg'));
    const validMermaids = mermaidSvgs.filter((svg) => {
      const rect = svg.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }).length;
    const codeBlocks = entry.querySelectorAll('.expressive-code, pre code').length;
    const rawBoldTokens = Array.from(entry.querySelectorAll('p, li'))
      .filter((el) => !el.closest('.sched-lab'))
      .filter((el) => /\*\*/.test(el.textContent ?? ''))
      .length;

    const tocLinks = Array.from(entry.querySelectorAll<HTMLAnchorElement>('.toc-lists a'));
    const brokenTocLinks = tocLinks
      .filter((a) => {
        const hash = a.getAttribute('href')?.replace(/^#/, '') ?? '';
        return !hash || !document.getElementById(hash);
      })
      .map((a) => `${a.textContent} -> ${a.getAttribute('href')}`);

    const toc = entry.querySelector('.post-table-of-contents');
    const firstQuote = entry.querySelector('blockquote');
    const quoteAboveToc = Boolean(
      toc && firstQuote && (firstQuote.compareDocumentPosition(toc) & Node.DOCUMENT_POSITION_FOLLOWING),
    );

    return {
      brInParagraphs,
      katexBlocks,
      katexErrors,
      mermaidTotal: mermaidSvgs.length,
      validMermaids,
      codeBlocks,
      rawBoldTokens,
      tocLinkCount: tocLinks.length,
      brokenTocLinks,
      quoteAboveToc,
    };
  });

  expect(checks, `${label}: .article-entry missing`).not.toBeNull();
  expect(checks!.brInParagraphs, `${label}: expected hard line break <br> tags in paragraphs`).toBeGreaterThanOrEqual(10);
  expect(checks!.katexBlocks, `${label}: expected >= 4 KaTeX display formulas`).toBeGreaterThanOrEqual(4);
  expect(checks!.katexErrors, `${label}: zero KaTeX parse errors`).toBe(0);
  expect(checks!.mermaidTotal, `${label}: expected static Mermaid diagrams`).toBeGreaterThanOrEqual(3);
  expect(checks!.validMermaids, `${label}: Mermaid SVGs should render with non-zero size`).toBeGreaterThanOrEqual(3);
  expect(checks!.codeBlocks, `${label}: expected code blocks`).toBeGreaterThanOrEqual(4);
  expect(checks!.rawBoldTokens, `${label}: zero unparsed ** bold markers in prose`).toBe(0);
  expect(checks!.tocLinkCount, `${label}: TOC should contain links`).toBeGreaterThanOrEqual(10);
  expect(checks!.brokenTocLinks, `${label}: all TOC links should resolve to real heading ids`).toEqual([]);
  expect(checks!.quoteAboveToc, `${label}: AI notice blockquote must appear directly above TableOfContents`).toBe(true);
}

async function exerciseAllFourLabs(page: Page, labelPrefix: string) {
  // Lab 1: EventLoopInpLab — test Microtask Starvation step-by-step
  await waitForLabHydrated(page, 'sched-lab-event-loop');
  await page.getByTestId('sched-loop-preset-microtask-starvation').click();
  for (let i = 0; i < 12; i += 1) {
    const stepBtn = page.getByTestId('sched-loop-step');
    if (await stepBtn.isDisabled())
      break;
    await stepBtn.click();
  }
  await expect(page.getByTestId('sched-loop-inp-pres')).toContainText('236ms');
  await page.getByTestId('sched-loop-add-click').click();
  await page.getByTestId('sched-loop-step').click();
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 1`);

  // Lab 2: TaskYieldLab — run Sync Blocking and scheduler.yield(), click Input Probe
  await waitForLabHydrated(page, 'sched-lab-task-yield');
  await expect(page.getByTestId('sched-yield-support-badge')).toBeVisible();

  await page.getByTestId('sched-yield-strategy-sync').click();
  await page.getByTestId('sched-yield-run').click();
  await page.getByTestId('sched-yield-probe-btn').click();
  await expect(page.getByTestId('sched-yield-total-ms')).toContainText('ms', { timeout: 15_000 });
  await expect(page.getByTestId('sched-yield-frame-strip').locator('rect').first()).toBeVisible();

  await page.getByTestId('sched-yield-strategy-yield').click();
  await page.getByTestId('sched-yield-run').click();
  await page.getByTestId('sched-yield-probe-btn').click();
  await expect(page.getByTestId('sched-yield-count')).not.toHaveText('—', { timeout: 15_000 });
  const yieldCountText = await page.getByTestId('sched-yield-count').textContent();
  expect(Number(yieldCountText)).toBeGreaterThan(0);
  await expect(page.getByTestId('sched-yield-probe-readout')).toBeVisible();
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 2`);

  // Lab 3: WorkerTransferLab — real Web Worker Structured Clone vs Transferable (detached 0 B)
  await waitForLabHydrated(page, 'sched-lab-worker-transfer');
  await expect(page.getByTestId('sched-worker-status')).toBeVisible();

  await page.getByTestId('sched-worker-size-4').click();
  await page.getByTestId('sched-worker-run-clone').click();
  await expect(page.getByTestId('sched-worker-after-bytes')).toContainText('4,194,304 B', { timeout: 15_000 });
  await expect(page.getByTestId('sched-worker-checksum')).toContainText('0x');

  await page.getByTestId('sched-worker-run-transfer').click();
  await expect(page.getByTestId('sched-worker-after-bytes')).toHaveText('0 B', { timeout: 15_000 });
  await expect(page.getByTestId('sched-worker-histogram')).toBeVisible();
  await expect(page.getByTestId('sched-worker-comparison')).toBeVisible();
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 3`);

  // Lab 4: SpeculationNavLab — Part A eagerness + Part B AbortSignal race
  await waitForLabHydrated(page, 'sched-lab-speculation-nav');

  await page.getByTestId('sched-spec-eagerness-conservative').click();
  const conservativeWait = await page.getByTestId('sched-spec-click-wait').textContent();
  await page.getByTestId('sched-spec-eagerness-immediate').click();
  await expect(page.getByTestId('sched-spec-click-wait')).toHaveText('0ms');
  expect(conservativeWait).not.toBe('0ms');
  await expect(page.getByTestId('sched-spec-json')).toContainText('"eagerness": "immediate"');
  await expect(page.getByTestId('sched-spec-json')).toContainText('"/logout/*"');

  await page.getByTestId('sched-specnav-tab-navigation').click();
  await expect(page.getByTestId('sched-nav-panel')).toBeVisible();

  // No Abort -> stale overwrite bug reproduces
  await page.getByTestId('sched-nav-mode-no-abort').click();
  await page.getByTestId('sched-nav-run-race').click();
  await expect(page.getByTestId('sched-nav-intended')).toHaveText('/profile/quick', { timeout: 5_000 });
  await expect(page.getByTestId('sched-nav-rendered')).toHaveText('/reports/heavy-query', { timeout: 5_000 });

  // AbortSignal -> previous slow request aborted immediately, latest route matches
  await page.getByTestId('sched-nav-mode-abort-signal').click();
  await page.getByTestId('sched-nav-run-race').click();
  await expect(page.getByTestId('sched-nav-log')).toContainText('AbortError', { timeout: 5_000 });
  await expect(page.getByTestId('sched-nav-rendered')).toHaveText('/profile/quick', { timeout: 5_000 });
  await assertNoHorizontalOverflow(page, `${labelPrefix} after Lab 4`);
}

test.describe('main-thread scheduling and INP interactive post', () => {
  test.setTimeout(120_000);

  test('desktop direct routes, client routing from /blog, card titles, custom cursor, prose, and all 4 labs', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop verification runs on chromium project');
    await page.setViewportSize({ width: 1280, height: 800 });
    const { consoleErrors, pageErrors, failedNonGiscusResponses } = attachStrictErrorListeners(page);

    // 1. Check card title has no ellipsis truncation on /blog, /en/blog, /jp/blog
    for (const item of LIST_CHECKS) {
      const res = await page.goto(item.listRoute, { waitUntil: 'load' });
      expect(res?.status(), `${item.listRoute} HTTP 200`).toBe(200);

      const cardLink = page.locator(`a[href^="${item.hrefPart}"]`).first();
      await expect(cardLink).toBeVisible({ timeout: 15_000 });
      const titleEl = cardLink.locator('.article-title');
      await expect(titleEl).toHaveText(item.title);

      const truncated = await titleEl.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(truncated, `${item.listRoute}: card title "${item.title}" should not be truncated with ellipsis`).toBe(false);
    }

    // 2. Client-side navigation from /blog list into the post
    await page.goto('/blog/', { waitUntil: 'load' });
    await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
    const koCard = page.locator('a[href^="/blog/web/performance/main-thread-scheduling-inp"]').first();
    await expect(koCard).toBeVisible({ timeout: 15_000 });
    await koCard.click();
    await page.waitForURL(/\/blog\/web\/performance\/main-thread-scheduling-inp\/?$/);
    expect(await page.evaluate(() => '__sameDocument' in window), 'stayed inside Astro ClientRouter').toBe(true);
    await waitForLabHydrated(page, 'sched-lab-event-loop');
    await assertProseRendering(page, 'client-routed KO');

    // 3. Verify custom Pelica cursor has no conflict with interactive labs (after View Transition settles)
    const stepBtn = page.getByTestId('sched-loop-step');
    await stepBtn.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect.poll(async () => {
      const box = await stepBtn.boundingBox();
      if (!box)
        return null;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.move(cx - 20, cy - 20);
      await page.mouse.move(cx, cy);
      return page.evaluate(({ x, y }) => {
        const cursorEl = document.getElementById('pelica-cursor');
        const linkSprite = cursorEl?.querySelector<HTMLElement>('[data-cursor="link"]');
        const hitEl = document.elementFromPoint(x, y);
        return {
          cursorExists: Boolean(cursorEl),
          cursorActive: cursorEl?.classList.contains('active') ?? false,
          hitIsButton: Boolean(hitEl?.closest('button')),
          linkStateVisible: linkSprite?.style.display === 'block',
        };
      }, { x: cx, y: cy });
    }, { timeout: 5_000 }).toEqual({
      cursorExists: true,
      cursorActive: true,
      hitIsButton: true,
      linkStateVisible: true,
    });

    // 4. Direct access to all 3 locales
    for (const route of POST_ROUTES) {
      const res = await page.goto(route, { waitUntil: 'load' });
      expect(res?.status(), `Direct route ${route} HTTP 200`).toBe(200);
      await assertNoHorizontalOverflow(page, `desktop direct ${route}`);
      await assertProseRendering(page, `desktop direct ${route}`);
    }

    // 5. Exercise all 4 labs on KO route + capture screenshots (light & dark)
    await page.goto(POST_ROUTES[0], { waitUntil: 'load' });
    await exerciseAllFourLabs(page, 'desktop-1280');

    // Capture desktop screenshots for visual inspection (article header + Mermaid + KaTeX + all 4 labs)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-desktop-top-light.png' });
    await page.getByTestId('sched-lab-event-loop').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-desktop-lab1-light.png' });
    await page.getByTestId('sched-lab-task-yield').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-desktop-lab2-light.png' });
    await page.getByTestId('sched-lab-worker-transfer').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-desktop-lab3-light.png' });
    await page.getByTestId('sched-lab-speculation-nav').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-desktop-lab4-light.png' });

    // Toggle dark theme cleanly (matching ThemeInit) and wait for color transitions to settle
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await page.waitForTimeout(300);
    await page.getByTestId('sched-lab-task-yield').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-desktop-lab2-dark.png' });
    await page.getByTestId('sched-lab-speculation-nav').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-desktop-lab4-dark.png' });

    expect(failedNonGiscusResponses, `Unexpected HTTP >=400:\n${failedNonGiscusResponses.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Unexpected console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Unexpected page errors:\n${pageErrors.join('\n')}`).toEqual([]);
  });

  for (const vp of [
    { width: 375, height: 667, name: '375x667' },
    { width: 390, height: 844, name: '390x844' },
  ]) {
    test(`mobile ${vp.name} touch viewport: zero overflow, card title intact, and all 4 labs work`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();
      const { consoleErrors, pageErrors, failedNonGiscusResponses } = attachStrictErrorListeners(page);

      for (const route of POST_ROUTES) {
        const res = await page.goto(route, { waitUntil: 'load' });
        expect(res?.status()).toBe(200);
        await assertNoHorizontalOverflow(page, `${vp.name} ${route}`);
      }

      await page.goto(POST_ROUTES[0], { waitUntil: 'load' });
      await exerciseAllFourLabs(page, vp.name);

      if (vp.name === '375x667') {
        await page.getByTestId('sched-lab-event-loop').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-mobile-lab1.png' });
        await page.getByTestId('sched-lab-task-yield').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-mobile-lab2.png' });
        await page.getByTestId('sched-lab-worker-transfer').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-mobile-lab3.png' });
        await page.getByTestId('sched-lab-speculation-nav').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.screenshot({ path: 'e2e/screenshots/scheduling-inp-mobile-lab4.png' });
      }

      expect(failedNonGiscusResponses, `Mobile HTTP >=400:\n${failedNonGiscusResponses.join('\n')}`).toEqual([]);
      expect(consoleErrors, `Mobile console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
      expect(pageErrors, `Mobile page errors:\n${pageErrors.join('\n')}`).toEqual([]);
      await context.close();
    });
  }
});
