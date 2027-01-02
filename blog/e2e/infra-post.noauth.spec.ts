import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function ready(page: Page, id: string) {
  const lab = page.getByTestId(id);
  await lab.scrollIntoViewIfNeeded();
  await expect(lab).toHaveAttribute('data-hydrated', 'true');
  expect(await lab.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  return lab;
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const links = page.locator('.toc-lists a');
  await expect(links.first()).toBeAttached();
  expect(await links.evaluateAll((nodes) => nodes.every((node) =>
    document.getElementById(decodeURIComponent(node.getAttribute('href')?.slice(1) ?? ''))))).toBe(true);
});

for (const prefix of ['', '/en', '/jp']) {
  test(`canary ${prefix || '/ko'}`, async ({ page }) => {
    await page.goto(`${prefix}/blog/web/architecture/ecs-canary-pause/`, { waitUntil: 'domcontentloaded' });
    const strategies = await ready(page, 'ecs-strategy-lab');
    await expect(strategies).toContainText('1/4');
    await page.getByTestId('ecs-strategy-input').fill('3');
    await expect(strategies).toContainText('75%');
    await expect(strategies).toContainText('v2 5%');
    await page.getByTestId('ecs-strategy-input').fill('4');
    await expect(strategies).toContainText('4/4');
    const samples = await ready(page, 'ecs-samples-lab');
    await expect(samples).toContainText('81.5%');
    await page.getByTestId('ecs-count-input').fill('20');
    await expect(samples).toContainText('35.8%');
    await page.getByTestId('ecs-share-input').fill('10');
    await expect(samples).toContainText('12.2%');
    const rollout = await ready(page, 'ecs-rollout-lab');
    const next = page.getByTestId('ecs-rollout-next');
    await next.click();
    await expect(rollout).toContainText('95%');
    await page.getByTestId('ecs-rollout-back').click();
    await expect(rollout.locator('svg text').last()).toHaveText('0%');
    await next.click();
    await next.click();
    await next.click();
    await expect(rollout.locator('svg text').last()).toHaveText('100%');
    await next.click();
    await expect(page.getByTestId('ecs-rollout-back')).toHaveCount(0);
    const pool = await ready(page, 'ecs-pool-lab');
    await expect(pool).toContainText('96 / 80');
    await page.getByTestId('ecs-pool-input').fill('10');
    await expect(pool).toContainText('80 / 80');
    await page.getByTestId('ecs-tasks-input').fill('3');
    await expect(pool).toContainText('60 / 80');
    const decision = await ready(page, 'ecs-decision-lab');
    for (const [i, action] of ['HOLD', 'ROLLBACK', 'ROLLBACK', 'HOLD', 'CONTINUE'].entries()) {
      await page.getByTestId(`ecs-decision-select-${i}`).click();
      await expect(decision).toContainText(action);
      await expect(decision).toContainText(i === 2 ? '0.0017%' : '0.0000%');
    }
  });

  test(`terraform ${prefix || '/ko'}`, async ({ page }) => {
    await page.goto(`${prefix}/blog/web/architecture/terraform-plan/`, { waitUntil: 'domcontentloaded' });
    const first = await ready(page, 'tf-first-lab');
    const next = page.getByTestId('tf-first-next');
    await next.click();
    await next.click();
    await page.getByTestId('tf-first-edit').click();
    await next.click();
    await expect(first).toContainText('1 added · input = 2');
    await next.click();
    await expect(first).toContainText('2 → 4');
    await next.click();
    for (let step = 0; step < 4; step++)
      await next.click();
    await expect(first).toContainText('No changes.');
    const change = await ready(page, 'tf-change-lab');
    await expect(change).toContainText('1 to change');
    await page.getByTestId('tf-change-toggle').click();
    await expect(change).toContainText('1 to destroy');
    const drift = await ready(page, 'tf-drift-lab');
    const apply = page.getByTestId('tf-apply-run');
    const plan = page.getByTestId('tf-plan-run');
    await page.getByTestId('tf-scale-up').click();
    await expect(apply).toBeDisabled();
    await plan.click();
    await expect(drift).toContainText('6 → 2');
    await apply.click();
    await expect(drift).toContainText('ECS2');
    await page.getByTestId('tf-scale-up').click();
    await page.getByTestId('tf-ignore-toggle').check();
    await plan.click();
    await expect(drift).toContainText('No changes.');
    await page.getByTestId('tf-count-input').fill('4');
    await expect(apply).toBeDisabled();
    await plan.click();
    await apply.click();
    await expect(drift).toContainText('state6');
    await expect(drift).toContainText('ECS6');
    await page.getByTestId('tf-drift-lab-reset').click();
    await expect(drift).toContainText('ECS2');
    const rename = await ready(page, 'tf-rename-lab');
    await expect(rename).toContainText('1 to destroy');
    await page.getByTestId('tf-moved-toggle').click();
    await expect(rename).toContainText('0 to destroy');
  });

  test(`AWS network ${prefix || '/ko'}`, async ({ page }) => {
    await page.goto(`${prefix}/blog/web/architecture/terraform-plan/`, { waitUntil: 'domcontentloaded' });
    const lab = await ready(page, 'tf-network-lab');
    const code = page.getByTestId('tf-source-code');
    const next = page.getByTestId('tf-network-next');
    const panel = page.getByTestId('tf-source-toggle');
    const blocks = ['data "aws_vpc"', 'resource "aws_lb"', 'resource "aws_lb_listener_rule"', 'resource "aws_ecs_service"', 'resource "aws_db_instance"'];
    for (const [index, block] of blocks.entries()) {
      if (index > 0)
        await next.click();
      await expect(page.getByTestId(`tf-network-step-${index}`)).toHaveAttribute('aria-pressed', 'true');
      await panel.click();
      await expect(code).toContainText(block);
      if (index > 0)
        await expect(code).not.toContainText(blocks[0]);
      await page.getByTestId('tf-source-all').check();
      await expect(code).toContainText('required_providers');
      for (const prev of blocks.slice(0, index + 1))
        await expect(code).toContainText(prev);
      expect(await lab.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await panel.click();
    }
    for (const [scenario, expected] of [['host', '404'], ['db', /시간 초과|timeout|タイムアウト/], ['ok', '200']] as const) {
      await page.getByTestId('tf-scenario-select').selectOption(scenario);
      await page.getByTestId('tf-request-send').click();
      await expect(lab.getByRole('status')).toContainText(expected);
    }
    await page.getByTestId('tf-network-prev').click();
    await expect(page.getByTestId('tf-request-send')).toHaveCount(0);
    await page.getByTestId('tf-network-lab-reset').click();
    await expect(page.getByTestId('tf-network-prev')).toBeDisabled();
  });
}
