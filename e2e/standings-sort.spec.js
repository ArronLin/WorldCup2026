import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.use({ locale: 'zh-CN' });

const data = JSON.parse(readFileSync(new URL('../public/data/standings.json', import.meta.url), 'utf8'));
const dictionaries = Object.fromEntries(['zh', 'en'].map(lang => [lang, JSON.parse(readFileSync(new URL(`../public/i18n/${lang}.json`, import.meta.url), 'utf8'))]));
const metrics = { points: 'pts', goalsFor: 'gf', goalsAgainst: 'ga', goalDifference: 'gd' };
const rankStatuses = ['first', 'second', 'third', 'fourth'];
const bestThirdCodes = ['ALG', 'BIH', 'COD', 'ECU', 'GHA', 'PAR', 'SEN', 'SWE'];
const lightColors = [
  { status: 'first', fill: 'rgb(217, 242, 229)', mark: 'rgb(40, 119, 85)' },
  { status: 'second', fill: 'rgb(222, 235, 255)', mark: 'rgb(36, 93, 176)' },
  { status: 'third', fill: 'rgb(252, 232, 214)', mark: 'rgb(164, 90, 30)' },
  { status: 'fourth', fill: 'rgb(237, 240, 243)', mark: 'rgb(98, 108, 121)' },
];
const legendLabels = ['当前小组第一', '当前小组第二', '当前小组第三（需比较各组第三名）', '当前小组第四'];
const legendNote = '仅表示当前排名对应的出线形势，不代表已确定晋级或淘汰。';
const englishLegendLabels = ['Current group first place', 'Current group second place', 'Current group third place (comparison across groups required)', 'Current group fourth place'];
const englishLegendNote = 'Based on current standings only; does not confirm qualification or elimination.';
const chineseHeaders = ['#', '球队', '场次', '胜场', '平场', '负场', '进球', '失球', '净胜球', '积分'];

for (const theme of ['light', 'dark']) {
  test(`积分榜四个名次各有独立配色（${theme}）`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 760, height: 900 });
    await openLight(page, 'light', { direct: true });
    if (theme === 'dark') await page.locator('#themeToggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const card = group(page, 'A');
    await page.mouse.move(0, 0);
    const ranks = card.locator('tbody tr > td:first-child');
    await expect(ranks).toHaveText(['1', '2', '3', '4']);
    const appearance = [];
    for (const row of await card.locator('tbody tr').all()) {
      appearance.push(await sampleContrast(row));
    }
    expect(new Set(appearance.map(row => row.stripe)).size).toBe(4);
    expect(new Set(appearance.map(row => row.fill.join(','))).size).toBe(4);
    const swatches = await card.locator('.standings-swatch').evaluateAll(items =>
      items.map(item => getComputedStyle(item).backgroundColor));
    expect(appearance.map(row => row.stripe)).toEqual(swatches.map(color => `${color} 3px 0px 0px 0px inset`));
    if (theme === 'dark') {
      // Guard against near-identical row fills in sRGB alongside the text and marker checks.
      for (const [index, row] of appearance.entries()) {
        for (const other of appearance.slice(index + 1)) {
          const distance = Math.hypot(...row.fill.slice(0, 3).map((value, channel) => value - other.fill[channel]));
          expect.soft(distance, `${row.status} / ${other.status}`).toBeGreaterThanOrEqual(45);
        }
      }
    }
    for (const row of appearance) {
      for (const sample of row.text) expect.soft(sample.ratio, sample.label).toBeGreaterThanOrEqual(4.5);
      for (const sample of row.marks) expect.soft(sample.ratio, sample.label).toBeGreaterThanOrEqual(3);
    }
    await attachGroup(card, testInfo, `rank-colors-${theme}`, appearance);
  });
}
// Fixed input snapshot, with deliberately non-ranked initial sequence.
const fixture = Object.fromEntries(Object.entries(data).map(([g, rows]) => [g, [...rows].reverse()]));
const group = (page, g) => page.locator('standings-group').filter({ has: page.locator('h3').filter({ hasText: new RegExp(` ${g}$`) }) });
const button = (card, metric) => card.locator(`button[data-sort-metric="${metric}"]`);
async function open(page) {
  await page.route('**/data/standings.json', route => route.fulfill({ json: fixture }));
  await page.goto('/#/');
  await expect(page.locator('#navLinks a[href="#/groups"]')).toBeVisible();
}
async function enter(page) {
  await page.locator('#navLinks a[href="#/groups"]').click();
  await expect(page.locator('.standings-page')).toBeVisible();
  await expect(page.locator('standings-group')).toHaveCount(Object.values(fixture).filter(rows => rows.length).length);
}
function order(g, metric, direction) {
  return [...fixture[g]].sort((a, b) => (a[metric] - b[metric]) * (direction === 'ascending' ? 1 : -1));
}
async function rows(card, expected, lang) {
  const actual = await card.locator('tbody tr').evaluateAll(es => es.map(e => ({
    route: e.dataset.route,
    qualification: e.dataset.standingStatus,
    cells: [...e.cells].map(c => (c.querySelector('.team-cell') ?? c).textContent.trim()),
  })));
  expect(actual).toEqual(expected.map(r => ({ route: `/team/${r.code}`, qualification: rankStatuses[r.position - 1], cells: [r.position, `${r.code} ${r.name[lang]}`, r.played, r.won, r.drawn, r.lost, r.goalsFor, r.goalsAgainst, r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference, r.points].map(String) })));
}

function rowAppearance(card) {
  return card.locator('tbody tr').evaluateAll(elements => elements.map(row => {
    const rank = getComputedStyle(row.cells[0]);
    return {
      route: row.dataset.route,
      rank: row.cells[0].textContent.trim(),
      status: row.getAttribute('data-standing-status'),
      fill: getComputedStyle(row).backgroundColor,
      stripe: rank.boxShadow,
      divider: rank.borderBottomStyle,
      dividerWidth: rank.borderBottomWidth,
    };
  }));
}

async function attachGroup(card, testInfo, name, appearance = null) {
  await testInfo.attach(`${name}-排名与样式`, {
    body: JSON.stringify(appearance ?? await rowAppearance(card), null, 2),
    contentType: 'application/json',
  });
  const path = testInfo.outputPath(`${name}.png`);
  await card.screenshot({ path, animations: 'disabled' });
  await testInfo.attach(`${name}-截图`, { path, contentType: 'image/png' });
}

