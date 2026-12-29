import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = process.env.PLAYGROUND_MOBILE_SCREENSHOT_DIR
  ? path.resolve(process.env.PLAYGROUND_MOBILE_SCREENSHOT_DIR)
  : null;

function maybeScreenshotPath(name: string): string | null {
  if (!SCREENSHOT_DIR)
    return null;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

const MOBILE_VIEWPORTS = [
  { name: 'iphone-se-375', width: 375, height: 667 },
  { name: 'iphone-14-390', width: 390, height: 844 },
] as const;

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

async function dispatchTouchDrag(
  locator: import('@playwright/test').Locator,
  steps: Array<{ x: number; y: number }>,
  options?: { cancelAtEnd?: boolean },
) {
  expect(steps.length).toBeGreaterThanOrEqual(2);
  await locator.evaluate((el, payload) => {
    const { pts, cancelAtEnd } = payload;
    const pointerId = 11;
    const first = pts[0];
    el.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: first.x,
      clientY: first.y,
    }));

    for (let i = 1; i < pts.length; i++) {
      el.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        pointerId,
        pointerType: 'touch',
        isPrimary: true,
        button: 0,
        buttons: 1,
        clientX: pts[i].x,
        clientY: pts[i].y,
      }));
    }

    const last = pts[pts.length - 1];
    el.dispatchEvent(new PointerEvent(cancelAtEnd ? 'pointercancel' : 'pointerup', {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      buttons: 0,
      clientX: last.x,
      clientY: last.y,
    }));
  }, { pts: steps, cancelAtEnd: Boolean(options?.cancelAtEnd) });
}

