import { test, expect } from '@playwright/test';
import { installDateData, dateTeams } from './fixtures/schedule-date.js';

// Synthetic schedule: unsorted IDs, reversed dates, and two stages.
const matches = [
  { id: 11, date: '2026-06-11', stage: 'group', group: 'A', home: { code: 'BRA' }, away: { code: 'ARG' }, homeScore: 3, awayScore: 0 },
  { id: 2, date: '2026-06-13', stage: 'knockout', round: 'final', home: { code: 'ESP' }, away: { code: 'FRA' }, homeScore: 2, awayScore: 1 },
  { id: 7, date: '2026-06-12', stage: 'group', group: 'A', home: { code: 'ARG' }, away: { code: 'ESP' }, homeScore: 1, awayScore: 0 },
].map(m => ({ ...m, home: { ...m.home, name: m.home.code }, away: { ...m.away, name: m.away.code } }));

const expected = {
  2: { teams: ['ESP', 'FRA'], scores: ['2','1'], links: [7] },
  7: { teams: ['ARG', 'ESP'], scores: ['1','0'], links: [2,11] },
  11: { teams: ['BRA', 'ARG'], scores: ['3','0'], links: [7] },
};
const href = id => '#/match/' + id;
const nav = page => page.locator('.match-detail-navigation');
const link = (page, id) => nav(page).locator('a[href="' + href(id) + '"]');

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await page.route(url => url.origin !== origin, route => route.abort());
});

