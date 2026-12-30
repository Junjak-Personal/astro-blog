import type { Locator, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const SCREENSHOT_DIR = process.env.FOURIER_LAB_SCREENSHOT_DIR ? path.resolve(process.env.FOURIER_LAB_SCREENSHOT_DIR) : null;

const ROUTES = [
  { locale: 'ko', detail: '/playground/fourier-lab', list: '/playground', title: '푸리에 드로잉', tab2d: '2D 드로잉', tab1d: '1D 파형', copy: 'SVG path 복사', copied: '복사됨', none: '없음' },
  { locale: 'en', detail: '/en/playground/fourier-lab', list: '/en/playground', title: 'Fourier Drawing', tab2d: '2D Drawing', tab1d: '1D Waveform', copy: 'Copy SVG path', copied: 'Copied', none: 'none' },
  { locale: 'jp', detail: '/jp/playground/fourier-lab', list: '/jp/playground', title: 'フーリエドローイング', tab2d: '2D ドローイング', tab1d: '1D 波形', copy: 'SVG path をコピー', copied: 'コピーしました', none: 'なし' },
] as const;

const VIEWPORTS = [
  { name: 'mobile-375', width: 375, height: 667, touch: true },
  { name: 'desktop-1280', width: 1280, height: 800, touch: false },
] as const;

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    // The comment widget is not part of this page's scope and 404s on previews.
    if (msg.type() === 'error' && !/giscus\.app/.test(msg.text()))
      errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

async function noHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth, `${label}: scrollWidth ${metrics.scrollWidth} must not exceed innerWidth ${metrics.innerWidth}`).toBeLessThanOrEqual(metrics.innerWidth);
}

/** Pixels with a solid alpha and a cheap fingerprint of the backing store. */
async function canvasStats(canvas: Locator) {
  return canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext('2d');
    if (!ctx || c.width === 0 || c.height === 0)
      return { width: 0, height: 0, solid: 0, hash: 0 };
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let solid = 0;
    let hash = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] >= 200)
        solid += 1;
      if (data[i + 3] > 0)
        hash = (hash * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7 + data[i + 3] * 11 + i) >>> 0;
    }
    return { width: c.width, height: c.height, solid, hash };
  });
}

async function expectCanvasDrawn(canvas: Locator, label: string) {
  await expect.poll(async () => (await canvasStats(canvas)).solid, { message: `${label}: canvas should hold drawn pixels` }).toBeGreaterThan(150);
  const png = await canvas.screenshot();
  const stats = await sharp(png).stats();
  const spread = Math.max(...stats.channels.slice(0, 3).map((channel) => channel.stdev));
  expect(spread, `${label}: canvas screenshot should not be a flat colour (stdev ${spread.toFixed(2)})`).toBeGreaterThan(4);
}

async function phaseOf(canvas: Locator): Promise<number> {
  return Number(await canvas.getAttribute('data-phase'));
}

async function dispatchStroke(canvas: Locator, points: Array<{ x: number; y: number }>, pointerType: 'mouse' | 'touch' | 'pen') {
  await canvas.evaluate((el, payload) => {
    const pointerId = 21;
    const init = (x: number, y: number, buttons: number) => ({
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: payload.pointerType,
      isPrimary: true,
      button: 0,
      buttons,
      clientX: x,
      clientY: y,
    });
    const [first, ...rest] = payload.points;
    el.dispatchEvent(new PointerEvent('pointerdown', init(first.x, first.y, 1)));
    for (const p of rest)
      el.dispatchEvent(new PointerEvent('pointermove', init(p.x, p.y, 1)));
    const last = payload.points[payload.points.length - 1];
    el.dispatchEvent(new PointerEvent('pointerup', init(last.x, last.y, 0)));
  }, { points, pointerType });
}

/** A rounded square loop, large enough to pass the minimum stroke length. */
async function loopAround(canvas: Locator, scale = 0.32) {
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;
  const half = Math.min(box!.width, box!.height) * scale;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 60; i += 1) {
    const t = (i / 60) * Math.PI * 2;
    points.push({ x: cx + Math.cos(t) * half * (1 + 0.25 * Math.cos(3 * t)), y: cy + Math.sin(t) * half * 0.8 });
  }
  return points;
}