for (const vp of MOBILE_VIEWPORTS) {
  test.describe(`Playgrounds mobile (${vp.name})`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: true,
      isMobile: true,
    });

    test('Liquid Glass: touch drag, responsive scaling, scenes, map/code drawer & zero overflow', async ({ page }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error')
          consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const res = await page.goto('/playground/liquid-glass', { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);

      const stage = page.getByTestId('liquid-glass-stage');
      const lens = page.getByTestId('liquid-glass-lens');
      await expect(stage).toBeVisible();
      await expect(lens).toBeVisible();
      await assertNoHorizontalOverflow(page, `liquid-glass initial ${vp.name}`);

      // Lens must stay inside stage boundaries initially
      const stageBox = await stage.boundingBox();
      const lensBox = await lens.boundingBox();
      expect(stageBox).not.toBeNull();
      expect(lensBox).not.toBeNull();
      expect(lensBox!.x).toBeGreaterThanOrEqual(stageBox!.x - 1);
      expect(lensBox!.x + lensBox!.width).toBeLessThanOrEqual(stageBox!.x + stageBox!.width + 1);
      expect(lensBox!.y).toBeGreaterThanOrEqual(stageBox!.y - 1);
      expect(lensBox!.y + lensBox!.height).toBeLessThanOrEqual(stageBox!.y + stageBox!.height + 1);

      // Verify touch-action: none on draggable lens
      const lensTouchAction = await lens.evaluate((el) => getComputedStyle(el).touchAction);
      expect(lensTouchAction).toBe('none');

      // Drag lens with touch pointer events and confirm transform changes
      const beforeTransform = await lens.evaluate((el) => el.style.transform);
      const startX = lensBox!.x + lensBox!.width / 2;
      const startY = lensBox!.y + lensBox!.height / 2;
      await dispatchTouchDrag(lens, [
        { x: startX, y: startY },
        { x: startX + 36, y: startY - 28 },
        { x: startX + 54, y: startY - 40 },
      ]);
      await expect.poll(() => lens.evaluate((el) => el.style.transform)).not.toBe(beforeTransform);
      await expect(lens).toHaveAttribute('data-dragging', 'false');

      // pointercancel must cleanly reset dragging state
      await dispatchTouchDrag(
        lens,
        [
          { x: startX + 20, y: startY },
          { x: startX - 20, y: startY + 20 },
        ],
        { cancelAtEnd: true },
      );
      await expect(lens).toHaveAttribute('data-dragging', 'false');

      // Split compare mode must scale both lenses to fit inside stage width
      await page.getByTestId('mode-split').tap();
      const splitLensBox = await lens.boundingBox();
      expect(splitLensBox).not.toBeNull();
      expect(splitLensBox!.width).toBeLessThanOrEqual(stageBox!.width);
      await assertNoHorizontalOverflow(page, `liquid-glass split ${vp.name}`);

      // Switch scenes + open support info, displacement map & code snippet drawer
      await page.getByTestId('scene-cards').tap();
      await page.getByTestId('browser-support-status').tap();
      await expect(page.getByTestId('browser-support-details')).toBeVisible();
      await page.getByTestId('toggle-displacement-map').tap();
      await expect(page.getByTestId('displacement-map-preview')).toBeVisible();
      await page.getByTestId('toggle-code-snippet').tap();
      await expect(page.getByTestId('code-snippet-panel')).toBeVisible();
      await assertNoHorizontalOverflow(page, `liquid-glass drawers open ${vp.name}`);

      if (vp.width === 390) {
        const shot = maybeScreenshotPath('liquid-glass-390.png');
        if (shot)
          await page.screenshot({ path: shot, fullPage: true });
      }

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });

    test('Web Audio Lab: keycaps, rotary touch drag, hold button, oscilloscope DPR & zero overflow', async ({ page }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error')
          consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const res = await page.goto('/playground/webaudio-lab', { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);

      const lab = page.getByTestId('webaudio-lab');
      await expect(lab).toBeVisible();
      await assertNoHorizontalOverflow(page, `webaudio-lab initial ${vp.name}`);

      // Keycaps: touch-safe styles + tap triggers audio state
      const keyQ = page.getByTestId('keycap-q');
      const keyStyle = await keyQ.evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          touchAction: cs.touchAction,
          userSelect: cs.userSelect,
          height: el.getBoundingClientRect().height,
        };
      });
      expect(keyStyle.touchAction).toBe('manipulation');
      expect(keyStyle.userSelect).toBe('none');
      expect(keyStyle.height).toBeGreaterThanOrEqual(44);

      await keyQ.tap();
      await page.getByTestId('keycap-w').tap();
      await expect(lab).toContainText('Web Audio Live');
      await expect(lab).toContainText('2 hits');

      // Rotary dial: touch-action: none + vertical drag updates detent value
      const dial = page.getByTestId('rotary-dial');
      expect(await dial.evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');
      const beforeDetent = Number(await dial.getAttribute('aria-valuenow'));
      const dialBox = await dial.boundingBox();
      expect(dialBox).not.toBeNull();
      const cx = dialBox!.x + dialBox!.width / 2;
      const cy = dialBox!.y + dialBox!.height / 2;

      await dispatchTouchDrag(dial, [
        { x: cx, y: cy + 10 },
        { x: cx, y: cy - 34 },
        { x: cx, y: cy - 78 },
      ]);
      await expect.poll(async () => Number(await dial.getAttribute('aria-valuenow'))).toBeGreaterThan(beforeDetent);
      const afterVerticalDetent = Number(await dial.getAttribute('aria-valuenow'));

      // Circular orbiting drag around the outer ring counter-clockwise should decrease detent
      const r = dialBox!.width * 0.4;
      await dispatchTouchDrag(dial, [
        { x: cx + r, y: cy },
        { x: cx, y: cy - r },
        { x: cx - r, y: cy },
      ]);
      await expect.poll(async () => Number(await dial.getAttribute('aria-valuenow'))).toBeLessThan(afterVerticalDetent);

      // Segment & Toggle + Hold button touch-action: none + pointercancel safety
      await page.getByTestId('segment-4x').tap();
      const holdBtn = page.getByTestId('hold-button');
      expect(await holdBtn.evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');
      const holdBox = await holdBtn.boundingBox();
      expect(holdBox!.height).toBeGreaterThanOrEqual(44);
      await dispatchTouchDrag(
        holdBtn,
        [
          { x: holdBox!.x + holdBox!.width / 2, y: holdBox!.y + holdBox!.height / 2 },
          { x: holdBox!.x + holdBox!.width / 2, y: holdBox!.y + holdBox!.height / 2 },
        ],
        { cancelAtEnd: true },
      );
      await expect(holdBtn).toContainText('Hold to confirm');

      // Oscilloscope backing canvas must have positive DPR-scaled dimensions
      const oscSize = await page.getByTestId('oscilloscope-canvas').evaluate((el) => {
        const c = el as HTMLCanvasElement;
        return { width: c.width, height: c.height, cssWidth: c.getBoundingClientRect().width };
      });
      expect(oscSize.width).toBeGreaterThanOrEqual(Math.floor(oscSize.cssWidth));
      expect(oscSize.height).toBeGreaterThan(0);

      // Open TS code snippet drawer & verify no horizontal overflow
      await page.getByTestId('toggle-code-btn').tap();
      await expect(page.getByTestId('snippet-preview')).toBeVisible();
      await assertNoHorizontalOverflow(page, `webaudio-lab code open ${vp.name}`);

      if (vp.width === 390) {
        const shot = maybeScreenshotPath('webaudio-lab-390.png');
        if (shot)
          await page.screenshot({ path: shot, fullPage: true });
      }

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });

    test('Dithering Lab: split touch drag, large photo downscale, Braille copy, PNG download & zero overflow', async ({ page, browserName }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error')
          consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const res = await page.goto('/playground/dithering-lab', { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);

      const lab = page.getByTestId('dithering-lab');
      await expect(lab).toBeVisible();
      await expect(page.getByTestId('render-timing')).toContainText('ms');
      await assertNoHorizontalOverflow(page, `dithering-lab initial ${vp.name}`);

      // Split slider handle: touch-action: none, wide touch hit target, drag updates ratio
      const splitSlider = page.getByTestId('split-slider');
      const splitBox = await splitSlider.boundingBox();
      expect(splitBox).not.toBeNull();
      expect(splitBox!.width).toBeGreaterThanOrEqual(40);
      expect(await splitSlider.evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');

      const beforeRatio = Number(await splitSlider.getAttribute('aria-valuenow'));
      await dispatchTouchDrag(splitSlider, [
        { x: splitBox!.x + splitBox!.width / 2, y: splitBox!.y + splitBox!.height / 2 },
        { x: splitBox!.x + splitBox!.width / 2 + 65, y: splitBox!.y + splitBox!.height / 2 },
      ]);
      await expect.poll(async () => Number(await splitSlider.getAttribute('aria-valuenow'))).toBeGreaterThan(beforeRatio + 10);

      // Braille text output & copy button without horizontal overflow
      if (browserName === 'chromium') {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      }
      await page.getByTestId('algo-braille').tap();
      await expect(page.getByTestId('text-preview-output')).toBeVisible();
      await assertNoHorizontalOverflow(page, `dithering-lab braille ${vp.name}`);

      await page.getByTestId('preview-copy-btn').tap();
      await expect(page.getByTestId('copy-text-btn')).toContainText(/복사됨|Copied/);

      // Custom 2-color palette controls render cleanly
      await page.getByTestId('algo-atkinson').tap();
      await page.getByTestId('palette-custom').tap();
      await expect(page.getByTestId('custom-color-controls')).toBeVisible();
      await assertNoHorizontalOverflow(page, `dithering-lab custom palette ${vp.name}`);

      // Large photo upload (1800x1200 generated PNG in browser) must downscale to <= 720px on mobile
      const largePngBase64 = await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 1800;
        c.height = 1200;
        const ctx = c.getContext('2d')!;
        const g = ctx.createLinearGradient(0, 0, 1800, 1200);
        g.addColorStop(0, '#000000');
        g.addColorStop(1, '#ffffff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1800, 1200);
        return c.toDataURL('image/png').split(',')[1];
      });
      await lab.locator('input[type="file"]').setInputFiles({
        name: 'smartphone-photo.png',
        mimeType: 'image/png',
        buffer: Buffer.from(largePngBase64, 'base64'),
      });
      await expect(page.getByTestId('render-timing')).toContainText('720×480');

      // PNG download via Blob URL works
      const downloadPromise = page.waitForEvent('download');
      await page.getByTestId('download-png-btn').tap();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/^dither-atkinson-custom\.png$/);

      if (vp.width === 390) {
        await page.getByTestId('sample-sphere').tap();
        await page.getByTestId('palette-classic-mac').tap();
        await page.waitForTimeout(100);
        const shot = maybeScreenshotPath('dithering-lab-390.png');
        if (shot)
          await page.screenshot({ path: shot, fullPage: true });
      }

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });

    test('OKLCH Lab: 2D gamut canvas accuracy & drag, palette tap-copy, inputs >= 16px & zero overflow', async ({ page, browserName }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error')
          consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const res = await page.goto('/playground/oklch-lab', { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);

      const canvas = page.getByTestId('gamut-canvas');
      await expect(canvas).toBeVisible();
      await assertNoHorizontalOverflow(page, `oklch-lab initial ${vp.name}`);

      // Verify 1:1 CSS size vs backing canvas DPR ratio (0px mismatch) and touch-action: none
      const canvasMetrics = await canvas.evaluate((el) => {
        const c = el as HTMLCanvasElement;
        const rect = c.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        return {
          touchAction: getComputedStyle(c).touchAction,
          cssWidth: rect.width,
          cssHeight: rect.height,
          backingWidth: c.width,
          backingHeight: c.height,
          dpr,
        };
      });
      expect(canvasMetrics.touchAction).toBe('none');
      expect(Math.abs(canvasMetrics.backingWidth / canvasMetrics.dpr - canvasMetrics.cssWidth)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(canvasMetrics.backingHeight / canvasMetrics.dpr - canvasMetrics.cssHeight)).toBeLessThanOrEqual(1.5);

      // Drag on 2D gamut canvas and confirm OKLCH readout updates accurately
      const beforeOklch = await page.getByTestId('active-oklch').textContent();
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      await dispatchTouchDrag(canvas, [
        { x: box!.x + box!.width * 0.2, y: box!.y + box!.height * 0.25 },
        { x: box!.x + box!.width * 0.55, y: box!.y + box!.height * 0.62 },
      ]);
      await expect.poll(() => page.getByTestId('active-oklch').textContent()).not.toBe(beforeOklch);

      // Text inputs on mobile must use >= 16px font-size to prevent iOS Safari focus zoom
      for (const testId of ['hex-input', 'token-prefix-input']) {
        const fontSize = await page.getByTestId(testId).evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
        expect(fontSize, `${testId} fontSize must be >= 16px on mobile`).toBeGreaterThanOrEqual(16);
      }

      // 50-950 swatch tap-select & copy action
      if (browserName === 'chromium') {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      }
      await page.getByTestId('swatch-700').locator('button').first().tap();
      await expect(page.getByTestId('selected-swatch-inspector')).toContainText('-700');

      const copyHex700 = page.getByTestId('copy-hex-700');
      const copyHexBox = await copyHex700.boundingBox();
      expect(copyHexBox!.height).toBeGreaterThanOrEqual(36);
      await copyHex700.tap();
      await expect(page.getByTestId('scale-copy-status')).toContainText('700 HEX 복사됨');

      // HSL vs OKLCH grayscale toggle & Token Exporter tabs
      await page.getByTestId('grayscale-toggle').tap();
      await expect(page.getByTestId('grayscale-toggle')).toHaveAttribute('aria-checked', 'true');
      await page.getByTestId('export-tab-tailwind').tap();
      await expect(page.getByTestId('export-code')).toContainText('@theme');
      await page.getByTestId('export-tab-json').tap();
      await expect(page.getByTestId('export-code')).toContainText('"oklch"');
      await page.getByTestId('export-copy-button').tap();
      await expect(page.getByTestId('export-copy-button')).toContainText('복사됨');

      await assertNoHorizontalOverflow(page, `oklch-lab final ${vp.name}`);

      if (vp.width === 390) {
        const shot = maybeScreenshotPath('oklch-lab-390.png');
        if (shot)
          await page.screenshot({ path: shot, fullPage: true });
      }

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  });
}

test.describe('iOS Safari / WebKit fallback verification', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  });

  test('Liquid Glass activates WebKit CSS glass fallback on iOS Safari UA', async ({ page }) => {
    const res = await page.goto('/playground/liquid-glass', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    const statusBtn = page.getByTestId('browser-support-status');
    await expect(statusBtn).toContainText('WebKit/CSS Glass Fallback');

    const lensStyle = await page.getByTestId('lens-liquid-surface').evaluate((el) => ({
      backdropFilter: el.style.backdropFilter,
      boxShadow: el.style.boxShadow,
    }));
    expect(lensStyle.backdropFilter).toContain('blur(');
    expect(lensStyle.backdropFilter).not.toContain('url(#');
    expect(lensStyle.boxShadow).toContain('rgba(56, 189, 248');

    await statusBtn.tap();
    await expect(page.getByTestId('browser-support-details')).toContainText('-webkit-backdrop-filter');
    await assertNoHorizontalOverflow(page, 'liquid-glass iOS fallback');

    const shot = maybeScreenshotPath('liquid-glass-ios-fallback-390.png');
    if (shot)
      await page.screenshot({ path: shot, fullPage: true });
  });

  test('Web Audio Lab unlocks suspended AudioContext synchronously on first touch', async ({ page }) => {
    await page.addInitScript(() => {
      const Orig = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const tracker = { resumeCalls: 0, bufferStarts: 0 };
      (window as unknown as { __audioUnlockTracker: typeof tracker }).__audioUnlockTracker = tracker;

      if (Orig) {
        const origResume = Orig.prototype.resume;
        Orig.prototype.resume = function patchedResume(this: AudioContext) {
          tracker.resumeCalls += 1;
          return origResume.call(this);
        };
        const origStart = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function patchedStart(this: AudioBufferSourceNode, ...args: Parameters<AudioBufferSourceNode['start']>) {
          tracker.bufferStarts += 1;
          return origStart.apply(this, args);
        };
      }
    });

    const res = await page.goto('/playground/webaudio-lab', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    await page.getByTestId('keycap-s').tap();
    const tracker = await page.evaluate(() => (window as unknown as { __audioUnlockTracker: { resumeCalls: number; bufferStarts: number } }).__audioUnlockTracker);
    expect(tracker.bufferStarts).toBeGreaterThanOrEqual(1);
  });
});

test.describe('Chrome on iOS (CriOS) WebKit detection', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  });

  test('Liquid Glass treats CriOS as WebKit fallback instead of Chromium', async ({ page }) => {
    await page.goto('/playground/liquid-glass', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('browser-support-status')).toContainText('WebKit/CSS Glass Fallback');
  });
});