async function expectLegend(card, theme = 'light', lang = 'zh', labels = lang === 'zh' ? legendLabels : englishLegendLabels) {
  const legend = card.locator('.standings-legend');
  await expect(legend).toHaveCount(1);
  await expect(card.locator(':scope > .table-wrap + .standings-legend')).toBeVisible();
  const items = legend.getByRole('listitem');
  await expect(items).toHaveText(labels);
  await expect(legend.locator('p')).toHaveText(lang === 'zh' ? legendNote : englishLegendNote);
  for (const [index, { status, mark }] of lightColors.entries()) {
    const swatch = items.nth(index).locator('.standings-swatch');
    await expect(swatch).toBeVisible();
    await expect(swatch).toHaveAttribute('aria-hidden', 'true');
    await expect(swatch).toHaveAttribute('data-standing-status', status);
    if (theme === 'light') await expect(swatch).toHaveCSS('background-color', mark);
  }
}

async function openLight(page, theme = 'light', { direct = false, lang = 'zh' } = {}) {
  await page.addInitScript(({ initialTheme, initialLang }) => {
    localStorage.setItem('wc2026-lang', initialLang);
    localStorage.setItem('wc2026-theme', initialTheme);
  }, { initialTheme: theme, initialLang: lang });
  await page.goto(direct ? '/#/groups' : '/#/');
  if (direct) await expect(page.locator('.standings-page')).toBeVisible();
  else await enter(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}
async function check(card, g, metric, direction, lang = 'zh') {
  await expect(card.locator('th[aria-sort]')).toHaveCount(1);
  await expect(button(card, metric).locator('..')).toHaveAttribute('aria-sort', direction);
  await expect(button(card, metric).locator('.standings-sort-arrow')).toHaveText(direction === 'ascending' ? '↑' : '↓');
  await expect(card.locator('.standings-sort-arrow').filter({ hasText: /[↑↓]/ })).toHaveCount(1);
  await rows(card, order(g, metric, direction), lang);
}
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => {
    return new URL(route.request().url()).origin === new URL(baseURL).origin
      ? route.continue()
      : route.abort();
  });
});

test('中文积分榜完整表头在桌面和窄屏均可阅读', async ({ page }, testInfo) => {
  await page.goto('/#/');
  await enter(page);
  const headers = group(page, 'A').getByRole('columnheader');
  await expect(headers).toHaveText(['#', '球队', '场次', '胜场', '平场', '负场', '进球', '失球', '净胜球', '积分']);

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const header of await headers.all()) {
      await header.scrollIntoViewIfNeeded();
      const label = await header.textContent();
      expect(await header.evaluate(cell => {
        const range = document.createRange();
        range.selectNodeContents(cell.querySelector('button') ?? cell);
        const bounds = cell.getBoundingClientRect();
        const wrap = cell.closest('.table-wrap');
        const visibleLeft = Math.max(0, bounds.left, wrap.getBoundingClientRect().left + wrap.clientLeft);
        const visibleRight = Math.min(innerWidth, bounds.right, wrap.getBoundingClientRect().left + wrap.clientLeft + wrap.clientWidth);
        const text = range.getBoundingClientRect();
        return text.width > 0 && text.left >= visibleLeft && text.right <= visibleRight &&
          text.top >= Math.max(0, bounds.top) && text.bottom <= Math.min(innerHeight, bounds.bottom);
      }), `${width}px 下应能完整读到「${label}」`).toBe(true);
    }
    await attachGroup(group(page, 'A'), testInfo, `headers-${width}`);
  }
});

