import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const POST_KO = '/blog/web/css/css-native-ui/';
const POST_EN = '/en/blog/web/css/css-native-ui/';
const POST_JP = '/jp/blog/web/css/css-native-ui/';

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

test.describe('CSS Native UI deep-dive post', () => {
  test.setTimeout(90_000);

  test('renders ko/en/jp routes cleanly with 0 overflow, 0 errors, and interactive 5 labs', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error')
        consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(POST_KO, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await assertZeroHorizontalOverflow(page, 'KO initial');

    // Lab 1: AnchorTetherLab (wait for client:visible hydration)
    const labAnchor = page.getByTestId('lab-anchor');
    await labAnchor.scrollIntoViewIfNeeded();
    await expect(labAnchor).toBeVisible();
    await expect(page.getByTestId('lab-anchor-support-anchor-name')).not.toHaveAttribute('data-support', 'pending');
    await expect(page.getByTestId('lab-anchor-panel')).toBeVisible();
    await expect(page.getByTestId('lab-anchor-css')).toContainText('position-area');

    // Move anchor with keyboard toward bottom-right edge and verify fallback flips
    const anchorBtn = page.getByTestId('lab-anchor-anchor');
    await anchorBtn.focus();
    for (let i = 0; i < 20; i++)
      await page.keyboard.press('Shift+ArrowRight');
    for (let i = 0; i < 12; i++)
      await page.keyboard.press('Shift+ArrowDown');
    await expect(page.getByTestId('lab-anchor-applied')).not.toHaveAttribute('data-applied', 'none');

    // Switch to JS fallback engine and verify live CSS switches cleanly
    await page.getByTestId('lab-anchor-engine-fallback').click();
    await expect(page.getByTestId('lab-anchor-stage')).toHaveAttribute('data-engine', 'fallback');
    await expect(page.getByTestId('lab-anchor-css')).toContainText('inset:');
    await page.getByTestId('lab-anchor-reset').click();
    await assertZeroHorizontalOverflow(page, 'KO after Lab 1');

    // Lab 2: DiscreteTransitionLab
    const labDiscrete = page.getByTestId('lab-discrete');
    await labDiscrete.scrollIntoViewIfNeeded();
    await expect(labDiscrete).toBeVisible();
    await expect(page.getByTestId('lab-discrete-support-starting-style')).not.toHaveAttribute('data-support', 'pending');
    await expect(page.getByTestId('lab-discrete-css')).toContainText('@starting-style');

    await page.getByTestId('lab-discrete-open-after').click();
    await expect(page.getByTestId('lab-discrete-popover-after')).toBeVisible();
    await page.getByTestId('lab-discrete-close-after').click();

    await page.getByTestId('lab-discrete-target-details').click();
    const detailsAfter = page.getByTestId('lab-discrete-details-after');
    await detailsAfter.locator('summary').click();
    await expect(detailsAfter).toHaveAttribute('open', '');
    await assertZeroHorizontalOverflow(page, 'KO after Lab 2');

    // Lab 3: CssLogicLab
    const labLogic = page.getByTestId('lab-logic');
    await labLogic.scrollIntoViewIfNeeded();
    await expect(labLogic).toBeVisible();
    await expect(page.getByTestId('lab-logic-support-sibling-index')).not.toHaveAttribute('data-support', 'pending');
    await expect(page.getByTestId('lab-logic-item')).toHaveCount(6);

    await page.getByTestId('lab-logic-add').click();
    await expect(page.getByTestId('lab-logic-item')).toHaveCount(7);

    await page.getByTestId('lab-logic-demo-variant').click();
    await page.getByTestId('lab-logic-variant-danger').click();
    await expect(page.getByTestId('lab-logic-variant-container')).toHaveAttribute('data-variant-attr', 'danger');

    await page.getByTestId('lab-logic-demo-attr').click();
    await expect(page.getByTestId('lab-logic-meter')).toHaveAttribute('data-value', '72');

    await page.getByTestId('lab-logic-engine-fallback').click();
    await expect(page.getByTestId('lab-logic-fallback-tag')).toBeVisible();
    await assertZeroHorizontalOverflow(page, 'KO after Lab 3');

    // Lab 4: ScrollCarouselLab
    const labCarousel = page.getByTestId('lab-carousel');
    await labCarousel.scrollIntoViewIfNeeded();
    await expect(labCarousel).toBeVisible();
    await expect(page.getByTestId('lab-carousel-support-scroll-marker')).not.toHaveAttribute('data-support', 'pending');

    await page.getByTestId('lab-carousel-engine-fallback').click();
    await expect(page.getByTestId('lab-carousel-js-controls')).toBeVisible();
    await page.getByTestId('lab-carousel-marker-3').click();
    await expect(page.getByTestId('lab-carousel-current')).toContainText('3 / 5');

    await page.getByTestId('lab-carousel-demo-sticky').click();
    const pane = page.getByTestId('lab-carousel-pane');
    await pane.evaluate((el) => {
      el.scrollTop = 120;
      el.dispatchEvent(new Event('scroll'));
    });
    await expect(pane).toHaveAttribute('data-stuck', 'true');
    await assertZeroHorizontalOverflow(page, 'KO after Lab 4');

    // Lab 5: ShapeCornerLab
    const labShape = page.getByTestId('lab-shape');
    await labShape.scrollIntoViewIfNeeded();
    await expect(labShape).toBeVisible();
    await expect(page.getByTestId('lab-shape-support-corner-shape')).not.toHaveAttribute('data-support', 'pending');
    await expect(page.getByTestId('lab-shape-css')).toContainText('corner-shape');
    await expect(page.getByTestId('lab-shape-css')).toContainText('clip-path: shape(');

    const initialSvgPath = await page.getByTestId('lab-shape-svg').locator('path').getAttribute('d');
    await page.getByTestId('lab-shape-keyword-scoop').click();
    await expect(page.getByTestId('lab-shape-value')).toContainText('scoop');
    const scoopSvgPath = await page.getByTestId('lab-shape-svg').locator('path').getAttribute('d');
    expect(scoopSvgPath).not.toBe(initialSvgPath);

    await page.getByTestId('lab-shape-k').fill('1.5');
    await expect(page.getByTestId('lab-shape-value')).toContainText('superellipse(1.5)');
    await assertZeroHorizontalOverflow(page, 'KO after Lab 5');

    // Check EN & JP routes return 200, localize labs, and have zero horizontal overflow
    for (const [url, expectedReset] of [
      [POST_EN, 'Reset'],
      [POST_JP, 'リセット'],
    ] as const) {
      const locRes = await page.goto(url, { waitUntil: 'networkidle' });
      expect(locRes?.status()).toBe(200);
      await assertZeroHorizontalOverflow(page, `${url} initial`);
      const anchor = page.getByTestId('lab-anchor');
      await anchor.scrollIntoViewIfNeeded();
      await expect(page.getByTestId('lab-anchor-reset')).toHaveAttribute('title', expectedReset);
    }

    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('\n')}`).toEqual([]);
  });

  test('falls back cleanly when CSS.supports reports unsupported experimental features', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
      isMobile: true,
    });
    await context.addInitScript(() => {
      const origSupports = CSS.supports.bind(CSS);
      CSS.supports = ((...args: [string] | [string, string]) => {
        const joined = args.join(':');
        if (
          joined.includes('anchor-name')
          || joined.includes('position-area')
          || joined.includes('sibling-index')
          || joined.includes('scroll-marker')
          || joined.includes('scroll-state')
          || joined.includes('corner-shape')
        ) {
          return false;
        }
        return origSupports(...(args as [string, string]));
      }) as typeof CSS.supports;
    });

    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(POST_KO, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await assertZeroHorizontalOverflow(page, '375px fallback initial');

    const labAnchor = page.getByTestId('lab-anchor');
    await labAnchor.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('lab-anchor-stage')).toHaveAttribute('data-engine', 'fallback');

    const labLogic = page.getByTestId('lab-logic');
    await labLogic.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('lab-logic-fallback-tag')).toBeVisible();

    const labCarousel = page.getByTestId('lab-carousel');
    await labCarousel.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('lab-carousel-js-controls')).toBeVisible();

    const labShape = page.getByTestId('lab-shape');
    await labShape.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('lab-shape-missing')).toBeVisible();

    await assertZeroHorizontalOverflow(page, '375px fallback final');
    expect(pageErrors).toEqual([]);
    await context.close();
  });
});
