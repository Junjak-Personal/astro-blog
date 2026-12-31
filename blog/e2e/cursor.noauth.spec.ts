import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

/** 마우스 자리에 커서 그림이 실제로 칠해졌는지 화면 픽셀로 본다. 그림 대신 단색을 넣어 다른 그림과 구별한다. */
async function cursorIsPainted(page: Page, x: number, y: number) {
  await page.mouse.move(x - 4, y - 4);
  await page.mouse.move(x, y);
  return paintedAt(page, x, y);
}

async function paintedAt(page: Page, x: number, y: number) {
  const png = await page.screenshot({ clip: { x: x + 12, y: y + 12, width: 4, height: 4 } });
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const ctx = new OffscreenCanvas(4, 4).getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const [r, g, b] = ctx.getImageData(1, 1, 1, 1).data;
    return r > 240 && g < 15 && b > 240;
  }, png.toString('base64'));
}

async function openVending(page: Page) {
  await expect(page.getByTestId('tokyo-vending-scene')).toHaveAttribute('style', /translate/);
}

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch devices have no custom cursor');
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('.pelica-sprite { background: rgb(255 0 255) !important; } #pelica-cursor { transition: none !important; }');
      document.adoptedStyleSheets = [sheet];
    });
    localStorage.setItem('playground:tokyo-vending:collection', JSON.stringify({ 0: 1, 1: 1 }));
  });
});

test('cursor stays above the can viewer and the catalog', async ({ page }) => {
  await page.goto('/playground/tokyo-vending/', { waitUntil: 'load' });
  await openVending(page);
  const catalog = page.getByTestId('tokyo-vending-catalog');
  const viewer = page.getByTestId('tokyo-vending-viewer');
  await expect.poll(() => cursorIsPainted(page, 640, 400), 'before opening').toBe(true);

  for (let round = 0; round < 3; round++) {
    await page.getByTestId('tokyo-vending-book').click();
    await expect(catalog).toBeVisible();
    const focused = await page.evaluate(() => document.activeElement?.closest('dialog')?.dataset.part);
    expect(focused, 'raising the cursor keeps the focus in the dialog').toBe('catalog');
    await expect.poll(() => cursorIsPainted(page, 640, 400), `catalog ${round}`).toBe(true);

    await page.getByTestId('tokyo-vending-shelf-0').click();
    await expect(viewer).toBeVisible();
    await expect.poll(() => cursorIsPainted(page, 640, 400), `viewer ${round}`).toBe(true);

    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    await expect(catalog).toBeHidden();
    await expect.poll(() => cursorIsPainted(page, 640, 400), `closed ${round}`).toBe(true);
  }
});

test('cursor stays above a dialog opened without moving the mouse', async ({ page }) => {
  await page.goto('/playground/tokyo-vending/', { waitUntil: 'load' });
  await openVending(page);
  await expect.poll(() => cursorIsPainted(page, 640, 400)).toBe(true);
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('dialog[data-part="viewer"]')!.showModal());
  await expect(page.getByTestId('tokyo-vending-viewer')).toBeVisible();
  expect(await paintedAt(page, 640, 400)).toBe(true);
  // 커서는 클릭을 가로채지 않는다
  expect(await page.evaluate(() => !!document.elementFromPoint(650, 410)?.closest('dialog'))).toBe(true);
});

test('cursor survives client navigation', async ({ page }) => {
  await page.goto('/playground/tokyo-vending/', { waitUntil: 'load' });
  await openVending(page);
  await page.getByTestId('tokyo-vending-book').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('article-back-button').click();
  await page.waitForURL(/\/playground\/?$/);
  await expect.poll(() => cursorIsPainted(page, 640, 400), 'list').toBe(true);

  await page.goBack();
  await openVending(page);
  await expect.poll(() => cursorIsPainted(page, 640, 400), 'back on the page').toBe(true);
  await page.getByTestId('tokyo-vending-book').click();
  await expect.poll(() => cursorIsPainted(page, 640, 400), 'catalog after navigation').toBe(true);
});

test('cursor stays above popovers and fullscreen elements', async ({ page }) => {
  await page.goto('/playground/', { waitUntil: 'load' });
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'cover';
    box.popover = 'auto';
    box.style.cssText = 'width:100vw;height:100vh;max-width:none;max-height:none;margin:0;border:0;background:rgb(0 128 0)';
    document.body.append(box);
    box.showPopover();
  });
  await expect.poll(() => cursorIsPainted(page, 640, 400), 'popover').toBe(true);
  expect(await page.evaluate(() => document.querySelector('#cover')!.matches(':popover-open'))).toBe(true);

  await page.evaluate(() => {
    const cover = document.querySelector<HTMLElement>('#cover')!;
    cover.hidePopover();
    cover.popover = null;
    cover.addEventListener('click', () => void cover.requestFullscreen());
    cover.style.cssText += ';position:fixed;inset:0;z-index:9999';
  });
  await page.mouse.click(640, 400);
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe('cover');
  await expect.poll(() => cursorIsPainted(page, 640, 400), 'fullscreen').toBe(true);
});
