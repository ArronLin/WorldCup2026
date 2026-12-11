import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const matches = JSON.parse(readFileSync(new URL('../public/data/matches.json', import.meta.url), 'utf8'));
const teams = JSON.parse(readFileSync(new URL('../public/data/teams.json', import.meta.url), 'utf8'));
const [a, b] = [...matches].sort((x, y) => x.id - y.id);
const root = page => page.locator('.match-detail-page');
const isAI = url => /\/chat\/completions(?:\?|$)|\/\.netlify\/functions\/chat(?:\?|$)/.test(url);
const copyLabels = {
  zh: { info: '复制对阵信息', link: '复制比赛链接', success: '已复制比赛链接', fallback: '未能复制比赛链接，请手动复制下方网址' },
  en: { info: 'Copy match info', link: 'Copy match link', success: 'Match link copied', fallback: 'Could not copy the match link. Please copy the URL below.' },
};
test.use({ locale: 'zh-CN' });

async function monitor(context) {
  const requests = [];
  context.on('request', request => {
    if (isAI(request.url())) requests.push(request.method());
  });
  await context.route(url => isAI(url.href), route => route.fulfill({
    status: 503, json: { error: 'Synthetic service unavailable' },
  }));
  return requests;
}

async function detail(page, match) {
  await expect(page).toHaveURL(new RegExp('#/match/' + match.id + '$'));
  await expect(root(page)).toHaveAttribute('data-copy-match-route', '#/match/' + match.id);
  const names = [match.home, match.away].map(side => teams[side.code].name.zh);
  await expect(root(page).locator('[data-copy-match-field="home"], [data-copy-match-field="away"]')).toHaveText(names);
  const snapshot = root(page).locator('[data-match-snapshot]');
  await expect(snapshot).toBeVisible();
  await expect(snapshot).toHaveText('演示赛程快照，时间可能调整。');
  return { id: match.id, names, snapshot: await snapshot.innerText() };
}

async function copy(page, match) {
  await page.bringToFront();
  await detail(page, match);
  await root(page).getByRole('button', { name: '复制比赛链接' }).click();
  await expect(root(page).locator('[data-copy-match-link-status]')).toHaveText('已复制比赛链接');
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toBe(new URL('/#/match/' + match.id, page.url()).href);
  return url;
}

async function enter(page) {
  await allowClipboard(page.context());
  await page.goto('/?mock#/schedule');
  await page.locator(`.match-card[data-route="/match/${a.id}"]`).click();
  await detail(page, a);
}

async function openIndependent(browser, url, match, info) {
  const receiver = await browser.newContext({ locale: 'zh-CN' });
  try {
    expect(await receiver.storageState()).toEqual({ cookies: [], origins: [] });
    const requests = await monitor(receiver);
    const page = await receiver.newPage();
    await page.goto(url);
    const observed = await detail(page, match);
    expect(requests).toEqual([]);
    await info.attach('独立接收方', { body: JSON.stringify({ url, ...observed, aiRequests: requests }), contentType: 'application/json' });
  } finally { await receiver.close(); }
}

async function allowClipboard(context) {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
}

test('[V002] A 实际剪贴板网址在新标签页直达', async ({ page, context }, info) => {
  await enter(page);
  const url = await copy(page, a);
  const tab = await context.newPage();
  await tab.goto(url);
  await info.attach('接收方 A', { body: JSON.stringify({ url, ...await detail(tab, a) }), contentType: 'application/json' });
});

test('[V003] 下一场 B 实际复制并在新标签页直达', async ({ page, context }, info) => {
  await enter(page);
  const first = await copy(page, a);
  await root(page).locator('.match-detail-navigation').getByRole('link', { name: /^下一场/ }).click();
  const second = await copy(page, b);
  expect(second).not.toBe(first);
  const tab = await context.newPage();
  await tab.goto(second);
  await info.attach('接收方 B', { body: JSON.stringify({ first, second, ...await detail(tab, b) }), contentType: 'application/json' });
});

test('[V004] 无发送方存储和历史的独立会话直达', async ({ page, browser }, info) => {
  await enter(page);
  const first = await copy(page, a);
  await root(page).locator('.match-detail-navigation').getByRole('link', { name: /^下一场/ }).click();
  const second = await copy(page, b);
  await openIndependent(browser, first, a, info);
  await openIndependent(browser, second, b, info);
});