for (const [lang, width] of [['zh', 1280], ['en', 390]]) {
  test(`相邻场次同排且留有间距 ${lang} ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(lang => localStorage.setItem('wc2026-lang', lang), lang);
    await page.goto('/#/schedule');
    await page.locator('.match-card[data-route="/match/2"]').click();
    await expect(page).toHaveURL(/#\/match\/2$/);
    await expect(link(page, 1)).toBeVisible();
    await expect(link(page, 3)).toBeVisible();
    const [previous, next] = await Promise.all([link(page, 1).boundingBox(), link(page, 3).boundingBox()]);
    expect(Math.abs(previous.y - next.y)).toBeLessThan(1);
    expect(next.x - (previous.x + previous.width)).toBeGreaterThanOrEqual(16);
    expect(next.x + next.width).toBeLessThanOrEqual(width);
    await link(page, 3).click();
    await expect(page).toHaveURL(/#\/match\/3$/);
  });
}

async function setup(page, route = '/schedule') {
  await page.addInitScript(() => localStorage.setItem('wc2026-lang', 'zh'));
  await installDateData(page, matches);
  await page.goto('/#' + route);
}

async function detail(page, id, names = codes => codes) {
  await test.step('详情及相邻入口 #' + id, async () => {
    const want = expected[id];
    await expect(page).toHaveURL(new RegExp('#/match/' + id + '$'));
    const root = page.locator('.match-detail-page');
    await expect(root).toHaveAttribute('data-copy-match-route', href(id));
    await expect(root.locator('[data-copy-match-field="home"], [data-copy-match-field="away"]')).toHaveText(names(want.teams));
    await expect(root.locator('.match-detail-score .score-num')).toHaveText(want.scores);
    await expect(nav(page).locator('a')).toHaveCount(want.links.length);
    await expect(nav(page).locator('a')).toHaveText(want.links.map(target => new RegExp(names(expected[target].teams).join(' vs '))));
    expect(await nav(page).locator('a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')))).toEqual(want.links.map(href));
    await expect(nav(page).locator('button, [disabled], [aria-disabled="true"]')).toHaveCount(0);
    for (const target of want.links) await expect(link(page, target)).toBeVisible();
  });
}
async function activate(page, id) {
  await link(page, id).click();
  await detail(page, id);
}

test('[V003] 筛选阶段不限制相邻场次', async ({ page }) => {
  await setup(page);
  await page.locator('[data-filter="group"]').click();
  await expect(page.locator('[data-filter="group"]')).toHaveAttribute('aria-pressed', 'true');
  const cards = page.locator('.match-card');
  await expect(cards).toHaveCount(2);
  expect((await cards.evaluateAll(nodes => nodes.map(n => n.dataset.route))).sort()).toEqual(['/match/11','/match/7']);
  await page.locator('.match-card[data-route="/match/7"]').click();
  await detail(page, 7);
  await activate(page, 2);
});

test('[V004] 全局搜索结果不限制相邻场次', async ({ page }) => {
  await setup(page);
  await expect(page.locator('.match-card')).toHaveCount(3);
  const search = page.locator('#searchInput');
  const results = page.locator('#searchResults .search-item[href^="#/match/"]');
  await expect(async () => {
    await search.fill('');
    await search.fill('ARG');
    await expect(results).toHaveCount(2, { timeout: 1000 });
  }).toPass({ timeout: 10000 });
  expect((await results.evaluateAll(nodes => nodes.map(n => n.getAttribute('href')))).sort()).toEqual([href(11),href(7)]);
  await page.locator('#searchResults .search-item[href="#/match/7"]').click();
  await detail(page, 7);
  await activate(page, 2);
});

test('连续三次单次激活及首末场返回', async ({ page }) => {
  await setup(page, '/match/7');
  await detail(page, 7);
  await activate(page, 2);
  await activate(page, 7);
  await activate(page, 11);
  await activate(page, 7);
});


const directions = { zh: ['\u4e0a\u4e00\u573a', '\u4e0b\u4e00\u573a'], en: ['Previous match', 'Next match'] };
const translatedNames = {
  ARG: { zh: '\u963f\u6839\u5ef7', en: 'Argentina' },
  BRA: { zh: '\u5df4\u897f', en: 'Brazil' },
  ESP: { zh: '\u897f\u73ed\u7259', en: 'Spain' },
  FRA: { zh: '\u6cd5\u56fd', en: 'France' },
};
async function localizedSetup(page, lang = 'zh', route = '/match/7') {
  await page.addInitScript(lang => localStorage.setItem('wc2026-lang', lang), lang);
  await installDateData(page, matches);
  await page.route('**/data/teams.json', route => route.fulfill({ json: Object.fromEntries(Object.entries(dateTeams).map(([code, team]) => [code, { ...team, name: translatedNames[code] }])) }));
  await page.goto('/#' + route);
}

for (const [marker, lang, unavailable] of [
  ['[V020]', 'zh', false],
  ['[V021]', 'en', false],
  ['[V022]', 'zh', true],
  ['[V023]', 'en', true],
]) {
  test(marker + ' AI ' + (unavailable ? '503' : 'unconfigured') + ' navigation ' + lang, async ({ page }) => {
    const aiRequests = [];
    const isAI = url => /\/chat\/completions(?:\?|$)|\/\.netlify\/functions\/chat(?:\?|$)/.test(url);
    page.on('request', request => {
      if (isAI(request.url())) aiRequests.push(request.method());
    });
    // All model traffic stays inside the test; no real credentials or external calls.
    await page.route(url => isAI(url.href), route => route.fulfill({
      status: 503, json: { error: 'Synthetic service unavailable' },
    }));
    if (unavailable) {
      await page.addInitScript(() => localStorage.setItem('wc2026-chat-config', JSON.stringify({
        provider: 'deepseek', model: 'deepseek-v4-flash', apiKey: 'synthetic-test-only',
      })));
    }
    await localizedSetup(page, lang, '/schedule');
    await expect(page.locator('.match-card')).toHaveCount(3);
    if (unavailable) {
      await page.locator('#chatToggle').click();
      const input = 'Synthetic match question';
      await page.locator('#chatInput').fill(input);
      const responsePromise = page.waitForResponse(response => isAI(response.url()) && response.request().method() === 'POST');
      await page.locator('#chatSend').click();
      const response = await responsePromise;
      expect(response.status()).toBe(503);
      expect(response.request().postData()).toContain(input);
      await expect(page.locator('.chat-bubble.ai.is-error')).toBeVisible();
      await page.locator('#chatClose').click();
      expect(aiRequests).toEqual(['POST']);
    } else {
      expect(await page.evaluate(() => localStorage.getItem('wc2026-chat-config'))).toBeNull();
      expect(aiRequests).toEqual([]);
    }
    const beforeNavigation = aiRequests.length;
    await page.locator('.match-card[data-route="/match/7"]').click();
    await localizedDetail(page, 7, lang);
    await link(page, 2).click();
    await localizedDetail(page, 2, lang);
    await link(page, 7).click();
    await localizedDetail(page, 7, lang);
    expect(aiRequests.slice(beforeNavigation)).toEqual([]);
  });
}
async function localizedDetail(page, id, lang) {
  const names = codes => codes.map(code => translatedNames[code][lang]);
  await detail(page, id, names);
  await expect(page.locator('.match-detail-page')).toHaveAttribute('data-copy-match-lang', lang);
  for (const target of expected[id].links) {
    const label = directions[lang][target < id ? 0 : 1] + ' \u00b7 ' + names(expected[target].teams).join(' vs ');
    await expect(link(page, target)).toHaveText(label);
    await expect(link(page, target)).toHaveAccessibleName(label);
  }
}
for (const [marker, lang, path] of [
  ['[V007]', 'zh', [7, 2, 7, 11]],
  ['[V008]', 'en', [7, 11, 7, 2]],
]) {
  test(marker + ' three consecutive localized activations', async ({ page }) => {
    await localizedSetup(page);
    if (lang === 'en') {
      await localizedDetail(page, 7, 'zh');
      await page.locator('#langToggle').click();
    }
    await localizedDetail(page, path[0], lang);
    for (const id of path.slice(1)) {
      await link(page, id).click();
      await localizedDetail(page, id, lang);
    }
  });
}
for (const [marker, from, to] of [
  ['[V016]', 'zh', 'en'], ['[V017]', 'en', 'zh'],
]) {
  test(marker + ' switch language without changing targets', async ({ page }) => {
    await localizedSetup(page);
    await localizedDetail(page, 7, 'zh');
    if (from === 'en') await page.locator('#langToggle').click();
    await localizedDetail(page, 7, from);
    await page.locator('#langToggle').click();
    await localizedDetail(page, 7, to);
  });
}
