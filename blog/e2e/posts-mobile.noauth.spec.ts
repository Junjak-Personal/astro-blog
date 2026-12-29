import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const SCREENSHOT_DIR = path.resolve('e2e/screenshots/mobile-posts');
const SHADER_POST_KO = '/blog/web/graphics/3d-shaders-interactive/';
const SHADER_POST_EN = '/en/blog/web/graphics/3d-shaders-interactive/';
const SHADER_POST_JP = '/jp/blog/web/graphics/3d-shaders-interactive/';
const MOTION_POST = '/blog/web/motion-physics-craft';

function ensureScreenshotDir() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function assertZeroHorizontalOverflow(page: import('@playwright/test').Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: horizontal overflow detected (scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function assertRenderedCanvasNotBlank(
  locator: import('@playwright/test').Locator,
  label: string,
) {
  const pngBuffer = await locator.screenshot();
  const stats = await sharp(pngBuffer).stats();
  const maxStdev = Math.max(...stats.channels.slice(0, 3).map((ch) => ch.stdev));
  expect(
    maxStdev,
    `${label}: rendered canvas appears blank/uniform (max channel stdev=${maxStdev.toFixed(2)})`,
  ).toBeGreaterThan(4);
}

test.describe('Mobile interactive blog posts (375px SE & 390px iPhone, touch)', () => {
  test.setTimeout(120_000);

  test('3D Shaders post works smoothly on iPhone SE (375x667) & iPhone 14 (390x844) with DPR budget, touch, and WebGL recovery', async ({ browser }) => {
    ensureScreenshotDir();

    // 1. iPhone SE (375x667, DPR 3, touch) - layout, overflow, mobile defaults, all 4 WebGL labs
    const seContext = await browser.newContext({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 3,
    });
    const page = await seContext.newPage();
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error')
        consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(SHADER_POST_KO, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await assertZeroHorizontalOverflow(page, '3D post SE initial');

    // Lab 1: Prism Dispersion
    const lab1 = page.getByTestId('lab-prism-dispersion');
    await lab1.scrollIntoViewIfNeeded();
    const prismCanvas = page.getByTestId('lab-prism-canvas');
    await expect(prismCanvas).toBeVisible();
    await page.waitForTimeout(350);

    const prismMetrics = await prismCanvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const rect = c.getBoundingClientRect();
      return { width: c.width, height: c.height, cssW: rect.width, cssH: rect.height };
    });
    expect(prismMetrics.width).toBeGreaterThan(0);
    expect(prismMetrics.height).toBeGreaterThan(0);
    // DPR capped at <= 1.5 on mobile 3x Retina displays
    expect(prismMetrics.width / prismMetrics.cssW).toBeLessThanOrEqual(1.6);
    expect(prismMetrics.cssH).toBeLessThanOrEqual(290);
    await assertRenderedCanvasNotBlank(prismCanvas, 'Lab 1 Prism WebGL');

    // Touch drag rotation + geometry & debug view switch
    const prismBox = await prismCanvas.boundingBox();
    expect(prismBox).not.toBeNull();
    if (prismBox) {
      await prismCanvas.dispatchEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: prismBox.x + prismBox.width * 0.4,
        clientY: prismBox.y + prismBox.height * 0.5,
        isPrimary: true,
      });
      await prismCanvas.dispatchEvent('pointermove', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: prismBox.x + prismBox.width * 0.7,
        clientY: prismBox.y + prismBox.height * 0.4,
        isPrimary: true,
      });
      await prismCanvas.dispatchEvent('pointerup', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: prismBox.x + prismBox.width * 0.7,
        clientY: prismBox.y + prismBox.height * 0.4,
        isPrimary: true,
      });
    }
    await page.getByTestId('lab-prism-geo-crystal').tap();
    await page.getByTestId('lab-prism-view-fresnel').tap();
    await assertZeroHorizontalOverflow(page, '3D post SE after Lab 1');

    // Lab 2: Raymarching SDF
    const lab2 = page.getByTestId('lab-raymarching');
    await lab2.scrollIntoViewIfNeeded();
    const rayCanvas = page.getByTestId('lab-raymarch-canvas');
    await expect(rayCanvas).toBeVisible();
    await page.waitForTimeout(350);

    // Mobile-friendly initial Max Steps default (40 instead of 64)
    await expect(page.getByTestId('lab-raymarch-steps')).toHaveValue('40');
    const rayMetrics = await rayCanvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const rect = c.getBoundingClientRect();
      return { width: c.width, height: c.height, cssW: rect.width, cssH: rect.height };
    });
    expect(rayMetrics.width).toBeGreaterThan(0);
    // Raymarch mobile DPR cap <= 1.25
    expect(rayMetrics.width / rayMetrics.cssW).toBeLessThanOrEqual(1.35);
    await assertRenderedCanvasNotBlank(rayCanvas, 'Lab 2 Raymarching WebGL');

    // Touch drag metaball attraction + Step Heatmap mode
    const rayBox = await rayCanvas.boundingBox();
    if (rayBox) {
      await rayCanvas.dispatchEvent('pointerdown', {
        pointerId: 2,
        pointerType: 'touch',
        clientX: rayBox.x + rayBox.width * 0.35,
        clientY: rayBox.y + rayBox.height * 0.45,
        isPrimary: true,
      });
      await rayCanvas.dispatchEvent('pointermove', {
        pointerId: 2,
        pointerType: 'touch',
        clientX: rayBox.x + rayBox.width * 0.65,
        clientY: rayBox.y + rayBox.height * 0.55,
        isPrimary: true,
      });
      await rayCanvas.dispatchEvent('pointerup', {
        pointerId: 2,
        pointerType: 'touch',
        clientX: rayBox.x + rayBox.width * 0.65,
        clientY: rayBox.y + rayBox.height * 0.55,
        isPrimary: true,
      });
    }
    await page.getByTestId('lab-raymarch-mode-steps').tap();
    await expect(page.getByTestId('lab-raymarch-mode-steps')).toHaveAttribute('aria-pressed', 'true');
    await assertZeroHorizontalOverflow(page, '3D post SE after Lab 2');

    // Lab 3: Curl Noise Forcefield
    const lab3 = page.getByTestId('lab-curl-noise');
    await lab3.scrollIntoViewIfNeeded();
    const curlCanvas = page.getByTestId('lab-curl-canvas');
    await expect(curlCanvas).toBeVisible();
    await page.waitForTimeout(350);

    // Mobile-friendly initial density default (3K instead of 14K), still upgradeable to 8K
    await expect(page.getByTestId('lab-curl-density-3k')).toHaveAttribute('aria-pressed', 'true');
    await assertRenderedCanvasNotBlank(curlCanvas, 'Lab 3 Curl Noise WebGL');
    await page.getByTestId('lab-curl-mode-attract').tap();
    await page.getByTestId('lab-curl-density-8k').tap();
    await expect(page.getByTestId('lab-curl-density-8k')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('lab-curl-burst').tap();
    await assertZeroHorizontalOverflow(page, '3D post SE after Lab 3');

    // Lab 4: Post-Processing Studio
    const lab4 = page.getByTestId('lab-post-process');
    await lab4.scrollIntoViewIfNeeded();
    const postCanvas = page.getByTestId('lab-postprocess-canvas');
    await expect(postCanvas).toBeVisible();
    await page.waitForTimeout(350);
    await assertRenderedCanvasNotBlank(postCanvas, 'Lab 4 Post-Processing WebGL');

    // Drag split comparison handle on touch and verify split slider updates cleanly
    const splitHandle = page.getByTestId('lab-postprocess-split-handle');
    const handleBox = await splitHandle.boundingBox();
    expect(handleBox).not.toBeNull();
    if (handleBox) {
      const startX = handleBox.x + handleBox.width / 2;
      const startY = handleBox.y + handleBox.height / 2;
      await splitHandle.dispatchEvent('pointerdown', {
        pointerId: 3,
        pointerType: 'touch',
        clientX: startX,
        clientY: startY,
        isPrimary: true,
      });
      await splitHandle.dispatchEvent('pointermove', {
        pointerId: 3,
        pointerType: 'touch',
        clientX: startX + 55,
        clientY: startY,
        isPrimary: true,
      });
      await splitHandle.dispatchEvent('pointerup', {
        pointerId: 3,
        pointerType: 'touch',
        clientX: startX + 55,
        clientY: startY,
        isPrimary: true,
      });
    }
    const splitValueAfter = Number(await page.getByTestId('lab-postprocess-split').inputValue());
    expect(splitValueAfter).toBeGreaterThan(0.55);

    // Tap canvas outside split handle for ripple + verify style switch
    await page.getByTestId('lab-postprocess-style-crt').tap();
    await expect(page.getByTestId('lab-postprocess-style-crt')).toHaveAttribute('aria-pressed', 'true');

    // Verify webglcontextlost -> fallback -> webglcontextrestored recovery on Lab 4
    await postCanvas.evaluate((el) => {
      el.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    });
    await expect(page.getByTestId('lab-post-process-fallback')).toBeVisible();
    await postCanvas.evaluate((el) => {
      el.dispatchEvent(new Event('webglcontextrestored'));
    });
    await expect(page.getByTestId('lab-post-process-fallback')).toBeHidden();

    await assertZeroHorizontalOverflow(page, '3D post SE final');
    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('\n')}`).toEqual([]);
    await seContext.close();

    // 2. iPhone 14 (390x844, DPR 3, touch) - visual screenshots & EN/JP locale smoke
    const iphoneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 3,
    });
    const iphonePage = await iphoneContext.newPage();
    await iphonePage.goto(SHADER_POST_KO, { waitUntil: 'networkidle' });
    await assertZeroHorizontalOverflow(iphonePage, '3D post 390px KO');
    await iphonePage.screenshot({ path: path.join(SCREENSHOT_DIR, 'shader3d-390-top.png') });

    for (const [id, name] of [
      ['lab-prism-dispersion', 'shader3d-390-lab1.png'],
      ['lab-raymarching', 'shader3d-390-lab2.png'],
      ['lab-curl-noise', 'shader3d-390-lab3.png'],
      ['lab-post-process', 'shader3d-390-lab4.png'],
    ] as const) {
      const el = iphonePage.getByTestId(id);
      await el.scrollIntoViewIfNeeded();
      await iphonePage.waitForTimeout(350);
      await el.screenshot({ path: path.join(SCREENSHOT_DIR, name) });
    }

    // Spot check EN & JP locales for 0px horizontal overflow
    for (const url of [SHADER_POST_EN, SHADER_POST_JP]) {
      const locRes = await iphonePage.goto(url, { waitUntil: 'networkidle' });
      expect(locRes?.status()).toBe(200);
      await assertZeroHorizontalOverflow(iphonePage, `3D post 390px ${url}`);
    }
    await iphoneContext.close();
  });

  test('Motion Physics Craft post works smoothly on iPhone SE (375x667) & iPhone 14 (390x844) including Aiming Triangle touch & Safari SDA fallback', async ({ browser }) => {
    ensureScreenshotDir();

    // 1. iPhone SE (375x667, DPR 3, touch) - full 5-lab touch interaction & overflow check
    const seContext = await browser.newContext({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 3,
    });
    const page = await seContext.newPage();
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error')
        consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(MOTION_POST, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await assertZeroHorizontalOverflow(page, 'Motion post SE initial');

    // Lab 1: Spring vs Easing
    const lab1 = page.getByTestId('motion-lab-spring');
    await lab1.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.getByTestId('spring-interrupt-btn').tap();
    await page.waitForTimeout(420);
    const interruptText = await page.getByTestId('spring-interrupt-count').textContent();
    expect(interruptText).toMatch(/interrupts:\s*[1-9]/);

    // Verify Canvas 2D waveform renders crisp DPR-scaled strokes
    const springCanvas = page.getByTestId('spring-canvas');
    const canvasInfo = await springCanvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const rect = c.getBoundingClientRect();
      return { width: c.width, height: c.height, cssW: rect.width };
    });
    expect(canvasInfo.width).toBeGreaterThan(canvasInfo.cssW);
    await assertRenderedCanvasNotBlank(springCanvas, 'Motion Lab 1 Waveform Canvas');
    await assertZeroHorizontalOverflow(page, 'Motion post SE after Lab 1');

    // Lab 2: Velocity Projection & Rubber-Banding (PIP touch drag + Sheet touch drag)
    const lab2 = page.getByTestId('motion-lab-gesture');
    await lab2.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);

    const pipCard = page.getByTestId('gesture-pip-card');
    const pipBox = await pipCard.boundingBox();
    expect(pipBox).not.toBeNull();
    if (pipBox) {
      const x0 = pipBox.x + pipBox.width / 2;
      const y0 = pipBox.y + pipBox.height / 2;
      await pipCard.dispatchEvent('pointerdown', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: x0,
        clientY: y0,
        isPrimary: true,
      });
      await page.waitForTimeout(30);
      await pipCard.dispatchEvent('pointermove', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: x0 + 90,
        clientY: y0 + 75,
        isPrimary: true,
      });
      await page.waitForTimeout(30);
      await pipCard.dispatchEvent('pointermove', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: x0 + 180,
        clientY: y0 + 145,
        isPrimary: true,
      });
      await expect(page.getByTestId('gesture-projection-svg')).toBeVisible();
      await pipCard.dispatchEvent('pointerup', {
        pointerId: 10,
        pointerType: 'touch',
        clientX: x0 + 180,
        clientY: y0 + 145,
        isPrimary: true,
      });
    }
    await page.waitForTimeout(250);
    await expect(lab2).toContainText('BR');

    // Switch to Sheet mode & touch drag
    await page.getByTestId('gesture-mode-sheet').tap();
    const sheetHandle = page.getByTestId('gesture-sheet-handle');
    await expect(sheetHandle).toBeVisible();
    const sheetBox = await sheetHandle.boundingBox();
    if (sheetBox) {
      await sheetHandle.dispatchEvent('pointerdown', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: sheetBox.x + sheetBox.width / 2,
        clientY: sheetBox.y + 24,
        isPrimary: true,
      });
      await page.waitForTimeout(25);
      await sheetHandle.dispatchEvent('pointermove', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: sheetBox.x + sheetBox.width / 2,
        clientY: sheetBox.y - 60,
        isPrimary: true,
      });
      await sheetHandle.dispatchEvent('pointerup', {
        pointerId: 11,
        pointerType: 'touch',
        clientX: sheetBox.x + sheetBox.width / 2,
        clientY: sheetBox.y - 60,
        isPrimary: true,
      });
    }
    await page.waitForTimeout(200);
    await expect(lab2).toContainText('expanded');

    // Toggle tactile Web Audio button safely
    await page.getByTestId('gesture-sound-toggle').tap();
    await assertZeroHorizontalOverflow(page, 'Motion post SE after Lab 2');

    // Lab 3: FLIP & Shared Layout Morphing X-Ray
    const lab3 = page.getByTestId('motion-lab-flip');
    await lab3.scrollIntoViewIfNeeded();
    await page.getByTestId('island-state-alert').tap();
    await page.waitForTimeout(200);
    const pillBox = await page.getByTestId('flip-island-pill').boundingBox();
    expect(pillBox).not.toBeNull();
    if (pillBox) {
      expect(pillBox.x).toBeGreaterThanOrEqual(0);
      expect(pillBox.x + pillBox.width).toBeLessThanOrEqual(375);
    }
    await expect(page.getByTestId('flip-xray-svg')).toBeVisible();
    await expect(page.getByTestId('flip-delta-readout')).toContainText('Δx');

    await page.getByTestId('flip-view-cards').tap();
    await page.getByTestId('flip-card-spring').tap();
    await expect(page.getByTestId('flip-card-expanded')).toBeVisible();
    await assertZeroHorizontalOverflow(page, 'Motion post SE after Lab 3');

    // Lab 4: Micro-Details (Origin Popover, Aiming Triangle Mobile Simulation, Magnetic Pill touch release)
    const lab4 = page.getByTestId('motion-lab-micro');
    await lab4.scrollIntoViewIfNeeded();
    await page.getByTestId('origin-toggle-btn').tap();
    const popBox = await page.getByTestId('popover-origin-aware').boundingBox();
    expect(popBox).not.toBeNull();
    if (popBox) {
      expect(popBox.x + popBox.width).toBeLessThanOrEqual(375);
    }

    // Aiming Triangle tab: side-by-side 2-col layout + Simulate Diagonal with Safe Zone ON vs OFF
    await page.getByTestId('micro-tab-triangle').tap();
    const leftItemBox = await page.getByTestId('triangle-menu-physics').boundingBox();
    const submenuBox = await page.getByTestId('triangle-submenu').boundingBox();
    expect(leftItemBox).not.toBeNull();
    expect(submenuBox).not.toBeNull();
    if (leftItemBox && submenuBox) {
      // Confirm side-by-side layout on 375px so aiming triangle geometry is preserved
      expect(submenuBox.x).toBeGreaterThanOrEqual(leftItemBox.x + leftItemBox.width - 2);
      expect(submenuBox.x + submenuBox.width).toBeLessThanOrEqual(375);
    }

    // Safe Zone ON -> diagonal simulation protects active menu & increments counter
    await page.getByTestId('triangle-simulate-btn').tap();
    await page.waitForTimeout(1250);
    const protectedText = await page.getByTestId('triangle-protected-count').textContent();
    expect(protectedText).toMatch(/protected diagonal crossings:\s*[1-9]/);
    await expect(page.getByTestId('triangle-submenu-title')).toContainText('Physics Solver');

    // Safe Zone OFF -> diagonal simulation switches submenu mid-path
    await page.getByTestId('triangle-safe-toggle').tap();
    await page.getByTestId('triangle-simulate-btn').tap();
    await page.waitForTimeout(1250);
    await expect(page.getByTestId('triangle-submenu-title')).not.toContainText('Physics Solver');

    // Direct tap still selects menu item immediately
    await page.getByTestId('triangle-menu-gesture').tap();
    await expect(page.getByTestId('triangle-submenu-title')).toContainText('Gesture Spec');

    // Magnetic tab: touch pull + release snaps back to (0.0, 0.0) px
    await page.getByTestId('micro-tab-magnetic').tap();
    const pill = page.getByTestId('magnetic-pill-deploy');
    const magBox = await pill.boundingBox();
    expect(magBox).not.toBeNull();
    if (magBox) {
      await pill.dispatchEvent('pointerdown', {
        pointerId: 12,
        pointerType: 'touch',
        clientX: magBox.x + magBox.width * 0.85,
        clientY: magBox.y + magBox.height * 0.5,
        isPrimary: true,
      });
      await pill.dispatchEvent('pointermove', {
        pointerId: 12,
        pointerType: 'touch',
        clientX: magBox.x + magBox.width * 0.95,
        clientY: magBox.y + magBox.height * 0.5,
        isPrimary: true,
      });
      await expect(lab4).not.toContainText('pull: (0.0, 0.0) px');
      await pill.dispatchEvent('pointerup', {
        pointerId: 12,
        pointerType: 'touch',
        clientX: magBox.x + magBox.width * 0.95,
        clientY: magBox.y + magBox.height * 0.5,
        isPrimary: true,
      });
    }
    await expect(lab4).toContainText('pull: (0.0, 0.0) px');
    await assertZeroHorizontalOverflow(page, 'Motion post SE after Lab 4');

    // Lab 5: CSS Scroll-Driven Animation vs JS Jank
    const lab5 = page.getByTestId('motion-lab-scroll');
    await lab5.scrollIntoViewIfNeeded();
    const scrollStage = page.getByTestId('scroll-stage');
    await scrollStage.evaluate((el) => {
      el.scrollTop = 260;
      el.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(100);
    await expect(lab5).not.toContainText('scroll: 0%');

    await assertZeroHorizontalOverflow(page, 'Motion post SE final');
    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('\n')}`).toEqual([]);
    await seContext.close();

    // 2. Safari / WebKit animation-timeline unsupported fallback verification + 390px screenshots
    const iphoneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 3,
    });
    await iphoneContext.addInitScript(() => {
      const origSupports = CSS.supports.bind(CSS);
      CSS.supports = ((...args: [string] | [string, string]) => {
        const joined = args.join(':');
        if (joined.includes('animation-timeline'))
          return false;
        return origSupports(...(args as [string, string]));
      }) as typeof CSS.supports;
    });

    const iphonePage = await iphoneContext.newPage();
    await iphonePage.goto(MOTION_POST, { waitUntil: 'networkidle' });
    await assertZeroHorizontalOverflow(iphonePage, 'Motion post 390px');
    await iphonePage.screenshot({ path: path.join(SCREENSHOT_DIR, 'motion-390-top.png') });

    const scrollLab = iphonePage.getByTestId('motion-lab-scroll');
    await scrollLab.scrollIntoViewIfNeeded();
    await expect(iphonePage.getByTestId('scroll-sda-fallback-notice')).toBeVisible();
    await iphonePage.getByTestId('scroll-stage').evaluate((el) => {
      el.scrollTop = 220;
      el.dispatchEvent(new Event('scroll'));
    });
    await iphonePage.waitForTimeout(100);
    const cssFallbackTransform = await iphonePage.getByTestId('scroll-css-progress').evaluate(
      (el) => (el as HTMLElement).style.transform,
    );
    expect(cssFallbackTransform).toMatch(/scaleX\(0\.[1-9]|scaleX\(1/);

    // Capture 390px screenshots of all 5 motion labs + Aiming Triangle active view
    for (const [id, name] of [
      ['motion-lab-spring', 'motion-390-lab1.png'],
      ['motion-lab-gesture', 'motion-390-lab2.png'],
      ['motion-lab-flip', 'motion-390-lab3.png'],
      ['motion-lab-scroll', 'motion-390-lab5.png'],
    ] as const) {
      const el = iphonePage.getByTestId(id);
      await el.scrollIntoViewIfNeeded();
      await iphonePage.waitForTimeout(200);
      await el.screenshot({ path: path.join(SCREENSHOT_DIR, name) });
    }

    const microLab = iphonePage.getByTestId('motion-lab-micro');
    await microLab.scrollIntoViewIfNeeded();
    await iphonePage.getByTestId('micro-tab-triangle').tap();
    await iphonePage.getByTestId('triangle-simulate-btn').tap();
    await iphonePage.waitForTimeout(600);
    await microLab.screenshot({ path: path.join(SCREENSHOT_DIR, 'motion-390-lab4-triangle.png') });

    await iphoneContext.close();
  });
});