async function enableDarkTheme(page: Page) {
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
}

function shotPath(name: string): string | null {
  if (!SCREENSHOT_DIR)
    return null;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

for (const route of ROUTES) {
  test.describe(`Fourier Drawing routes (${route.locale})`, () => {
    test(`${route.locale}: detail route answers 200 and the list card shows the whole title`, async ({ page, request }) => {
      const response = await request.get(route.detail);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain(route.title);
      expect(html).toContain('data-testid="fourier-lab"');

      const listResponse = await page.goto(route.list, { waitUntil: 'networkidle' });
      expect(listResponse?.status()).toBe(200);
      const card = page.locator('a[href*="/playground/fourier-lab"]').first();
      await expect(card).toBeVisible();
      const title = card.locator('.article-title');
      await expect(title).toHaveText(route.title);
      const fits = await title.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          clipped: el.scrollWidth > el.clientWidth + 1,
          ellipsis: style.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth,
          lines: Math.round(el.getBoundingClientRect().height / Number.parseFloat(style.lineHeight || '1')),
        };
      });
      expect(fits.clipped).toBe(false);
      expect(fits.ellipsis).toBe(false);
      expect(fits.lines).toBeLessThanOrEqual(2);

      const thumb = card.locator('img.project-thumbnail');
      await expect(thumb).toBeVisible();
      expect(await thumb.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0)).toBe(true);
      await noHorizontalOverflow(page, `${route.locale} list`);
    });
  });

  for (const vp of VIEWPORTS) {
    test.describe(`Fourier Drawing layout ${route.locale} ${vp.name}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });

      test(`${route.locale} ${vp.name}: no horizontal overflow, both tabs draw, no console errors`, async ({ page }) => {
        const errors = trackErrors(page);
        const response = await page.goto(route.detail, { waitUntil: 'networkidle' });
        expect(response?.status()).toBe(200);

        const lab = page.getByTestId('fourier-lab');
        await expect(lab).toBeVisible();
        await expect(page.getByTestId('tab-2d')).toHaveText(route.tab2d);
        await expect(page.getByTestId('tab-1d')).toHaveText(route.tab1d);
        await lab.scrollIntoViewIfNeeded();

        // The first screen already shows a playing preset.
        const canvas = page.getByTestId('fourier-canvas');
        await expect(canvas).toBeVisible();
        await expectCanvasDrawn(canvas, 'first frame');
        await expect(canvas).toHaveAttribute('data-playing', 'true');
        await noHorizontalOverflow(page, `${route.locale} ${vp.name} 2D`);

        const box = await canvas.boundingBox();
        expect(box!.width).toBeGreaterThan(Math.min(vp.width, 700) * 0.6);
        const dpr = await canvas.evaluate((el) => ({ backing: (el as HTMLCanvasElement).width, css: el.getBoundingClientRect().width, dpr: window.devicePixelRatio }));
        expect(Math.abs(dpr.backing / Math.min(dpr.dpr, 2) - dpr.css)).toBeLessThanOrEqual(1.5);

        await page.getByTestId('tab-1d').click();
        const wave = page.getByTestId('wave-canvas');
        await expect(wave).toBeVisible();
        await expectCanvasDrawn(wave, 'wave first frame');
        await noHorizontalOverflow(page, `${route.locale} ${vp.name} 1D`);

        await page.getByTestId('tab-2d').click();
        await expect(page.getByTestId('fourier-canvas')).toBeVisible();
        await noHorizontalOverflow(page, `${route.locale} ${vp.name} back on 2D`);

        expect(errors).toEqual([]);
      });
    });
  }
}

test.describe('Fourier Drawing 2D interactions', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('playback, terms, spectrum toggles, presets, sample count and SVG copy', async ({ page, browserName }) => {
    const errors = trackErrors(page);
    await page.goto('/playground/fourier-lab', { waitUntil: 'networkidle' });
    const lab = page.getByTestId('fourier-lab');
    await lab.scrollIntoViewIfNeeded();
    const canvas = page.getByTestId('fourier-canvas');
    await expectCanvasDrawn(canvas, 'initial');

    // The first frame is a preset that is already playing, and the phase moves.
    await expect(lab).toHaveAttribute('data-source', 'heart');
    const phaseA = await phaseOf(canvas);
    await expect.poll(() => phaseOf(canvas)).not.toBe(phaseA);

    // Pause holds the phase, play resumes it.
    await page.getByTestId('play-btn').click();
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-state', 'paused');
    const frozen = await phaseOf(canvas);
    await page.waitForTimeout(450);
    expect(await phaseOf(canvas)).toBe(frozen);
    await page.getByTestId('scrub-slider').fill('700');
    await expect.poll(() => phaseOf(canvas)).toBeCloseTo(0.7, 2);
    await page.getByTestId('play-btn').click();
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-state', 'playing');
    await expect.poll(() => phaseOf(canvas)).not.toBeCloseTo(0.7, 2);

    // K: the error falls as terms are added and vanishes with all of them.
    const k = page.getByTestId('k-slider');
    const rms = page.getByTestId('rms-readout');
    const terms = page.getByTestId('active-terms');
    await k.focus();
    await page.keyboard.press('Home');
    await expect(terms).toHaveText('1 / 512');
    let previous = Number(await rms.textContent());
    expect(previous).toBeGreaterThan(0.1);
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('ArrowRight');
      const current = Number(await rms.textContent());
      expect(current).toBeLessThanOrEqual(previous);
      previous = current;
    }
    await page.keyboard.press('End');
    await expect(terms).toHaveText('512 / 512');
    await expect(rms).toHaveText('0.0000');
    await expect(page.getByTestId('relative-readout')).toHaveText('0.0%');
    await page.keyboard.press('Home');
    await expect(terms).toHaveText('1 / 512');
    for (let i = 0; i < 7; i += 1)
      await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('k-slider-value')).toHaveText('8');
    const rmsAtEight = Number(await rms.textContent());

    // Spectrum: turning the strongest term off removes it and raises the error.
    const strongest = page.getByTestId('spectrum-bar-1');
    await expect(strongest).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('reset-toggles-btn')).toBeDisabled();
    await strongest.click();
    await expect(strongest).toHaveAttribute('aria-selected', 'false');
    await expect(strongest).toHaveAttribute('data-forced', 'off');
    await expect(terms).toHaveText('7 / 512');
    expect(Number(await rms.textContent())).toBeGreaterThan(rmsAtEight * 5);
    await expect(page.getByTestId('reset-toggles-btn')).toBeEnabled();
    // Switching on a term beyond K forces it in.
    const weak = page.getByTestId('spectrum-bar--12');
    await expect(weak).toHaveAttribute('aria-selected', 'false');
    await weak.click();
    await expect(weak).toHaveAttribute('aria-selected', 'true');
    await expect(terms).toHaveText('8 / 512');
    await page.getByTestId('reset-toggles-btn').click();
    await expect(strongest).toHaveAttribute('aria-selected', 'true');
    await expect(terms).toHaveText('8 / 512');
    expect(Number(await rms.textContent())).toBeCloseTo(rmsAtEight, 4);

    // Keyboard on the chart: arrows move a cursor, Space toggles.
    const chart = page.getByTestId('spectrum-chart');
    await chart.focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < 80; i += 1) {
      if ((await chart.getAttribute('aria-activedescendant'))?.endsWith('-f2'))
        break;
      await page.keyboard.press('ArrowRight');
    }
    await expect(chart).toHaveAttribute('aria-activedescendant', /-f2$/);
    await page.keyboard.press('Space');
    await expect(page.getByTestId('spectrum-bar-2')).toHaveAttribute('aria-selected', 'false');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('spectrum-bar-2')).toHaveAttribute('aria-selected', 'true');

    // Log scale.
    await page.getByTestId('toggle-log').click();
    await expect(page.getByTestId('spectrum-chart')).toHaveAttribute('data-scale', 'log');
    await expect(page.getByTestId('toggle-log')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('toggle-log').click();
    await expect(page.getByTestId('spectrum-chart')).toHaveAttribute('data-scale', 'linear');

    // Presets change the picture; so do the display toggles.
    await page.getByTestId('play-btn').click();
    await page.getByTestId('scrub-slider').fill('400');
    await page.waitForTimeout(900);
    const heartHash = (await canvasStats(canvas)).hash;
    await page.getByTestId('preset-hangul').click();
    await expect(lab).toHaveAttribute('data-source', 'hangul');
    await expect(terms).toHaveText('110 / 512');
    await page.waitForTimeout(1300);
    const hangulHash = (await canvasStats(canvas)).hash;
    expect(hangulHash).not.toBe(heartHash);
    await expectCanvasDrawn(canvas, 'hangul');

    await page.getByTestId('toggle-circles').click();
    await expect(page.getByTestId('toggle-circles')).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(120);
    const withoutCircles = (await canvasStats(canvas)).hash;
    expect(withoutCircles).not.toBe(hangulHash);
    await page.getByTestId('toggle-original').click();
    await page.waitForTimeout(120);
    expect((await canvasStats(canvas)).hash).not.toBe(withoutCircles);
    await page.getByTestId('toggle-trail').click();
    await expect(page.getByTestId('toggle-trail')).toHaveAttribute('aria-pressed', 'false');

    // Sample count N.
    await page.getByTestId('n-128').click();
    await expect(terms).toHaveText('110 / 128');
    await page.getByTestId('n-64').click();
    await expect(terms).toHaveText('64 / 64');
    await page.getByTestId('n-256').click();
    await page.getByTestId('preset-note').click();
    await expect(terms).toHaveText('18 / 256');

    // Copy the rebuilt outline as an SVG path.
    if (browserName === 'chromium')
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByTestId('copy-svg-btn').click();
    await expect(page.getByTestId('copy-svg-btn')).toHaveAttribute('data-status', 'copied');
    await expect(page.getByTestId('copy-svg-btn')).toContainText('복사됨');
    if (browserName === 'chromium') {
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text.startsWith('M')).toBe(true);
      expect(text.endsWith(' Z')).toBe(true);
      expect(text.split('L')).toHaveLength(240);
      const numbers = [...text.matchAll(/-?\d+\.\d/g)].map((m) => Number(m[0]));
      expect(numbers.every((n) => n > -50 && n < 450)).toBe(true);
    }

    expect(errors).toEqual([]);
  });

  test('drawing a curve with a mouse and a touch pointer rebuilds it from circles', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/playground/fourier-lab', { waitUntil: 'networkidle' });
    const lab = page.getByTestId('fourier-lab');
    await lab.scrollIntoViewIfNeeded();
    const canvas = page.getByTestId('fourier-canvas');
    await expectCanvasDrawn(canvas, 'before drawing');
    expect(await canvas.evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');
    await expect(page.locator('.fl-hint')).toBeVisible();

    // A real mouse stroke.
    const box = await canvas.boundingBox();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;
    await page.mouse.move(cx - 120, cy);
    await page.mouse.down();
    for (let i = 1; i <= 50; i += 1) {
      const t = (i / 50) * Math.PI * 2;
      await page.mouse.move(cx - 120 * Math.cos(t), cy - 90 * Math.sin(t));
    }
    await page.mouse.up();
    await expect(lab).toHaveAttribute('data-source', 'custom');
    await expect(page.getByTestId('custom-badge')).toBeVisible();
    await expect(page.locator('.fl-hint')).toHaveCount(0);
    await expect(page.getByTestId('active-terms')).toHaveText('28 / 512');
    await page.waitForTimeout(1200);
    await expectCanvasDrawn(canvas, 'mouse drawing');

    // A very short stroke is ignored rather than replacing the shape.
    await dispatchStroke(canvas, [{ x: cx, y: cy }, { x: cx + 3, y: cy + 2 }, { x: cx + 4, y: cy + 1 }], 'mouse');
    await expect(lab).toHaveAttribute('data-source', 'custom');
    await expect(page.getByTestId('active-terms')).toHaveText('28 / 512');

    // A touch stroke goes through the same path.
    await page.getByTestId('preset-heart').click();
    await expect(lab).toHaveAttribute('data-source', 'heart');
    await dispatchStroke(canvas, await loopAround(canvas), 'touch');
    await expect(lab).toHaveAttribute('data-source', 'custom');
    await page.waitForTimeout(1000);
    await expectCanvasDrawn(canvas, 'touch drawing');

    // The original path is the dashed overlay; more terms bring the error to zero.
    await page.getByTestId('k-slider').focus();
    await page.keyboard.press('End');
    await expect(page.getByTestId('rms-readout')).toHaveText('0.0000');
    expect(errors).toEqual([]);
  });
});

test.describe('Fourier Drawing animation loop', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('stops while off screen or in a background tab and resumes afterwards', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/playground/fourier-lab', { waitUntil: 'networkidle' });
    const lab = page.getByTestId('fourier-lab');
    await lab.scrollIntoViewIfNeeded();
    const canvas = page.getByTestId('fourier-canvas');
    const start = await phaseOf(canvas);
    await expect.poll(() => phaseOf(canvas)).not.toBe(start);

    // Pushed far below the viewport, the observer pauses the loop.
    await lab.evaluate((el) => {
      el.style.transform = 'translateY(6000px)';
    });
    await page.waitForTimeout(500);
    const away = await phaseOf(canvas);
    await page.waitForTimeout(600);
    expect(await phaseOf(canvas)).toBe(away);
    await lab.evaluate((el) => {
      el.style.transform = '';
    });
    await lab.scrollIntoViewIfNeeded();
    await expect.poll(() => phaseOf(canvas)).not.toBe(away);

    // A hidden tab pauses it as well.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(500);
    const hidden = await phaseOf(canvas);
    await page.waitForTimeout(600);
    expect(await phaseOf(canvas)).toBe(hidden);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => phaseOf(canvas)).not.toBe(hidden);
    expect(errors).toEqual([]);
  });
});

test.describe('Fourier Drawing 1D waveform', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('phasor sum, partial sums and the Gibbs overshoot', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/playground/fourier-lab', { waitUntil: 'networkidle' });
    await page.getByTestId('fourier-lab').scrollIntoViewIfNeeded();
    await page.getByTestId('tab-1d').click();
    await expect(page.getByTestId('fourier-lab')).toHaveAttribute('data-mode', '1d');
    const wave = page.getByTestId('wave-canvas');
    await expectCanvasDrawn(wave, 'square');

    const phaseA = await phaseOf(wave);
    await expect.poll(() => phaseOf(wave)).not.toBe(phaseA);

    const slider = page.getByTestId('wave-k-slider');
    const overshoot = page.getByTestId('gibbs-readout');
    const peak = page.getByTestId('wave-peak');
    await expect(page.getByTestId('wave-order')).toHaveText('n = 13');
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(page.getByTestId('wave-order')).toHaveText('n = 1');
    // One term: the peak is 4/π.
    await expect(peak).toHaveText('1.2732');
    await page.keyboard.press('End');
    await expect(page.getByTestId('wave-order')).toHaveText('n = 159');
    // The overshoot settles near 8.95% of the jump, whatever the number of terms.
    const text = (await overshoot.textContent()) ?? '';
    const value = Number(/^([\d.]+)%/.exec(text)?.[1]);
    expect(value).toBeGreaterThan(8.9);
    expect(value).toBeLessThan(9.05);
    expect(text).toContain('8.95%');
    expect(Number(await peak.textContent())).toBeGreaterThan(1.178);
    expect(Number(await peak.textContent())).toBeLessThan(1.182);

    await page.getByTestId('wave-kind-sawtooth').click();
    await expect(page.getByTestId('wave-formula')).toContainText('(−1)');
    await expect(page.getByTestId('wave-order')).toHaveText('n = 80');
    await expectCanvasDrawn(wave, 'sawtooth');
    // The sawtooth approaches the same limit more slowly, from below.
    const sawtooth = Number(/^([\d.]+)%/.exec((await overshoot.textContent()) ?? '')?.[1]);
    expect(sawtooth).toBeGreaterThan(8);
    expect(sawtooth).toBeLessThan(8.95);

    await page.getByTestId('wave-kind-triangle').click();
    await expect(overshoot).toContainText('없음');
    expect(Number(await peak.textContent())).toBeLessThanOrEqual(1);
    await expectCanvasDrawn(wave, 'triangle');

    // Toggles redraw the canvas.
    await page.getByTestId('wave-kind-square').click();
    await page.getByTestId('play-btn').click();
    await page.getByTestId('scrub-slider').fill('300');
    await page.waitForTimeout(500);
    const before = (await canvasStats(wave)).hash;
    await page.getByTestId('wave-toggle-ideal').click();
    await page.waitForTimeout(150);
    const afterIdeal = (await canvasStats(wave)).hash;
    expect(afterIdeal).not.toBe(before);
    await page.getByTestId('wave-toggle-gibbs').click();
    await page.waitForTimeout(150);
    expect((await canvasStats(wave)).hash).not.toBe(afterIdeal);
    await page.getByTestId('wave-toggle-circles').click();
    await expect(page.getByTestId('wave-toggle-circles')).toHaveAttribute('aria-pressed', 'false');

    expect(errors).toEqual([]);
  });
});

test.describe('Fourier Drawing with reduced motion', () => {
  test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });

  test('starts on a still frame that can be scrubbed by hand', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/playground/fourier-lab', { waitUntil: 'networkidle' });
    await page.getByTestId('fourier-lab').scrollIntoViewIfNeeded();
    const canvas = page.getByTestId('fourier-canvas');
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-state', 'paused');
    await expectCanvasDrawn(canvas, 'still frame');
    const phase = await phaseOf(canvas);
    await page.waitForTimeout(700);
    expect(await phaseOf(canvas)).toBe(phase);
    const before = (await canvasStats(canvas)).hash;
    await page.getByTestId('scrub-slider').fill('800');
    await expect.poll(() => phaseOf(canvas)).toBeCloseTo(0.8, 2);
    await page.waitForTimeout(150);
    expect((await canvasStats(canvas)).hash).not.toBe(before);

    // Keyboard scrubbing on the canvas.
    await canvas.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => phaseOf(canvas)).toBeCloseTo(0.81, 2);

    await page.getByTestId('tab-1d').click();
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-state', 'paused');
    await expectCanvasDrawn(page.getByTestId('wave-canvas'), 'still wave');
    expect(errors).toEqual([]);
  });
});

test.describe('Fourier Drawing screenshots', () => {
  test.skip(!SCREENSHOT_DIR, 'set FOURIER_LAB_SCREENSHOT_DIR to capture screenshots');

  for (const vp of VIEWPORTS) {
    for (const theme of ['light', 'dark'] as const) {
      test(`captures ${vp.name} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/playground/fourier-lab', { waitUntil: 'networkidle' });
        const lab = page.getByTestId('fourier-lab');
        await lab.scrollIntoViewIfNeeded();
        if (theme === 'dark')
          await enableDarkTheme(page);
        // Keep the sticky navigation out of the element shots.
        await page.evaluate(() => {
          for (const el of document.querySelectorAll<HTMLElement>('*')) {
            const position = getComputedStyle(el).position;
            if (position === 'fixed' || position === 'sticky')
              el.style.visibility = 'hidden';
          }
        });
        await page.getByTestId('preset-butterfly').click();
        await page.waitForTimeout(1600);
        await page.getByTestId('toggle-original').click();
        await page.getByTestId('play-btn').click();
        await page.getByTestId('scrub-slider').fill('620');
        await page.waitForTimeout(200);
        const twoD = shotPath(`fourier-2d-${vp.name}-${theme}.png`);
        if (twoD)
          await lab.screenshot({ path: twoD });

        await page.getByTestId('tab-1d').click();
        await page.waitForTimeout(1000);
        const oneD = shotPath(`fourier-1d-${vp.name}-${theme}.png`);
        if (oneD)
          await lab.screenshot({ path: oneD });
      });
    }
  }
});