for (const fault of [false, true]) {
  test(fault ? '[V031] AI 本地 503 故障后复制和独立直达' : '[V030] AI 未配置时复制和独立直达', async ({ page, context, browser }, info) => {
    await allowClipboard(context);
    const requests = await monitor(context);
    if (fault) await page.addInitScript(() => localStorage.setItem('wc2026-chat-config', JSON.stringify({ provider: 'deepseek', apiKey: 'synthetic-test-only', model: 'deepseek-v4-flash' })));
    await page.goto('/#/schedule');
    if (fault) {
      await page.locator('#chatToggle').click();
      await page.locator('#chatInput').fill('Synthetic test question');
      const response = page.waitForResponse(r => isAI(r.url()) && r.request().method() === 'POST');
      await page.locator('#chatSend').click();
      expect((await response).status()).toBe(503);
      await expect(page.locator('#chatMessages .is-error')).toBeVisible();
      await page.locator('#chatClose').click();
      expect(requests).toEqual(['POST']);
    } else {
      expect(await page.evaluate(() => localStorage.getItem('wc2026-chat-config'))).toBeNull();
      expect(requests).toEqual([]);
    }
    const before = requests.length;
    await page.locator(`.match-card[data-route="/match/${a.id}"]`).click();
    const url = await copy(page, a);
    await openIndependent(browser, url, a, info);
    expect(requests.slice(before)).toEqual([]);
    await info.attach('发送方请求观察', { body: JSON.stringify({ faultStatus: fault ? 503 : null, preparationRequests: before, sharingRequests: requests.slice(before), url, ...await detail(page, a) }), contentType: 'application/json' });
  });
}

for (const [id, lang, mode] of [['V019', 'zh', 'denied'], ['V020', 'zh', 'missing'], ['V021', 'en', 'denied'], ['V022', 'en', 'missing']]) {
  test(`[${id}] fallback ${lang} ${mode} without permission grant`, async ({ browser, baseURL }, info) => {
    const context = await browser.newContext({ baseURL, locale: lang === 'zh' ? 'zh-CN' : 'en-US', permissions: [] });
    try {
      const page = await context.newPage();
      const dialogs = [];
      page.on('dialog', async dialog => {
        dialogs.push(dialog.type());
        await dialog.dismiss();
      });
      await page.addInitScript(mode => {
        const observations = { permissionCalls: [], writes: 0, legacyCopies: 0, stateChanges: [], states: [] };
        window.permissionObservations = observations;
        const query = navigator.permissions.query.bind(navigator.permissions);
        for (const method of ['query', 'request', 'requestAll']) {
          const original = navigator.permissions[method];
          if (typeof original !== 'function') continue;
          navigator.permissions[method] = (...args) => {
            observations.permissionCalls.push(method);
            return original.apply(navigator.permissions, args);
          };
        }
        window.observeClipboardPermissions = async () => {
          for (const name of ['clipboard-read', 'clipboard-write']) {
            const status = await query({ name });
            observations.states.push({ name, before: status.state });
            status.addEventListener('change', () => observations.stateChanges.push({ name, state: status.state }));
          }
        };
        const execCommand = document.execCommand.bind(document);
        document.execCommand = (command, ...args) => {
          if (command.toLowerCase() === 'copy') observations.legacyCopies++;
          return execCommand(command, ...args);
        };
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'missing' ? undefined : {
          writeText: async () => {
            observations.writes++;
            throw new DOMException('Denied', 'NotAllowedError');
          }
        }});
      }, mode);
      await page.goto(`/#/match/${a.id}`);
      await page.evaluate(() => window.observeClipboardPermissions());
      const labels = copyLabels[lang];
      await expect(root(page).getByRole('button', { name: labels.info, exact: true })).toBeVisible();
      await root(page).getByRole('button', { name: labels.link, exact: true }).click();
      await expect(root(page).locator('[data-copy-match-link-status]')).toHaveText(labels.fallback);
      await expect(root(page).getByText(labels.success, { exact: true })).toHaveCount(0);
      const field = root(page).getByRole('textbox', { name: labels.link, exact: true });
      await expect(field).toBeVisible();
      await expect(field).toHaveAttribute('readonly', '');
      await field.focus();
      await expect(field).toBeFocused();
      await field.press('ControlOrMeta+a');
      const selected = await field.evaluate(input => input.value.slice(input.selectionStart, input.selectionEnd));
      const expected = new URL(`/#/match/${a.id}`, baseURL).href;
      const observations = await page.evaluate(() => window.permissionObservations);
      const evidence = { selected, expected, matched: selected === expected, ...observations, dialogs };
      await info.attach('fallback evidence', { body: JSON.stringify(evidence), contentType: 'application/json' });
      expect(selected).toBe(expected);
      expect(observations.permissionCalls).toEqual([]);
      expect(observations.stateChanges).toEqual([]);
      expect(observations.legacyCopies).toBe(0);
      expect(dialogs).toEqual([]);
      expect(observations.writes).toBe(mode === 'missing' ? 0 : 1);
      console.log(`[${id}] ${JSON.stringify({ ...evidence, permissionRequests: observations.permissionCalls.length, pagePrompts: dialogs.length })}`);
    } finally { await context.close(); }
  });
}

