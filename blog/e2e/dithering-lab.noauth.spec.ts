import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve('e2e/screenshots');

function ensureScreenshotDir() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

test.describe('Dithering Lab playground', () => {
  test('renders on playground index and runs full interactive workflow without errors', async ({ page, browserName }, testInfo) => {
    ensureScreenshotDir();
    const isMobile = testInfo.project.name === 'mobile-chrome';
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    // 1. Check /playground listing card & thumbnail (before error listeners for /playground/dithering-lab,
    // since older playground cards reference RPi-hosted /files/* thumbnails not present in local preview)
    const indexRes = await page.goto('/playground', { waitUntil: 'networkidle' });
    expect(indexRes?.status()).toBe(200);
    const cardLink = page.locator('a[href="/playground/dithering-lab"]').first();
    await expect(cardLink).toBeVisible();
    const cardImg = cardLink.locator('img.project-thumbnail');
    await expect(cardImg).toBeVisible();
    const thumbLoaded = await cardImg.evaluate((el) => {
      const img = el as HTMLImageElement;
      return img.complete && img.naturalWidth > 0;
    });
    expect(thumbLoaded).toBe(true);

    // Track console & uncaught page errors strictly on /playground/dithering-lab
    page.on('console', (msg) => {
      if (msg.type() === 'error')
        consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    // 2. Load /playground/dithering-lab
    const labRes = await page.goto('/playground/dithering-lab', { waitUntil: 'networkidle' });
    expect(labRes?.status()).toBe(200);
    const lab = page.getByTestId('dithering-lab');
    await expect(lab).toBeVisible();

    // Wait for initial sample render to complete
    const ditherCanvas = page.getByTestId('dither-canvas');
    await expect(ditherCanvas).toBeVisible();
    await expect(page.getByTestId('render-timing')).toContainText('ms');

    async function sampleCanvasSignature() {
      return ditherCanvas.evaluate((el) => {
        const canvas = el as HTMLCanvasElement;
        const ctx = canvas.getContext('2d');
        if (!ctx || canvas.width === 0 || canvas.height === 0)
          return { width: 0, height: 0, uniqueColors: 0, hash: 0 };
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const colors = new Set<number>();
        let hash = 0;
        for (let i = 0; i < data.length; i += 16) {
          const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
          colors.add(rgb);
          hash = (hash * 31 + rgb) >>> 0;
        }
        return { width: canvas.width, height: canvas.height, uniqueColors: colors.size, hash };
      });
    }

    const initialSig = await sampleCanvasSignature();
    expect(initialSig.width).toBe(640);
    expect(initialSig.height).toBe(480);
    expect(initialSig.uniqueColors).toBeGreaterThanOrEqual(2);

    // Screenshot 1: Light theme default view (Atkinson + Sphere + Split)
    if (!isMobile) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.waitForTimeout(80);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dithering-lab-desktop-light.png') });
    }
    else {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dithering-lab-mobile-light.png'), fullPage: true });
    }

    // 3. Switch sample images
    await page.getByTestId('sample-architecture').click();
    await page.waitForTimeout(120);
    const archSig = await sampleCanvasSignature();
    expect(archSig.hash).not.toBe(initialSig.hash);

    await page.getByTestId('sample-alpine').click();
    await page.waitForTimeout(120);
    const alpineSig = await sampleCanvasSignature();
    expect(alpineSig.hash).not.toBe(archSig.hash);

    await page.getByTestId('sample-bust').click();
    await page.waitForTimeout(120);
    const bustSig = await sampleCanvasSignature();
    expect(bustSig.hash).not.toBe(alpineSig.hash);

    await page.getByTestId('sample-sphere').click();
    await page.waitForTimeout(120);

    // 4. Switch algorithms and verify pixel output changes
    await page.getByTestId('algo-bayer-4').click();
    await page.waitForTimeout(120);
    const bayerSig = await sampleCanvasSignature();
    expect(bayerSig.uniqueColors).toBeGreaterThanOrEqual(2);

    await page.getByTestId('algo-floyd-steinberg').click();
    await page.waitForTimeout(120);
    const fsSig = await sampleCanvasSignature();
    expect(fsSig.hash).not.toBe(bayerSig.hash);

    await page.getByTestId('algo-blue-noise').click();
    await page.waitForTimeout(120);
    const blueNoiseSig = await sampleCanvasSignature();
    expect(blueNoiseSig.hash).not.toBe(fsSig.hash);

    // 5. Braille & ASCII text modes + clipboard copy
    await page.getByTestId('algo-braille').click();
    const previewOutput = page.getByTestId('text-preview-output');
    await expect(previewOutput).toBeVisible();
    const brailleText = (await previewOutput.textContent()) ?? '';
    expect(brailleText.length).toBeGreaterThan(200);
    expect(/[\u2800-\u28FF]/.test(brailleText)).toBe(true);

    if (!isMobile) {
      await lab.screenshot({ path: path.join(SCREENSHOT_DIR, 'dithering-lab-desktop-braille.png') });
    }

    // Grant clipboard permission in Chromium and click copy
    if (browserName === 'chromium') {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    await page.getByTestId('copy-text-btn').click();
    await expect(page.getByTestId('copy-text-btn')).toContainText(/복사됨|Copied/);

    await page.getByTestId('algo-ascii').click();
    await page.waitForTimeout(120);
    const asciiText = (await previewOutput.textContent()) ?? '';
    expect(asciiText.length).toBeGreaterThan(200);
    expect(/[.:=+*#%@]/.test(asciiText)).toBe(true);

    // Return to Atkinson for palette & split tests
    await page.getByTestId('algo-atkinson').click();
    await page.waitForTimeout(120);

    // 6. Test Split slider keyboard interaction and toggle
    const splitSlider = page.getByTestId('split-slider');
    await expect(splitSlider).toHaveAttribute('aria-valuenow', '50');
    await splitSlider.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(splitSlider).toHaveAttribute('aria-valuenow', '60');

    await page.getByTestId('split-toggle').click();
    await expect(splitSlider).toBeHidden();
    await page.getByTestId('split-toggle').click();
    await expect(splitSlider).toBeVisible();

    // 7. Test Palette presets (Game Boy 4-shade + Amber CRT + Custom 2-color)
    await page.getByTestId('palette-gameboy').click();
    await page.waitForTimeout(150);
    const gbSig = await sampleCanvasSignature();
    expect(gbSig.uniqueColors).toBeGreaterThanOrEqual(3);

    await page.getByTestId('palette-amber-crt').click();
    await page.waitForTimeout(120);
    const amberSig = await sampleCanvasSignature();
    expect(amberSig.hash).not.toBe(gbSig.hash);

    await page.getByTestId('palette-custom').click();
    await expect(page.getByTestId('custom-color-controls')).toBeVisible();
    await page.getByTestId('custom-fg-input').fill('#1d4ed8');
    await page.waitForTimeout(120);

    // Switch back to Game Boy for dark theme screenshot
    await page.getByTestId('palette-amber-crt').click();
    await page.waitForTimeout(120);

    // 8. Test Invert & Reset + Sliders
    const beforeInvertSig = await sampleCanvasSignature();
    await page.getByTestId('invert-btn').click();
    await page.waitForTimeout(120);
    const afterInvertSig = await sampleCanvasSignature();
    expect(afterInvertSig.hash).not.toBe(beforeInvertSig.hash);
    await page.getByTestId('reset-btn').click();
    await page.waitForTimeout(120);

    // 9. Test PNG download
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('download-png-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^dither-atkinson-amber-crt\.png$/);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    if (downloadPath) {
      expect(fs.statSync(downloadPath).size).toBeGreaterThan(1000);
    }

    // 10. Test local file upload (1x1 minimal valid PNG buffer via file input)
    const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADklEQVQI12NgQAKM9BQAADAAAWjY4h4AAAAASUVORK5CYII=';
    const fileInput = lab.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'upload-test.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pngBase64, 'base64'),
    });
    await page.waitForTimeout(150);
    await expect(page.getByTestId('render-timing')).toContainText('32×32');

    // Switch back to sphere + classic-mac for dark theme verification
    await page.getByTestId('sample-sphere').click();
    await page.getByTestId('palette-amber-crt').click();
    await page.waitForTimeout(150);

    // 11. Toggle Dark Mode via document root (matching ThemeInit / blog theme store)
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await page.waitForTimeout(150);
    if (!isMobile) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dithering-lab-desktop-dark.png') });
    }
    else {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dithering-lab-mobile-dark.png'), fullPage: true });
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
