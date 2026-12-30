import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const ROUTES = {
  ko: '/blog/web/graphics/webgpu-compute/',
  en: '/en/blog/web/graphics/webgpu-compute/',
  jp: '/jp/blog/web/graphics/webgpu-compute/',
} as const;

function isAllowedGiscusConsoleError(text: string): boolean {
  return text.includes('giscus.app') && text.includes('404');
}

async function assertZeroHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: horizontal overflow (scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function assertCanvasNotBlank(locator: Locator, label: string) {
  const pngBuffer = await locator.screenshot();
  const stats = await sharp(pngBuffer).stats();
  const maxStdev = Math.max(...stats.channels.slice(0, 3).map((ch) => ch.stdev));
  expect(
    maxStdev,
    `${label}: canvas appears blank (max channel stdev=${maxStdev.toFixed(2)})`,
  ).toBeGreaterThan(4);
}

test.describe('WebGPU Compute deep-dive post (ko/en/jp, desktop & 375px mobile)', () => {
  test.setTimeout(120_000);

  test('all 3 locale routes return 200 with zero overflow and zero app errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isAllowedGiscusConsoleError(msg.text()))
        consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    for (const [locale, url] of Object.entries(ROUTES)) {
      const res = await page.goto(url, { waitUntil: 'networkidle' });
      expect(res?.status(), `${locale} route status`).toBe(200);
      await assertZeroHorizontalOverflow(page, `${locale} initial`);
    }

    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('\n')}`).toEqual([]);
  });

  test('all 4 interactive labs render and respond to controls without errors or overflow', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isAllowedGiscusConsoleError(msg.text()))
        consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(ROUTES.ko, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await assertZeroHorizontalOverflow(page, 'ko initial');

    // Lab 1: Workgroup Reduction
    const lab1 = page.getByTestId('webgpu-lab-workgroup');
    await lab1.scrollIntoViewIfNeeded();
    await expect(lab1).toHaveAttribute('data-hydrated', 'true');
    const stepBefore = await page.getByTestId('webgpu-lab-workgroup-step-badge').textContent();
    await page.getByTestId('webgpu-wg-next').click();
    await expect(page.getByTestId('webgpu-lab-workgroup-step-badge')).not.toHaveText(stepBefore ?? '');

    await page.getByTestId('webgpu-wg-addr-interleaved').click();
    await expect(page.getByTestId('webgpu-wg-addr-interleaved')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('webgpu-wg-size-32').click();
    await expect(page.getByTestId('webgpu-wg-size-32')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('webgpu-lab-workgroup-wgsl-toggle').click();
    await expect(page.getByTestId('webgpu-lab-workgroup-wgsl-code')).toBeVisible();
    await assertZeroHorizontalOverflow(page, 'after Lab 1');

    // Lab 2: Gray-Scott Reaction-Diffusion
    const lab2 = page.getByTestId('webgpu-lab-rd');
    await lab2.scrollIntoViewIfNeeded();
    await expect(lab2).toHaveAttribute('data-hydrated', 'true');
    const rdCanvas = page.getByTestId('webgpu-lab-rd-canvas');
    await expect(rdCanvas).toBeVisible();
    await page.waitForTimeout(350);
    await assertCanvasNotBlank(rdCanvas, 'Lab 2 Gray-Scott');

    const rdBox = await rdCanvas.boundingBox();
    if (rdBox) {
      await rdCanvas.dispatchEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: rdBox.x + rdBox.width * 0.4,
        clientY: rdBox.y + rdBox.height * 0.5,
        isPrimary: true,
      });
      await rdCanvas.dispatchEvent('pointermove', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: rdBox.x + rdBox.width * 0.6,
        clientY: rdBox.y + rdBox.height * 0.5,
        isPrimary: true,
      });
      await rdCanvas.dispatchEvent('pointerup', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: rdBox.x + rdBox.width * 0.6,
        clientY: rdBox.y + rdBox.height * 0.5,
        isPrimary: true,
      });
    }
    await page.getByTestId('webgpu-rd-preset-labyrinth').click();
    await expect(page.getByTestId('webgpu-rd-preset-labyrinth')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('webgpu-rd-cmap-thermal').click();
    await expect(page.getByTestId('webgpu-rd-cmap-thermal')).toHaveAttribute('aria-pressed', 'true');
    await assertZeroHorizontalOverflow(page, 'after Lab 2');

    // Lab 3: Boids Compute
    const lab3 = page.getByTestId('webgpu-lab-boids');
    await lab3.scrollIntoViewIfNeeded();
    await expect(lab3).toHaveAttribute('data-hydrated', 'true');
    const boidsCanvas = page.getByTestId('webgpu-lab-boids-canvas');
    await expect(boidsCanvas).toBeVisible();
    await page.waitForTimeout(350);
    await assertCanvasNotBlank(boidsCanvas, 'Lab 3 Boids');

    await page.getByTestId('webgpu-boids-mode-attract').click();
    await expect(page.getByTestId('webgpu-boids-mode-attract')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('webgpu-boids-count-512').click();
    await expect(page.getByTestId('webgpu-boids-count-512')).toHaveAttribute('aria-pressed', 'true');
    await assertZeroHorizontalOverflow(page, 'after Lab 3');

    // Lab 4: Physarum Slime Network
    const lab4 = page.getByTestId('webgpu-lab-slime');
    await lab4.scrollIntoViewIfNeeded();
    await expect(lab4).toHaveAttribute('data-hydrated', 'true');
    const slimeCanvas = page.getByTestId('webgpu-lab-slime-canvas');
    await expect(slimeCanvas).toBeVisible();
    await page.waitForTimeout(350);
    await assertCanvasNotBlank(slimeCanvas, 'Lab 4 Physarum');

    await page.getByTestId('webgpu-slime-preset-rings').click();
    await expect(page.getByTestId('webgpu-slime-preset-rings')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('webgpu-slime-food').click();
    await page.getByTestId('webgpu-lab-slime-wgsl-toggle').click();
    await expect(page.getByTestId('webgpu-lab-slime-wgsl-code')).toBeVisible();
    await assertZeroHorizontalOverflow(page, 'after Lab 4');

    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('\n')}`).toEqual([]);
  });

  test('375x667 touch viewport has zero horizontal overflow across all 3 locales and labs', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !isAllowedGiscusConsoleError(msg.text()))
        consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    for (const [locale, url] of Object.entries(ROUTES)) {
      const res = await page.goto(url, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);
      await assertZeroHorizontalOverflow(page, `375px ${locale} top`);
    }

    await page.goto(ROUTES.ko, { waitUntil: 'networkidle' });
    for (const testId of [
      'webgpu-lab-workgroup',
      'webgpu-lab-rd',
      'webgpu-lab-boids',
      'webgpu-lab-slime',
    ]) {
      const lab = page.getByTestId(testId);
      await lab.scrollIntoViewIfNeeded();
      await expect(lab).toBeVisible();
      await page.waitForTimeout(250);
      await assertZeroHorizontalOverflow(page, `375px ${testId}`);
    }

    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('\n')}`).toEqual([]);
    await context.close();
  });
});
