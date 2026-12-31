import type { Locator, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test } from '@playwright/test';

const COLLECTION_KEY = 'playground:tokyo-vending:collection';
const SCREENSHOT_DIR = process.env.TOKYO_VENDING_SCREENSHOT_DIR
  ? path.resolve(process.env.TOKYO_VENDING_SCREENSHOT_DIR)
  : null;

const LOCALES = [
  { prefix: '', title: '도쿄 심야 자판기' },
  { prefix: '/en', title: 'Tokyo Night Vending' },
  { prefix: '/jp', title: '東京深夜自販機' },
] as const;
const VIEWPORTS = [
  { name: '375', width: 375, height: 667 },
  { name: '1280', width: 1280, height: 800 },
] as const;

async function shot(page: Page, name: string) {
  if (!SCREENSHOT_DIR)
    return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`) });
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/giscus/i.test(`${msg.text()} ${msg.location().url}`))
      errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

/** 살아 있는 소리와 예약된 화면 갱신을 센다 */
async function trackResources(page: Page) {
  await page.addInitScript(() => {
    const live = { contexts: [] as AudioContext[] };
    Object.assign(window, { __live: live });
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        live.contexts.push(this);
      }
    };
  });
}
function audioStates(page: Page) {
  return page.evaluate(() => (window as Window & { __live?: { contexts: AudioContext[] } }).__live?.contexts.map((ctx) => ctx.state) ?? []);
}

/** 1초 동안 골목이 몇 번 그려지는지 센다 */
function countFrames(page: Page) {
  return page.evaluate(async () => {
    const proto = CanvasRenderingContext2D.prototype;
    const original = proto.putImageData;
    let frames = 0;
    proto.putImageData = function (this: CanvasRenderingContext2D, ...args: Parameters<typeof original>) {
      if (this.canvas.dataset.part === 'scene')
        frames++;
      return original.apply(this, args);
    } as typeof original;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    proto.putImageData = original;
    return frames;
  });
}

async function gotoLab(page: Page, prefix = '') {
  const res = await page.goto(`${prefix}/playground/tokyo-vending`, { waitUntil: 'networkidle' });
  expect(res?.status()).toBe(200);
  // 배경 캔버스의 크기는 자판기가 시작된 뒤에 정해진다
  await expect(page.getByTestId('tokyo-vending-scene')).toHaveAttribute('style', /translate/);
}

async function rapidClick(locator: Locator, times: number) {
  await locator.evaluate((el, n) => {
    for (let i = 0; i < n; i++)
      (el as HTMLElement).click();
  }, times);
}
const door = (page: Page) => page.getByTestId('tokyo-vending-door');
const led = (page: Page) => page.getByTestId('tokyo-vending-led');

async function insertCoin(page: Page) {
  await page.getByTestId('tokyo-vending-coin').click();
  await expect(led(page)).toHaveText('100円入りました。飲み物を選んでください');
}

for (const vp of VIEWPORTS) {
  test.describe(`Tokyo vending ${vp.name}px`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const { prefix, title } of LOCALES) {
      test(`list card and detail page (${prefix || '/ko'})`, async ({ page }) => {
        await page.goto(`${prefix}/playground`, { waitUntil: 'networkidle' });
        const card = page.locator(`a[href="${prefix}/playground/tokyo-vending"]`).first();
        await card.scrollIntoViewIfNeeded();
        const heading = card.locator('h3');
        await expect(heading).toHaveText(title);
        expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
        await expect.poll(() => card.locator('img.project-thumbnail').evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        await shot(page, `list-${vp.name}${prefix.replace('/', '-') || '-ko'}`);

        const errors = trackErrors(page);
        await gotoLab(page, prefix);
        await expect(page.locator('h1')).toHaveText(title);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await shot(page, `detail-${vp.name}${prefix.replace('/', '-') || '-ko'}`);
        expect(errors).toEqual([]);
      });
    }

    test('coin, can, door, catalog, and reload', async ({ page }) => {
      const errors = trackErrors(page);
      await trackResources(page);
      await gotoLab(page);
      expect(await audioStates(page), 'no sound before the first press').toEqual([]);

      await insertCoin(page);
      expect(await audioStates(page)).toHaveLength(1);
      await page.getByTestId('tokyo-vending-can-2').click();
      await expect(door(page)).toHaveAttribute('aria-label', /1本/);
      await door(page).click();

      const viewer = page.getByTestId('tokyo-vending-viewer');
      await expect(viewer).toBeVisible();
      await expect(page.getByTestId('tokyo-vending-viewer-name')).toHaveText('終電逃しコーヒー');
      const box = await page.getByTestId('tokyo-vending-viewer-canvas').boundingBox();
      if (!box)
        throw new Error('viewer canvas has no box');
      await page.waitForTimeout(900);
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
      await page.mouse.down();
      // 창 밖까지 끌어도 닫히지 않는다
      await page.mouse.move(box.x + box.width * 0.8 - 280, box.y + box.height / 2, { steps: 12 });
      await expect(page.getByTestId('tokyo-vending-viewer-back')).toBeVisible();
      await page.mouse.up();
      await expect(viewer).toBeVisible();
      await page.getByTestId('tokyo-vending-viewer-open').click();
      await expect(page.getByTestId('tokyo-vending-viewer-taste')).toBeVisible();
      await shot(page, `viewer-${vp.name}`);
      await page.getByTestId('tokyo-vending-viewer-keep').click();
      await expect(viewer).toBeHidden();

      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.getByTestId('tokyo-vending-count')).toHaveText('1/15');
      await page.getByTestId('tokyo-vending-book').click();
      await expect(page.getByTestId('tokyo-vending-shelf-0')).toBeEnabled();
      await expect(page.getByTestId('tokyo-vending-shelf-1')).toBeDisabled();
      await shot(page, `catalog-${vp.name}`);
      await page.getByTestId('tokyo-vending-shelf-0').click();
      await expect(viewer).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(viewer).toBeHidden();
      expect(errors).toEqual([]);
    });
  });
}

test.describe('Tokyo vending behaviour', () => {
  test('rapid presses spend one coin and give one can', async ({ page }) => {
    // 당첨은 한 개를 더 주므로 꽝으로 고정한다
    await page.addInitScript(() => {
      Math.random = () => 0.5;
    });
    await gotoLab(page);
    await rapidClick(page.getByTestId('tokyo-vending-coin'), 10);
    await expect(led(page)).toHaveText('100円入りました。飲み物を選んでください');
    await page.getByTestId('tokyo-vending-window').evaluate((el) => {
      const buttons = el.querySelectorAll('button');
      for (let i = 0; i < 24; i++)
        buttons[i % buttons.length].click();
    });
    // 떨어지는 중에 다른 버튼을 눌러도 순서가 꼬이지 않는다
    await rapidClick(page.getByTestId('tokyo-vending-coin'), 5);
    await rapidClick(door(page), 5);
    await expect(led(page)).toHaveText(/ハズレ$/);
    await expect(door(page)).toHaveAttribute('aria-label', '缶を取り出す、1本');
    await insertCoin(page);
  });

  test('each hidden can drops once however fast it is pressed', async ({ page }) => {
    await gotoLab(page);
    await rapidClick(page.getByTestId('tokyo-vending-tower'), 12);
    await rapidClick(page.getByTestId('tokyo-vending-cat'), 12);
    await rapidClick(page.getByTestId('tokyo-vending-note'), 12);
    await page.waitForTimeout(1300);
    await expect(door(page)).toHaveAttribute('aria-label', '缶を取り出す、3本');
  });

  test('stops off screen and cleans up when leaving through the client router', async ({ page }) => {
    await trackResources(page);
    await gotoLab(page);
    await page.getByTestId('tokyo-vending-cat').click();
    expect(await countFrames(page)).toBeGreaterThan(5);
    expect(await audioStates(page)).toEqual(['running']);

    // 화면 밖에서는 그림도 소리도 멈춘다
    await page.setViewportSize({ width: 800, height: 400 });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => audioStates(page)).toEqual(['suspended']);
    expect(await countFrames(page)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => audioStates(page)).toEqual(['running']);

    // 캔이 떨어지는 중에 떠난다
    await insertCoin(page);
    await rapidClick(page.getByTestId('tokyo-vending-can-0'), 1);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.getByTestId('article-back-button').click();
    await page.waitForURL(/\/playground\/?$/);
    await expect.poll(() => audioStates(page)).toEqual(['closed']);
    await page.waitForTimeout(1500);

    // 다시 들어와도 한 벌만 돈다
    await page.goBack();
    await expect(page.getByTestId('tokyo-vending-scene')).toHaveAttribute('style', /translate/);
    await page.setViewportSize({ width: 800, height: 900 });
    const frames = await countFrames(page);
    expect(frames).toBeGreaterThan(5);
    expect(frames).toBeLessThanOrEqual(34);
    expect(errors).toEqual([]);
  });

  test('respects reduced motion and ignores a broken save', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((key) => localStorage.setItem(key, '{broken'), COLLECTION_KEY);
    await gotoLab(page);
    await expect(page.getByTestId('tokyo-vending-count')).toHaveText('0/15');
    // LED 글자는 읽을 수 있게 계속 흐르므로 위쪽 절반(비, 전철, 고양이)만 비교한다
    const pixels = () => page.getByTestId('tokyo-vending-scene').evaluate((el) => {
      const canvas = el as HTMLCanvasElement;
      return canvas.getContext('2d')?.getImageData(0, 0, canvas.width, Math.floor(canvas.height / 2)).data.join() ?? '';
    });
    const before = await pixels();
    await page.waitForTimeout(800);
    expect(await pixels()).toBe(before);
  });

  test('page styles and other pages stay untouched', async ({ page }) => {
    await gotoLab(page);
    const outside = await page.evaluate(() => {
      const heading = document.querySelector('.article-entry > h2');
      return {
        headingFont: heading && getComputedStyle(heading).fontFamily,
        headingRule: heading && getComputedStyle(heading, '::before').content,
        bodyOverflow: getComputedStyle(document.body).overflowY,
      };
    });
    expect(outside.headingFont).not.toContain('Galmuri');
    expect(outside.headingRule).not.toBe('none');
    expect(outside.bodyOverflow).not.toBe('hidden');
  });
});

test.describe('Tokyo vending touch', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test('swiping over the machine scrolls the page', async ({ page }) => {
    await gotoLab(page);
    const stage = page.getByTestId('tokyo-vending-stage');
    await stage.scrollIntoViewIfNeeded();
    const box = await stage.boundingBox();
    if (!box)
      throw new Error('stage has no box');
    const before = await page.evaluate(() => window.scrollY);
    const client = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2;
    await client.send('Input.synthesizeScrollGesture', { x, y: 400, yDistance: -250, gestureSourceType: 'touch' });
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 100);
  });
});
