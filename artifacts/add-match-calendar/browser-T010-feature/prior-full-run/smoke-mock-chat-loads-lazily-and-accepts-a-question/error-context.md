# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.spec.js >> mock chat loads lazily and accepts a question
- Location: e2e\smoke.spec.js:12:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('.chat-bubble.ai').last()
Expected pattern: /金靴|Golden Boot/
Received string:  "Here's what I can tell you:| Question | Answer ||---|---|| Go"

Call log:
  - Expect "toContainText" with timeout 15000ms
  - waiting for locator('.chat-bubble.ai').last()
    4 × locator resolved to <div class="chat-bubble ai">…</div>
      - unexpected value "Looking up the data…"
    - locator resolved to <div class="chat-bubble ai is-streaming">…</div>
    - unexpected value "Her"
    - locator resolved to <div class="chat-bubble ai is-streaming">…</div>
    - unexpected value "Here's what I can tell you:| Question "
    - locator resolved to <div class="chat-bubble ai is-streaming">…</div>
    - unexpected value "Here's what I can tell you:| Question | Answer ||---|---|| Go"
  - Page crashed

```

```yaml
- text: "Here's what I can tell you: | Question | Answer | |---|---| | Go"
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test('routes, language switch and schedule filters are available', async ({ page }) => {
  4  |   await page.goto('/#/schedule');
  5  |   await expect(page.locator('.schedule-page')).toBeVisible();
  6  |   await page.getByRole('button', { name: /三十二强|Round of 32/ }).click();
  7  |   await expect(page.locator('.match-section:visible')).not.toHaveCount(0);
  8  |   await page.locator('#langToggle').click();
  9  |   await expect(page.locator('#navLinks')).toContainText(/Home|首页/);
  10 | });
  11 | 
  12 | test('mock chat loads lazily and accepts a question', async ({ page }) => {
  13 |   await page.goto('/?mock#/');
  14 |   await page.locator('#chatToggle').click();
  15 |   await expect(page.locator('#chatPanel')).toHaveClass(/open/);
  16 |   await page.locator('#chatInput').fill('冠军是谁？');
  17 |   await page.locator('#chatSend').click();
  18 |   await expect(page.locator('.chat-bubble.user')).toContainText('冠军是谁？');
> 19 |   await expect(page.locator('.chat-bubble.ai').last()).toContainText(/金靴|Golden Boot/, { timeout: 15_000 });
     |                                                        ^ Error: expect(locator).toContainText(expected) failed
  20 | });
  21 | 
```