for (const key of ['Enter', 'Space']) {
  test(`keyboard ${key}: two independent activations`, async ({ page }, testInfo) => {
    await open(page); await enter(page);
    const card = group(page, 'A'), points = button(card, 'points');
    await expect(card.locator('th[aria-sort]')).toHaveCount(0);
    await rows(card, fixture.A, 'zh');
    for (let i = 0; i < 100 && !(await points.evaluate(el => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(points).toBeFocused();
    await points.evaluate(el => {
      window.sortWrites = [];
      new MutationObserver(records => window.sortWrites.push(...records.map(r => r.target.getAttribute('aria-sort')))).observe(el.closest('th'), { attributes: true, attributeFilter: ['aria-sort'] });
    });
    for (const [i, direction] of ['descending', 'ascending'].entries()) {
      await test.step(`${key} ${i + 1}: ${direction}`, async () => {
        await page.keyboard.press(key);
        await check(card, 'A', 'points', direction);
        await expect(points).toBeFocused();
        expect(await page.evaluate(() => window.sortWrites)).toEqual(['descending', 'ascending'].slice(0, i + 1));
      });
    }
    await attachGroup(card, testInfo, 'sorted');
  });
}
async function allMetrics(page, lang) {
  for (const g of Object.keys(fixture).filter(g => fixture[g].length)) await rows(group(page, g), fixture[g], lang);
  const card = group(page, 'A');
  for (const [metric, label] of Object.entries(metrics)) {
    const control = button(card, metric);
    await expect(control).toHaveAccessibleName(dictionaries[lang][`standings.${label}`]);
    const first = metric === 'goalsAgainst' ? 'ascending' : 'descending';
    await control.click(); await check(card, 'A', metric, first, lang);
    await control.click(); await check(card, 'A', metric, first === 'ascending' ? 'descending' : 'ascending', lang);
  }
  await expect(page.locator('#footerText')).toHaveText(dictionaries[lang]['footer.text']);
  await expect(page.locator('.standings-page .page-subtitle')).toHaveText(dictionaries[lang]['groups.subtitle']);
}
test('AC9: independent groups, bilingual pointer controls, source and team detail', async ({ page }, testInfo) => {
  await open(page); await enter(page);
  const a = group(page, 'A'), b = group(page, 'B');
  await button(a, 'points').click(); await check(a, 'A', 'points', 'descending');
  await button(b, 'goalsAgainst').click(); await check(b, 'B', 'goalsAgainst', 'ascending');
  const unchanged = await b.innerHTML();
  for (const direction of ['descending', 'ascending']) {
    await button(a, 'goalDifference').click(); await check(a, 'A', 'goalDifference', direction);
    await check(b, 'B', 'goalsAgainst', 'ascending'); expect(await b.innerHTML()).toBe(unchanged);
  }
  await page.locator('#navLinks a[href="#/"]').click(); await enter(page);
  await allMetrics(page, 'zh');
  await page.locator('#langToggle').click(); await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(button(a, 'points')).toHaveAccessibleName('Pts');
  await allMetrics(page, 'en');
  await attachGroup(a, testInfo, 'sorted-english');
  const target = order('A', 'goalDifference', 'ascending')[0];
  await a.locator('tbody tr').first().click();
  await expect(page).toHaveURL(new RegExp(`#/team/${target.code}$`));
  await expect(page.locator('.team-header-info h2')).toHaveText(target.name.en);
  await expect(page.locator('.follow-demo')).toHaveText(dictionaries.en['follow.demo']);
});
for (const { unavailable, acceptance } of [
  { unavailable: 'unconfigured', acceptance: '[V028] AI 未配置时浏览各组并排序，积分榜零 AI 请求' },
  { unavailable: 'service error', acceptance: '[V029] 主动聊天收到服务错误后浏览各组并排序，积分榜零 AI 请求' },
]) {
  const verifyAIIsolation = async ({ page }, testInfo) => {
    let calls = 0;
    let chatStatus = null;
    await page.route(/\/chat\/completions$|\/\.netlify\/functions\/chat$/, route => {
      calls++;
      return route.fulfill({ status: 503, json: { error: 'controlled service unavailable' } });
    });
    if (unavailable === 'service error') await page.addInitScript(() => localStorage.setItem('wc2026-chat-config', JSON.stringify({ provider: 'deepseek', apiKey: 'synthetic-test-only', model: 'deepseek-v4-flash' })));
    await open(page);
    if (unavailable === 'service error') {
      await page.locator('#chatToggle').click();
      await page.locator('#chatInput').fill('Test question about standings');
      const response = page.waitForResponse(r => r.url().endsWith('/chat/completions') && r.status() === 503);
      await page.locator('#chatSend').click();
      chatStatus = (await response).status();
      await expect(page.locator('.chat-bubble.is-error')).toBeVisible();
      expect(calls).toBeGreaterThan(0);
      await page.locator('#chatClose').click();
    } else {
      expect(await page.evaluate(() => localStorage.getItem('wc2026-chat-config'))).toBeNull();
    }
    const before = calls;
    await enter(page); await allMetrics(page, 'zh');
    await expectQualification(page, 'zh');
    const groups = Object.keys(fixture).filter(letter => fixture[letter].length);
    const theme = await page.locator('html').getAttribute('data-theme');
    for (const letter of groups) {
      const card = group(page, letter);
      await expectLegend(card, theme);
      if (letter !== 'A') {
        await button(card, 'points').click();
        await check(card, letter, 'points', 'descending');
      }
      const appearance = await rowAppearance(card);
      expect(appearance.every(row => row.stripe.endsWith(' 3px 0px 0px 0px inset'))).toBe(true);
    }
    const requestCounts = { chatStatus, beforeStandings: before, duringStandings: calls - before, groups };
    await testInfo.attach('AI 请求计数', { body: JSON.stringify(requestCounts), contentType: 'application/json' });
    expect(requestCounts.duringStandings).toBe(0);
    await attachGroup(group(page, 'A'), testInfo, 'sorted-without-ai');
  };
  test(`AI ${unavailable}: four sorting metrics remain independent`, verifyAIIsolation);
  test(acceptance, verifyAIIsolation);
}

test('[V001] A 至 L 逐队按快照名次显示四类背景和左侧色条，保留十列', async ({ page }, testInfo) => {
  await openLight(page);
  const appearance = {};
  for (const letter of 'ABCDEFGHIJKL') {
    const card = group(page, letter);
    const expected = data[letter];
    await expect(card.getByRole('columnheader')).toHaveCount(10);
    await rows(card, expected, 'zh');
    appearance[letter] = await rowAppearance(card);
    for (const [index, { code, position }] of expected.entries()) {
      const color = lightColors[position - 1];
      expect(appearance[letter][index], `${letter} 组 ${code}`).toMatchObject({
        route: `/team/${code}`, rank: String(position), status: color.status, fill: color.fill,
        stripe: `${color.mark} 3px 0px 0px 0px inset`,
      });
    }
  }
  await attachGroup(group(page, 'A'), testInfo, 'all-groups', appearance);
});

test('[V014] 浅色中文每组的表格滚动区外常显完整四类图例和说明', async ({ page }, testInfo) => {
  await openLight(page);
  for (const letter of 'ABCDEFGHIJKL') await expectLegend(group(page, letter));
  await attachGroup(group(page, 'A'), testInfo, 'chinese-legend');
});

async function sampleContrast(target) {
  await target.evaluate(async element => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const card = element.closest('standings-group');
    await Promise.allSettled((card ?? element).getAnimations({ subtree: true }).map(animation => animation.finished));
  });

  return target.evaluate(element => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    function rgba(color) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    }
    function over(foreground, background) {
      const alpha = foreground[3] / 255;
      return [...background.slice(0, 3).map((value, i) => foreground[i] * alpha + value * (1 - alpha)), 255];
    }
    function backgroundOf(node) {
      const color = rgba(getComputedStyle(node).backgroundColor);
      if (color[3] === 255) return color;
      return over(color, backgroundOf(node.parentElement));
    }
    function luminance(color) {
      const linear = color.slice(0, 3).map(channel => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    }
    function measure(label, color, background) {
      const values = [luminance(over(rgba(color), background)), luminance(background)];
      return { label, color, background, ratio: (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05) };
    }
    function text(node, label) {
      return measure(label, getComputedStyle(node).color, backgroundOf(node));
    }

    if (element.matches('.standings-qualification')) {
      const { borderTopColor } = getComputedStyle(element);
      return measure(element.dataset.qualification, borderTopColor, backgroundOf(element.parentElement));
    }

    if (element.matches('tr')) {
      const [rank, team, ...stats] = element.cells;
      const stripe = getComputedStyle(rank).boxShadow;
      const mark = stripe.match(/^rgb\([^)]+\)/)?.[0];
      const code = element.dataset.route.split('/').at(-1);
      const fill = backgroundOf(element);
      const markNode = rank.querySelector('.standings-qualification');
      return {
        code, status: element.dataset.standingStatus ?? 'pending', hovered: element.matches(':hover'), fill, mark, stripe,
        text: [text(rank, `${code}·排名`), text(team.querySelector('.team-cell'), `${code}·球队`),
          ...stats.map((cell, index) => text(cell, `${code}·${element.closest('table').tHead.rows[0].cells[index + 2].textContent.trim()}`))],
        marks: [
          ...(mark ? [measure(`${code}·色条／行`, mark, backgroundOf(rank)),
            measure(`${code}·色条／表格`, mark, backgroundOf(element.parentElement))] : []),
          ...(markNode ? [measure(`${code}·当前晋级名额`, getComputedStyle(markNode).borderTopColor, backgroundOf(rank))] : []),
        ],
      };
    }

    const items = [...element.querySelectorAll('.standings-legend li')];
    const headers = [...element.querySelectorAll('thead th')];
    return {
      text: [text(element.querySelector('h3'), '小组标题'), text(element.querySelector('.standings-legend p'), '排名说明'),
        ...items.map(item => text(item, item.textContent.trim())),
        ...headers.map(header => text(header.querySelector('button') ?? header, `表头·${header.textContent.trim()}`))],
      marks: items.map(item => {
        const swatch = item.querySelector('.standings-swatch');
        return measure(swatch.dataset.standingStatus, getComputedStyle(swatch).backgroundColor, backgroundOf(item));
      }),
    };
  });
}

