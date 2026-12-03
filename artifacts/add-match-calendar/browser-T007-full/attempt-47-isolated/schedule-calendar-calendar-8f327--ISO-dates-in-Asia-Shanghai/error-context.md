# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: schedule-calendar.spec.js >> calendar preserves ISO dates in Asia/Shanghai
- Location: e2e\schedule-calendar.spec.js:35:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:4173/#/schedule
Call log:
  - navigating to "http://127.0.0.1:4173/#/schedule", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { installDateData, dateMatches } from './fixtures/schedule-date.js';
  3  | 
  4  | for (const lang of ['zh', 'en']) for (const theme of ['dark', 'light']) for (const width of [390, 1440]) {
  5  |   test(`calendar interaction and layout ${lang} ${theme} ${width}`, async ({ page }, info) => {
  6  |     await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  7  |     await page.addInitScript(({ lang, theme }) => { localStorage.setItem('wc2026-lang', lang); localStorage.setItem('wc2026-theme', theme); }, { lang, theme });
  8  |     await installDateData(page); await page.goto('/#/schedule');
  9  |     const trigger = page.locator('[data-calendar-open="start"]');
  10 |     await trigger.click();
  11 |     const dialog = page.getByRole('dialog'); await expect(dialog).toBeVisible();
  12 |     const bounds = await dialog.boundingBox(); expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
  13 |     expect(await dialog.locator('button:not(:disabled),input,select').evaluateAll(nodes => nodes.every(node => {
  14 |       const r = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  15 |     }))).toBe(true);
  16 |     await page.screenshot({ path: info.outputPath('calendar.png'), animations: 'disabled' });
  17 |     await page.locator('[data-calendar-day="2026-06-12"]').click();
  18 |     await expect(trigger).toBeFocused(); await expect(dialog).toHaveCount(0);
  19 |     await expect(page.locator('[data-date-field="start"]')).toHaveValue('2026-06-12');
  20 |     await expect(page.locator('.schedule-page .match-card')).toHaveCount(3);
  21 |     await expect(page.locator('[data-date-pending]')).toBeVisible();
  22 |     await page.locator('[data-calendar-open="end"]').click(); await page.locator('[data-calendar-day="2026-06-12"]').click();
  23 |     await page.locator('[data-date-action="apply"]').click();
  24 |     await expect(page.locator('.schedule-page .match-card')).toHaveCount(1);
  25 |     await expect(page.locator('.schedule-page .match-card')).toHaveAttribute('data-route', '/match/102');
  26 |     await trigger.click(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Escape');
  27 |     await expect(trigger).toBeFocused(); await expect(page.locator('[data-date-field="start"]')).toHaveValue('2026-06-12');
  28 |     await trigger.click(); await page.locator('#langToggle').click();
  29 |     await expect(dialog).toHaveCount(0); await expect(page.locator('[data-date-field="start"]')).toHaveValue('2026-06-12');
  30 |     await trigger.click(); await page.locator('#themeToggle').focus(); await page.keyboard.press('Enter'); await expect(dialog).toBeVisible(); await trigger.focus(); await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
  31 |   });
  32 | }
  33 | 
  34 | for (const timezoneId of ['UTC', 'Asia/Shanghai', 'Pacific/Apia']) {
  35 |   test(`calendar preserves ISO dates in ${timezoneId}`, async ({ browser }) => {
  36 |     const context = await browser.newContext({ timezoneId }); const page = await context.newPage();
> 37 |     await installDateData(page, dateMatches.map((match, i) => ({...match, date: ['2024-02-28','2024-02-29','2024-03-01'][i]}))); await page.goto('http://127.0.0.1:4173/#/schedule');
     |                                                                                                                                             ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:4173/#/schedule
  38 |     await page.locator('[data-date-field="start"]').fill('2024-02-28');
  39 |     await page.locator('[data-calendar-open="start"]').click(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  40 |     await expect(page.locator('[data-date-field="start"]')).toHaveValue('2024-02-29');
  41 |     await context.close();
  42 |   });
  43 | }
  44 | 
```