test('[V023] real next-match clears both statuses and previous fallback', async ({ page }) => {
  await enter(page);
  await root(page).locator('[data-copy-match]').click();
  await expect(root(page).locator('[data-copy-match-status]')).toHaveText('已复制对阵信息');
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: async () => { throw new DOMException('Denied', 'NotAllowedError'); } });
  });
  await root(page).locator('[data-copy-match-link]').click();
  await expect(root(page).locator('[data-copy-match-link-fallback]')).toBeVisible();
  await root(page).locator('.match-detail-navigation').getByRole('link', { name: /^下一场/ }).click();
  await detail(page, b);
  for (const prefix of ['data-copy-match', 'data-copy-match-link']) {
    await expect(root(page).locator(`[${prefix}-status]`)).toHaveText('');
    await expect(root(page).locator(`[${prefix}-fallback]`)).toBeHidden();
    await expect(root(page).locator(`[${prefix}-fallback]`)).toHaveValue('');
  }
  await root(page).locator('[data-copy-match-link]').click();
  await expect(root(page).locator('[data-copy-match-link-fallback]')).toHaveValue(new URL(`/#/match/${b.id}`, page.url()).href);
});

test('[V028] actual language buttons preserve target and localized feedback', async ({ page }) => {
  await enter(page);
  const expected = new URL(`/#/match/${a.id}`, page.url()).href;
  const status = root(page).locator('[data-copy-match-link-status]');
  const fallback = root(page).locator('[data-copy-match-link-fallback]');
  for (const lang of ['zh', 'en', 'zh']) {
    if (await root(page).getAttribute('data-copy-match-lang') !== lang) await page.locator('#langToggle').click();
    await expect(root(page)).toHaveAttribute('data-copy-match-lang', lang);
    await expect(status).toHaveText('');
    await expect(fallback).toBeHidden();
    await expect(fallback).toHaveValue('');
    const labels = copyLabels[lang];
    await expect(root(page).getByRole('button', { name: labels.info, exact: true })).toBeVisible();
    const button = root(page).getByRole('button', { name: labels.link, exact: true });
    await button.click();
    await expect(status).toHaveText(labels.success);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
      });
    });
    try {
      await button.click();
      await expect(status).toHaveText(labels.fallback);
      await expect(root(page).getByRole('textbox', { name: labels.link, exact: true })).toHaveValue(expected);
    } finally {
      await page.evaluate(() => Reflect.deleteProperty(navigator.clipboard, 'writeText'));
    }
  }
});

for (const [id, first, second] of [['V005', 'info', 'link'], ['V006', 'link', 'info']]) {
  test(`[${id}] actual clipboard sequential ${first} then ${second}`, async ({ page }) => {
    await enter(page);
    const url = new URL(`/#/match/${a.id}`, page.url()).href;
    const summary = await root(page).evaluate(el => {
      const read = name => el.querySelector(`[data-copy-match-field="${name}"]`)?.innerText.trim() ?? '';
      return [`${read('home')} vs ${read('away')}`, [read('date'), read('time')].filter(Boolean).join(' '), read('stadium')].filter(Boolean).join('｜');
    });
    for (const kind of [first, second]) {
      const prefix = kind === 'info' ? 'data-copy-match' : 'data-copy-match-link';
      await root(page).locator(`button[${prefix}]`).click();
      await expect(root(page).locator(`[${prefix}-status]`)).toHaveText(kind === 'info' ? '已复制对阵信息' : '已复制比赛链接');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(kind === 'info' ? summary : url);
    }
  });
}