async function captureStandingsTheme(page, testInfo, label) {
  const card = group(page, 'A');
  const tableRows = await card.locator('tbody tr').all();
  await page.mouse.move(0, 0);
  const normal = [];
  for (const row of tableRows) normal.push(await sampleContrast(row));
  const hovered = [];
  for (const row of tableRows) {
    await row.hover();
    hovered.push(await sampleContrast(row));
  }
  await page.mouse.move(0, 0);
  const legend = await sampleContrast(card);
  const teams = await page.locator('standings-group').evaluateAll(cards => cards.map(group => ({
    group: group.querySelector('h3').textContent,
    rows: [...group.querySelectorAll('tbody tr')].map(row => ({
      route: row.dataset.route,
      category: row.dataset.standingStatus ?? null,
      cells: [...row.cells].map(cell => cell.textContent.trim()),
    })),
  })));
  const stateSamples = kind => [[normal, '普通'], [hovered, '悬停']].flatMap(([rows, state]) =>
    rows.flatMap(row => row[kind].map(sample => ({ ...sample, state }))));
  const text = [...legend.text, ...stateSamples('text')];
  const marks = [...legend.marks, ...stateSamples('marks')];
  const minimum = samples => samples.reduce((lowest, sample) => sample.ratio < lowest.ratio ? sample : lowest);
  const minimumText = minimum(text);
  const minimumMark = minimum(marks);
  await testInfo.attach(`${label}-数据与对比度`, {
    body: JSON.stringify({ teams, normal, hovered, legend, minimumText, minimumMark }, null, 2),
    contentType: 'application/json',
  });
  const path = testInfo.outputPath(`${label}.png`);
  await card.screenshot({ path, animations: 'disabled' });
  await testInfo.attach(`${label}-截图`, { path, contentType: 'image/png' });

  expect.soft(minimumText.ratio, `${label} 正文最低值 ${JSON.stringify(minimumText)}`).toBeGreaterThanOrEqual(4.5);
  expect.soft(minimumMark.ratio, `${label} 类别标记最低值 ${JSON.stringify(minimumMark)}`).toBeGreaterThanOrEqual(3);
  expect(normal.map(row => row.hovered)).toEqual(tableRows.map(() => false));
  expect(hovered.map(row => row.hovered)).toEqual(tableRows.map(() => true));
  expect([...new Set(normal.map(row => row.status))].sort()).toEqual(['first', 'fourth', 'pending', 'third']);
  for (const [index, row] of hovered.entries()) expect(row.fill).not.toEqual(normal[index].fill);
  for (const row of [...normal, ...hovered]) {
    if (row.status === 'pending') {
      expect(row.stripe).toBe('none');
      continue;
    }
    expect(row.stripe).toMatch(/ 3px 0px 0px 0px inset$/);
    expect(row.mark).toBe(legend.marks.find(mark => mark.label === row.status).color);
    const channels = row.fill.slice(0, 3);
    expect(Math.max(...channels) - Math.min(...channels)).toBeLessThan(40);
  }
  await expect(card.locator('tbody tr:not([data-standing-status]) > td:first-child')).toHaveText('排名待定');
  return { teams, normal, hovered, legend };
}

test('[V015] 深色中文每组表格后常显完整四类图例和排名说明', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await openLight(page);
  await page.locator('#themeToggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  for (const letter of 'ABCDEFGHIJKL') await expectLegend(group(page, letter), 'dark');
  await attachGroup(group(page, 'A'), testInfo, 'dark-chinese-legend');
});

const themeCases = [
  { title: '[V018] 浅色切至深色保留页面及球队数据，普通和悬停对比度达标', themes: ['light', 'dark'] },
  { title: '[V019] 深色切回浅色保留页面及球队数据，普通和悬停对比度达标', themes: ['dark', 'light'] },
];

for (const { title, themes: [from, to] } of themeCases) {
  test(title, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 760, height: 900 });
    const withPending = data.A.map(row => row.position === 2 ? { ...row, position: null } : row);
    await page.route('**/data/standings.json', route => route.fulfill({ json: { ...data, A: withPending } }));
    await openLight(page);
    const themeToggle = page.locator('#themeToggle');
    const root = page.locator('html');
    if (from === 'dark') await themeToggle.click();
    await expect(root).toHaveAttribute('data-theme', from);
    const points = button(group(page, 'A'), 'points');
    await points.click();
    await expect(points.locator('..')).toHaveAttribute('aria-sort', 'descending');
    const documentBefore = await page.evaluateHandle(() => document);
    const urlBefore = page.url();
    const before = await captureStandingsTheme(page, testInfo, `before-${from}`);

    await themeToggle.click();
    await expect(root).toHaveAttribute('data-theme', to);
    await expect(points.locator('..')).toHaveAttribute('aria-sort', 'descending');
    expect(await page.evaluate(previous => previous === document, documentBefore)).toBe(true);
    expect(page.url()).toBe(urlBefore);
    const after = await captureStandingsTheme(page, testInfo, `after-${to}`);
    expect(after.teams).toEqual(before.teams);
    for (const mode of ['normal', 'hovered']) {
      for (const [index, row] of after[mode].entries()) {
        const original = before[mode][index];
        expect(row.fill).not.toEqual(original.fill);
        expect(row.text.every((sample, column) => sample.color !== original.text[column].color)).toBe(true);
        if (row.status !== 'pending') expect(row.mark).not.toBe(original.mark);
      }
    }
    for (const [index, swatch] of after.legend.marks.entries()) {
      expect(swatch.color).not.toBe(before.legend.marks[index].color);
    }
    for (const [index, sample] of after.legend.text.entries()) {
      expect(sample.color).not.toBe(before.legend.text[index].color);
    }
  });
}

test('排序后刷新两版快照，同一球队从第二变第三，待定球队恢复普通行样式', async ({ page }, testInfo) => {
  const second = data.A.find(row => row.position === 2);
  const third = data.A.find(row => row.position === 3);
  let version = 0;
  const changed = data.A.map(row => {
    if (row.code === second.code) return { ...row, position: 3 };
    if (row.code === third.code) return { ...row, position: null };
    return row;
  });
  await page.route('**/data/standings.json', route => route.fulfill({
    json: version === 0 ? data : { ...data, A: changed },
  }));
  await openLight(page);
  const card = group(page, 'A');
  const sorted = [...data.A].sort((a, b) => a.points - b.points);
  const sortAscending = async () => {
    const control = button(card, 'points');
    await control.click();
    await control.click();
    await expect(control.locator('..')).toHaveAttribute('aria-sort', 'ascending');
    await expect(control.locator('.standings-sort-arrow')).toHaveText('↑');
    await page.mouse.move(0, 0);
    await expect(card.locator('tbody tr').first()).toHaveAttribute('data-route', `/team/${sorted[0].code}`);
    expect(await card.locator('tbody tr').evaluateAll(rows => rows.map(row => row.dataset.route)))
      .toEqual(sorted.map(row => `/team/${row.code}`));
  };
  const teamRow = code => card.locator(`tr[data-route="/team/${code}"]`);
  await sortAscending();
  const secondRow = teamRow(second.code);
  await expect(secondRow.locator('td').first()).toHaveText('2');
  await expect(secondRow).toHaveCSS('background-color', lightColors[1].fill);
  await expect(secondRow.locator('td').first()).toHaveCSS('box-shadow', `${lightColors[1].mark} 3px 0px 0px 0px inset`);
  await attachGroup(card, testInfo, 'snapshot-before');

  version = 1;
  await page.reload();
  await expect(card).toBeVisible();
  await sortAscending();
  await expect(secondRow.locator('td').first()).toHaveText('3');
  await expect(secondRow).toHaveCSS('background-color', lightColors[2].fill);
  await expect(secondRow.locator('td').first()).toHaveCSS('box-shadow', `${lightColors[2].mark} 3px 0px 0px 0px inset`);
  const pending = teamRow(third.code);
  await expect(pending.locator('td').first()).toHaveText('排名待定');
  await expect(pending.locator('td').first()).toHaveCSS('box-shadow', 'none');
  await expect(pending).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await attachGroup(card, testInfo, 'snapshot-after');
});

async function expectQualification(page, lang) {
  const topTwo = page.locator('tr:is([data-standing-status="first"], [data-standing-status="second"]) td:first-child [data-qualification="top-two"]');
  const bestThird = page.locator('tr[data-standing-status="third"] td:first-child [data-qualification="best-third"]');
  await expect(topTwo).toHaveCount(24);
  await expect(bestThird).toHaveCount(8);
  await expect(topTwo.first().locator('xpath=ancestor::tr').locator('.visually-hidden'))
    .toHaveText(dictionaries[lang]['standings.qualificationTopTwo']);
  await expect(bestThird.first().locator('xpath=ancestor::tr').locator('.visually-hidden'))
    .toHaveText(dictionaries[lang]['standings.qualificationBestThird']);
  expect(await bestThird.evaluateAll(items => items.map(item => item.closest('tr').dataset.route.split('/').at(-1)).sort()))
    .toEqual(bestThirdCodes);
  await expect(page.locator('tr[data-standing-status="fourth"] .standings-qualification')).toHaveCount(0);
}

test('积分榜显示当前晋级名额，窄屏、语言、主题和排序切换后仍可识别', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await openLight(page, 'light', { direct: true });
  await expectQualification(page, 'zh');
  const card = group(page, 'B');
  const badge = card.locator('tr[data-route="/team/BIH"] .standings-qualification');
  await expect(badge).toBeVisible();
  await page.locator('#themeToggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('#langToggle').click();
  await expectQualification(page, 'en');
  await button(card, 'points').click();
  await button(card, 'points').click();
  await expectQualification(page, 'en');
  await badge.click();
  await expect(page).toHaveURL(/#\/team\/BIH$/);
});

for (const width of [320, 1280]) {
  for (const [lang, theme] of [['zh', 'light'], ['en', 'dark']]) {
    test(`名额图形和球队行可扫读（${width}，${lang}，${theme}）`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await openLight(page, theme, { direct: true, lang });
      await expectQualification(page, lang);
      const dictionary = dictionaries[lang];
      const legend = page.getByRole('list', { name: dictionary['standings.qualificationLegend'], exact: true });
      await expect(legend.getByRole('listitem')).toHaveText([
        dictionary['standings.qualificationTopTwoShort'], dictionary['standings.qualificationBestThirdShort'],
      ]);

      const legendColors = {};
      for (const mark of await legend.locator('.standings-qualification').all()) {
        const { label, color, ratio } = await sampleContrast(mark);
        const channels = color.match(/\d+/g).slice(0, 3).map(Number);
        expect.soft(Math.max(...channels) - Math.min(...channels), `${label} 应使用醒目彩色，实际为 ${color}`).toBeGreaterThanOrEqual(60);
        expect.soft(ratio, `${label} 图例对比度`).toBeGreaterThanOrEqual(3);
        legendColors[label] = color;
      }
      expect.soft(legendColors['top-two']).not.toBe(legendColors['best-third']);

      for (const [code, kind] of [['ARG', 'top-two'], ['AUT', 'top-two'], ['ALG', 'best-third']]) {
        const row = group(page, 'J').locator(`tr[data-route="/team/${code}"]`);
        for (const hovered of [false, true]) {
          // Layout can shift between pointer movement and the post-animation
          // sample. Only use a sample that observed the requested pointer state.
          let appearance;
          await expect.poll(async () => {
            if (hovered) {
              await row.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
              await row.locator('td').first().hover();
            } else {
              await page.mouse.move(0, 0);
            }
            appearance = await sampleContrast(row);
            return appearance.hovered;
          }, { message: code, timeout: 5000 }).toBe(hovered);
          const sample = appearance.marks.find(mark => mark.label.includes('当前晋级名额'));
          expect(appearance.hovered, code).toBe(hovered);
          expect(sample.color, code).toBe(legendColors[kind]);
          expect(sample.ratio, `${code} 对比度（悬停 ${hovered}）`).toBeGreaterThanOrEqual(3);
        }
      }
      await expect(group(page, 'J').locator('tr[data-route="/team/JOR"] .standings-qualification')).toHaveCount(0);
      await page.mouse.move(0, 0);

      for (const [code, kind] of [['MEX', 'top-two'], ['RSA', 'top-two'], ['BIH', 'best-third']]) {
        const row = page.locator(`tr[data-route="/team/${code}"]`);
        const mark = row.locator(`td:first-child [data-qualification="${kind}"]`);
        await expect(mark).toBeVisible();
        const layout = await mark.evaluate(node => {
          const row = node.closest('tr');
          const rank = row.cells[0];
          const name = row.cells[1].querySelector('.team-cell').lastChild;
          const range = document.createRange();
          range.selectNodeContents(name);
          const nameLines = range.getClientRects().length;
          range.selectNodeContents(rank.firstChild);
          const rankBox = range.getBoundingClientRect();
          const markBox = node.getBoundingClientRect();
          const before = row.getBoundingClientRect().height;
          node.style.visibility = 'hidden';
          node.style.position = 'absolute';
          const withoutMark = row.getBoundingClientRect().height;
          node.style.removeProperty('visibility');
          node.style.removeProperty('position');
          return {
            nameLines, before, withoutMark,
            sameLine: markBox.top < rankBox.bottom && markBox.bottom > rankBox.top && markBox.left > rankBox.right,
          };
        });
        expect(layout.sameLine, code).toBe(true);
        expect(layout.before, code).toBeCloseTo(layout.withoutMark, 0);
        if (code !== 'BIH' || lang === 'zh') expect(layout.nameLines, code).toBe(1);
        const sample = (await sampleContrast(row)).marks.find(mark => mark.label.includes('当前晋级名额'));
        expect(sample.ratio, code).toBeGreaterThanOrEqual(3);
      }
      await expect(page.locator('tr[data-route="/team/KOR"] .standings-qualification')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

      const groupA = group(page, 'A');
      const rankSwatches = groupA.locator('.standings-swatch');
      await expect(rankSwatches).toHaveCount(4);
      const rankShapes = await rankSwatches.evaluateAll(nodes => nodes.map(node => {
        const style = getComputedStyle(node);
        return `${style.borderRadius} ${style.transform}`;
      }));
      expect(rankShapes).toEqual(Array(4).fill('50% none'));

      for (const [kind, expectedShape] of [['top-two', '0px none'], ['best-third', /^0px matrix\(/]]) {
        const legendMark = legend.locator(`[data-qualification="${kind}"]`);
        await expect(legendMark).toBeVisible();
        const shape = await legendMark.evaluate(node => {
          const style = getComputedStyle(node);
          return `${style.borderRadius} ${style.transform}`;
        });
        expect(rankShapes, `${kind} 的图形应区别于组内排名圆点`).not.toContain(shape);
        expect(shape).toMatch(expectedShape);
        const rowShapes = await page.locator(`tbody [data-qualification="${kind}"]`).evaluateAll(nodes =>
          nodes.map(node => {
            const style = getComputedStyle(node);
            return `${style.borderRadius} ${style.transform}`;
          }));
        expect(new Set(rowShapes), `${kind} 的球队行标记应与顶部图例一致`).toEqual(new Set([shape]));
      }
      await testInfo.attach('积分榜标题与图例', { body: await page.screenshot(), contentType: 'image/png' });
      await attachGroup(groupA, testInfo, 'qualification-group-a');
      await page.addStyleTag({ content: '.standings-page { filter: grayscale(1); }' });
      await attachGroup(group(page, 'B'), testInfo, 'qualification-group-b-grayscale');
    });
  }
}

for (const [lang, theme] of [['zh', 'light'], ['en', 'dark']]) {
  test(`320 像素顶栏可用键盘导航和搜索（${lang}，${theme}）`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await openLight(page, theme, { direct: true, lang });

    const search = page.locator('#searchInput');
    await page.locator('#navLinks .nav-link').last().focus();
    await page.keyboard.press('Tab');
    await expect(search).toBeFocused();

    const results = page.locator('#searchResults');
    const team = results.locator('.search-item').first();
    await expect(async () => {
      await search.fill('');
      await search.fill('BIH');
      await expect(team).toHaveAttribute('href', '#/team/BIH', { timeout: 1000 });
    }).toPass({ timeout: 10000 });
    await expect(team).toBeVisible();
    const { x, width } = await results.boundingBox();
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(320);

    await page.keyboard.press('ArrowDown');
    await expect(team).toHaveClass(/\bactive\b/);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/team\/BIH$/);
    await expect(results).toBeHidden();
  });
}

test('跨组第三名数据不足时显示待定说明并保留组内前二标识', async ({ page }) => {
  await page.route('**/data/standings.json', route => route.fulfill({
    json: { ...data, A: data.A.filter(row => row.position !== 3) },
  }));
  await openLight(page, 'light', { direct: true });
  await expect(page.locator('tbody .standings-qualification')).toHaveCount(24);
  const pending = page.locator('.standings-qualification-pending');
  await expect(pending).toHaveText(dictionaries.zh['standings.qualificationPending']);
  await page.locator('#langToggle').click();
  await expect(pending).toHaveText(dictionaries.en['standings.qualificationPending']);
  await expect(page.locator('tr[data-standing-status="third"] .standings-qualification')).toHaveCount(0);
});

test('[V030] 未完赛演示快照保留组内名次配色、当前晋级名额和来源说明', async ({ page }, testInfo) => {
  const unfinished = Object.fromEntries(Object.entries(data).map(([letter, records]) => [
    letter,
    records.map(row => ({ ...row, played: 2 })),
  ]));
  await page.route('**/data/standings.json', route => route.fulfill({ json: unfinished }));
  await openLight(page);
  await expectQualification(page, 'zh');
  const appearance = {};
  for (const [letter, records] of Object.entries(unfinished)) {
    const card = group(page, letter);
    const { code } = records.find(row => row.position === 3);
    const third = card.locator(`tr[data-route="/team/${code}"]`);
    await expect(third.locator('td').nth(2)).toHaveText('2');
    await expect(third).toHaveCSS('background-color', lightColors[2].fill);
    await expect(third.locator('td').first()).toHaveCSS('box-shadow', `${lightColors[2].mark} 3px 0px 0px 0px inset`);
    await expect(card.locator('.standings-legend p')).toHaveText(legendNote);
    appearance[letter] = await rowAppearance(card);
  }
  await expect(page.locator('#footerText')).toHaveText(dictionaries.zh['footer.text']);
  await expect(page.locator('.standings-page .page-subtitle')).toHaveText(dictionaries.zh['groups.subtitle']);
  await attachGroup(group(page, 'A'), testInfo, 'unfinished-groups', appearance);
});

test('[V031] 导航进入积分榜，保留十列、分隔、主题语言控件与球队详情入口', async ({ page }, testInfo) => {
  await openLight(page);
  const card = group(page, 'A');
  await expect(card.getByRole('columnheader')).toHaveText(chineseHeaders);
  await rows(card, data.A, 'zh');
  const appearance = await rowAppearance(card);
  expect(appearance.map(row => [row.divider, row.dividerWidth]))
    .toEqual(data.A.map(() => ['solid', '1px']));
  await expect(page.locator('#themeToggle')).toBeVisible();
  await expect(page.locator('#langToggle')).toBeVisible();
  await expect(page.getByText('增加图例说明', { exact: false })).toHaveCount(0);
  await attachGroup(card, testInfo, 'navigation-standings', appearance);
  const [first] = data.A;
  await card.locator(`tr[data-route="/team/${first.code}"]`).click();
  await expect(page).toHaveURL(new RegExp(`#/team/${first.code}$`));
  const detail = page.locator('.team-header-info h2');
  await expect(detail).toHaveText(first.name.zh);
  await expect(page.locator('.follow-demo')).toHaveText(dictionaries.zh['follow.demo']);
});

for (const [title, theme] of [
  ['[V016] 浅色英文每组显示完整图例和说明', 'light'],
  ['[V017] 深色英文每组显示完整图例和说明', 'dark'],
]) {
  test(title, async ({ page }, testInfo) => {
    await openLight(page, theme);
    await page.locator('#langToggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    for (const letter of Object.keys(data)) await expectLegend(group(page, letter), theme, 'en');
    await attachGroup(group(page, 'A'), testInfo, theme + '-english-legend');
  });
}

const teamCategories = page => page.locator('standings-group').evaluateAll(cards => cards.map(card =>
  Object.fromEntries([...card.querySelectorAll('tbody tr')].map(row =>
    [row.dataset.route, row.dataset.standingStatus ?? null]))));

for (const [title, from, to] of [
  ['[V020] 中文切至英文保留球队类别并沿用原排序重置行为', 'zh', 'en'],
  ['[V021] 英文切回中文保留球队类别并沿用原排序重置行为', 'en', 'zh'],
]) {
  test(title, async ({ page }, testInfo) => {
    const pendingTeam = data.A[1];
    const snapshot = { ...data, A: data.A.map(row =>
      row === pendingTeam ? { ...row, position: null } : row) };
    await page.route('**/data/standings.json', route => route.fulfill({ json: snapshot }));
    await openLight(page);
    const toggle = page.locator('#langToggle');
    if (from === 'en') await toggle.click();
    const card = group(page, 'A');
    const pending = card.locator(`tr[data-route="/team/${pendingTeam.code}"] td:first-child`);
    const pendingText = { zh: '排名待定', en: 'Ranking pending' };
    await expect(pending).toHaveText(pendingText[from]);
    const points = button(card, 'points');
    await points.click();
    await points.click();
    await expect(points.locator('..')).toHaveAttribute('aria-sort', 'ascending');
    await expect(card.locator('tbody tr').first()).toHaveAttribute('data-route', `/team/${order('A', 'points', 'ascending')[0].code}`);
    const before = await teamCategories(page);

    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('lang', to);
    await expect(page).toHaveURL(/#\/groups$/);
    for (const letter of Object.keys(snapshot)) await expectLegend(group(page, letter), 'light', to);
    await expect(pending).toHaveText(pendingText[to]);
    await expect(card.locator('th[aria-sort]')).toHaveCount(0);
    expect(await card.locator('tbody tr').evaluateAll(rows => rows.map(row => row.dataset.route)))
      .toEqual(snapshot.A.map(row => `/team/${row.code}`));
    expect(await teamCategories(page)).toEqual(before);
    await attachGroup(card, testInfo, from + '-to-' + to);
  });
}

async function measureMobile(card) {
  return card.evaluate(element => {
    const standings = element.closest('.standings-page');
    const documentWidth = document.documentElement.scrollWidth;
    const contentRight = standings.getBoundingClientRect().left + standings.scrollWidth;
    // Measure the existing shell independently of the standings content.
    standings.hidden = true;
    const shellWidth = document.documentElement.scrollWidth;
    standings.hidden = false;
    const wrap = element.querySelector('.table-wrap');
    const legend = element.querySelector('.standings-legend');
    const table = wrap.querySelector('table');
    const bounds = node => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    const fits = (rect, area) => rect.left >= area.left - 1 && rect.right <= area.right + 1;
    const textBounds = node => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const lines = [];
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) continue;
        range.selectNodeContents(walker.currentNode);
        lines.push(...[...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0));
      }
      return lines.map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
    };
    const clip = () => ({
      left: wrap.getBoundingClientRect().left + wrap.clientLeft,
      right: wrap.getBoundingClientRect().left + wrap.clientLeft + wrap.clientWidth,
    });
    wrap.scrollLeft = 0;
    const legendAtStart = bounds(legend);
    const stripes = [...table.tBodies[0].rows].map(row => {
      const rank = row.cells[0];
      const stripe = { left: rank.getBoundingClientRect().left, right: rank.getBoundingClientRect().left + 3 };
      const team = row.cells[1].querySelector('.team-cell');
      const flag = [...team.querySelectorAll('.flag')].find(node => node.getBoundingClientRect().width);
      const flagBounds = bounds(flag);
      const names = textBounds(team);
      const mark = legend.querySelector(`.standings-swatch[data-standing-status="${row.dataset.standingStatus}"]`);
      return {
        route: row.dataset.route, stripe, flag: flagBounds, names,
        visible: fits(stripe, clip()) && getComputedStyle(rank).boxShadow ===
          `${getComputedStyle(mark).backgroundColor} 3px 0px 0px 0px inset`,
        separated: stripe.right <= flagBounds.left && names.length > 0 &&
          names.every(line => line.left >= flagBounds.right - 1),
      };
    });
    const columns = [...table.tHead.rows[0].cells].map((header, column) => {
      const cells = [header, ...[...table.tBodies[0].rows].map(row => row.cells[column])];
      function contentBounds(cell) {
        const text = textBounds(cell.querySelector('button, .team-cell') ?? cell);
        const flag = [...cell.querySelectorAll('.flag')].find(node => node.getBoundingClientRect().width);
        return flag ? [bounds(flag), ...text] : text;
      }
      const lines = cells.map(contentBounds);
      const area = clip();
      const left = Math.min(...lines.flat().map(line => line.left));
      const right = Math.max(...lines.flat().map(line => line.right));
      if (left < area.left) wrap.scrollLeft += left - area.left;
      else if (right > area.right) wrap.scrollLeft += right - area.right + 1;
      return {
        header: header.textContent.trim(),
        values: cells.slice(1).map(cell => cell.textContent.trim()),
        scrollLeft: wrap.scrollLeft,
        visible: cells.every((cell, index) => {
          const current = contentBounds(cell);
          return current.length === lines[index].length && current.length > 0 &&
            current.every(line => fits(line, clip()) && fits(line, bounds(cell)));
        }),
      };
    });
    wrap.scrollLeft = wrap.scrollWidth;
    const pointsAtEnd = [...table.tBodies[0].rows].map(row => {
      const cell = row.cells[9];
      return { value: cell.textContent.trim(), visible: textBounds(cell).every(line => fits(line, clip())) };
    });
    const legendAtEnd = bounds(legend);
    const entries = [...legend.querySelectorAll('li, p')].map(node => {
      const lines = textBounds(node);
      const swatch = node.querySelector('.standings-swatch');
      return {
        text: node.textContent.trim(), lines,
        visible: lines.length > 0 && lines.every(line => fits(line, bounds(node)) &&
          fits(line, bounds(element)) && line.top >= legendAtEnd.top - 1 &&
          line.bottom <= legendAtEnd.bottom + 1 &&
          (!swatch || line.left >= bounds(swatch).right - 1)),
      };
    });
    return {
      viewport: innerWidth, documentWidth, contentRight, shellWidth,
      card: bounds(element), legendAtStart, legendAtEnd, stripes, columns, entries, pointsAtEnd,
      tableEnd: wrap.scrollLeft, tableWidth: wrap.clientWidth, tableContent: wrap.scrollWidth,
    };
  });
}

async function expectMobile(card, testInfo, label, enlarged = false) {
  const m = await measureMobile(card);
  await testInfo.attach(label + '-布局', { body: JSON.stringify(m), contentType: 'application/json' });
  expect.soft(m.viewport).toBe(320);
  expect.soft(m.documentWidth, label + ' 积分榜不增加页面横向溢出').toBe(m.shellWidth);
  expect.soft(m.contentRight, label + ' 积分榜内容宽度').toBeLessThanOrEqual(320);
  expect.soft(m.card.left).toBeGreaterThanOrEqual(0);
  expect.soft(m.card.right).toBeLessThanOrEqual(320);
  expect.soft(m.legendAtEnd).toEqual(m.legendAtStart);
  expect.soft(m.tableEnd).toBeCloseTo(m.tableContent - m.tableWidth, 0);
  expect.soft(m.columns).toHaveLength(10);
  for (const column of m.columns) expect.soft(column.visible, label + ' ' + column.header).toBe(true);
  expect.soft(m.columns[9].scrollLeft, label + ' 滚动读取积分').toBeGreaterThan(0);
  expect.soft(m.pointsAtEnd, label + ' 表格末端积分').toEqual(
    m.columns[9].values.map(value => ({ value, visible: true })));
  for (const row of m.stripes) {
    expect.soft(row.visible && row.separated, label + ' ' + row.route).toBe(true);
  }
  for (const entry of m.entries) expect.soft(entry.visible, label + ' ' + entry.text).toBe(true);
  expect.soft(m.entries.at(-1).lines.length, label + ' 说明换行').toBeGreaterThan(1);
  if (enlarged) {
    expect.soft(m.entries[2].lines.length).toBeGreaterThan(1);
    expect.soft(m.stripes[0].names.length).toBeGreaterThan(1);
    expect.soft(m.stripes[0].names.length, label + ' 长队名可连续阅读').toBeLessThanOrEqual(8);
  }
}

for (const [title, theme, lang] of [
  ['[V022] 320 像素浅色中文保留十列和色条，图例完整换行', 'light', 'zh'],
  ['[V023] 320 像素深色中文保留十列和色条，图例完整换行', 'dark', 'zh'],
  ['[V024] 320 像素浅色英文保留十列和色条，图例完整换行', 'light', 'en'],
  ['[V025] 320 像素深色英文保留十列和色条，图例完整换行', 'dark', 'en'],
]) {
  test(title, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openLight(page, theme, { direct: true, lang });
    await expect(page.locator('html')).toHaveAttribute('lang', lang === 'zh' ? /^(zh|zh-CN)$/ : 'en');
    for (const [letter, records] of Object.entries(data)) {
      const card = group(page, letter);
      await expectLegend(card, theme, lang);
      const headers = ['team', 'played', 'win', 'draw', 'loss', 'gf', 'ga', 'gd', 'pts'];
      await expect(card.getByRole('columnheader')).toHaveText(
        ['#', ...headers.map(key => dictionaries[lang][`standings.${key}`])]);
      await rows(card, records, lang);
      await expectMobile(card, testInfo, letter);
    }
    const card = group(page, 'A');
    await attachGroup(card, testInfo, 'mobile-last-column');
    await card.locator('.table-wrap').evaluate(wrap => { wrap.scrollLeft = 0; });
    await attachGroup(card, testInfo, 'mobile-first-column');
  });
}

test('[V026] 320 像素放大文字后长队名与长译文换行，色条和旗帜无遮挡', async ({ page }, testInfo) => {
  const name = 'NorthwesternCoastalRegionalRepresentativeFootballTeam';
  const third = englishLegendLabels[2] + ' — IntercontinentalRepresentativeComparisonRequired';
  const records = [{ ...data.A[0], name: { ...data.A[0].name, en: name } }, ...data.A.slice(1)];
  await page.route('**/data/standings.json', route => route.fulfill({ json: { ...data, A: records } }));
  await page.route('**/i18n/en.json', route => route.fulfill({
    json: { ...dictionaries.en, 'standings.statusThird': third },
  }));
  await page.setViewportSize({ width: 320, height: 900 });
  await openLight(page, 'light', { direct: true, lang: 'en' });
  const card = group(page, 'A');
  await expectLegend(card, 'light', 'en', englishLegendLabels.map((label, index) => index === 2 ? third : label));
  await rows(card, records, 'en');
  await page.locator('html').evaluate(root => {
    root.style.fontSize = `${parseFloat(getComputedStyle(root).fontSize) * 1.5}px`;
  });
  await expectMobile(card, testInfo, 'A', true);
  await card.locator('.table-wrap').evaluate(wrap => { wrap.scrollLeft = 0; });
  await attachGroup(card, testInfo, 'enlarged');
});

