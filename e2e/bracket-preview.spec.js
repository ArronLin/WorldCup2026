import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const matchId = 73;
const bracketHash = '#/bracket';
const matchHash = '#/match/73';
const card = (page, id = matchId) => page.locator(`.bracket-match[data-route="/match/${id}"]`);
const panel = page => page.locator('[data-bracket-preview]');

async function openBracket(page) {
  await page.goto('/' + bracketHash);
  await expect(card(page)).toBeVisible();
  await page.locator('#app').evaluate(async app => {
    await document.fonts.ready;
    await Promise.all(app.getAnimations().map(animation => animation.finished));
  });
  expect(await page.evaluate(() => location.hash)).toBe(bracketHash);
}

async function expectMatchDetail(page) {
  await expect(page).toHaveURL(/#\/match\/73$/);
  await expect(page.locator('.match-detail-page')).toHaveAttribute('data-copy-match-route', matchHash);
  await expect(page.locator('body')).toBeFocused();
}

test('[V039] 鼠标悬停后点击第 73 场沿用原页面导航', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('wc2026-lang', 'zh'));
  await openBracket(page);
  await openMatch(page);
  await expect(page.locator('body')).toBeFocused();
  await page.evaluate(() => {
    document.addEventListener('click', event => {
      window.__bracketClick = {
        hash: location.hash,
        focusedRoute: document.activeElement.dataset.route,
        clickedRoute: event.target.closest('.bracket-match')?.dataset.route,
      };
    }, { capture: true, once: true });
  });
  await card(page).locator('.bracket-team-name').first().click();
  await expectMatchDetail(page);
  await expect(page.locator('[data-copy-match-field="date"]')).toHaveText('2026年6月28日');
  await expect(page.locator('[data-copy-match-field="time"]')).toHaveText('12:00 p.m. UTC−7');
  expect(await page.evaluate(() => window.__bracketClick)).toEqual({
    hash: bracketHash, focusedRoute: '/match/73', clickedRoute: '/match/73',
  });
});

for (const key of ['Enter', 'Space']) {
  test(`[V040] 原页面交互基线 · Tab 顺序及 ${key} 激活第 73 场`, async ({ page }) => {
    await openBracket(page);
    await card(page).focus();
    await expect(card(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(card(page, 76)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(card(page)).toBeFocused();
    expect(await page.evaluate(() => location.hash)).toBe(bracketHash);
    await expect(panel(page)).toHaveCount(0);
    await page.keyboard.press(key);
    await expectMatchDetail(page);
  });
}

test.describe('触屏上下文', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('[V041] 触屏轻触第 73 场沿用原页面导航且不曾打开预览', async ({ page }) => {
    await openBracket(page);
    await page.evaluate(() => {
      window.touchPreviewOpened = false;
      new MutationObserver(records => {
        window.touchPreviewOpened ||= records.some(record =>
          [...record.addedNodes].some(node => node instanceof Element && node.matches('[data-bracket-preview]')));
      }).observe(document.querySelector('.bracket-page'), { childList: true });
    });
    await card(page).locator('.bracket-team-name').first().tap();
    await expectMatchDetail(page);
    expect(await page.evaluate(() => window.touchPreviewOpened)).toBe(false);
  });
});

const readSnapshot = name => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
const fixture = [
  { ...readSnapshot('matches').find(match => match.id === 73), status: 'finished', stadium: 'Fixture <SoFi>', score: '2–1' },
  { ...readSnapshot('matches').find(match => match.id === 76), status: 'live', stadium: 'Fixture BBVA', score: '3–0', penaltyShootout: null },
];
const expected = [
  { teams: 'South Africa – Canada', round: 'Round of 32', kickoff: 'June 28, 2026 · 12:00 p.m. UTC−7', stadium: 'Fixture <SoFi>', score: '2–1' },
  { teams: 'Netherlands – Morocco', round: 'Round of 32', kickoff: 'June 29, 2026 · 7:00 p.m. UTC−6', stadium: 'Fixture BBVA', score: '3–0' },
];

async function armFrame(page, id, opening, expectedFields) {
  await page.evaluate(({ id, opening, expectedFields }) => {
    const type = opening ? 'pointermove' : 'pointerout';
    window.previewFrame = new Promise(resolve => {
      const deadline = setTimeout(() => finish(null), 850);
      function finish(result) {
        clearTimeout(deadline);
        document.removeEventListener(type, start, true);
        resolve(result);
      }
      function start(event) {
        const selector = opening ? `.bracket-match[data-route="/match/${id}"]` : '.bracket-match, [data-bracket-preview]';
        if (event.pointerType !== 'mouse' || !event.target.closest(selector)) return;
        document.removeEventListener(type, start, true);
        const startTime = event.timeStamp;
        const address = location.href;
        const focus = document.activeElement;
        function frame() {
          const panels = document.querySelectorAll('[data-bracket-preview]');
          const shown = panels[0];
          const fields = expectedFields && shown && Object.fromEntries(
            Object.keys(expectedFields).map(key => [key, shown.querySelector(`[data-bracket-preview-field="${key}"]`)?.textContent]),
          );
          const correct = !expectedFields || fields && Object.entries(expectedFields).every(([key, value]) => fields[key] === value);
          if (opening ? panels.length === 1 && shown.dataset.bracketPreview === String(id) && shown.checkVisibility() && correct : panels.length === 0) {
            finish({ elapsed: performance.now() - startTime, address, focusUnchanged: focus === document.activeElement, count: panels.length, id: shown?.dataset.bracketPreview, fields });
          } else if (performance.now() - startTime <= 500) {
            requestAnimationFrame(frame);
          } else {
            finish(null);
          }
        }
        requestAnimationFrame(frame);
      }
      document.addEventListener(type, start, true);
    });
  }, { id, opening, expectedFields });
}

async function measuredFrame(page, id, opening) {
  const result = await page.evaluate(() => window.previewFrame);
  expect(result, `第 ${id} 场${opening ? '打开' : '关闭'}的首帧`).not.toBeNull();
  expect(result.elapsed).toBeLessThanOrEqual(500);
  expect(result.address).toBe(page.url());
  expect(result.focusUnchanged).toBe(true);
  expect(result.count).toBe(opening ? 1 : 0);
  expect(result.id).toBe(opening ? String(id) : undefined);
  return result;
}

async function openMatch(page, id = matchId) {
  await card(page, id).hover();
  await expect(panel(page)).toHaveAttribute('data-bracket-preview', String(id), { timeout: 700 });
}

const fieldsEvidence = 'test-results/bracket-preview-fields';

test('[V001] 真实快照六轮 32 场逐场核对五项字段并在 500 毫秒内打开和关闭', async ({ page }, testInfo) => {
  test.setTimeout(50_000);
  await startWithSettings(page, 'en', 'light');
  await openBracket(page);
  const bracket = readSnapshot('bracket');
  const details = readSnapshot('matches');
  const teams = readSnapshot('teams');
  const rounds = {
    round_of_32: 'Round of 32', round_of_16: 'Round of 16', quarterfinals: 'Quarter-finals',
    semifinals: 'Semi-finals', third_place: 'Third Place', final: 'Final',
  };
  const matches = Object.entries(rounds).flatMap(([key, round]) => [bracket[key]].flat().map(match => ({ match, round })));
  const ids = matches.map(({ match }) => match.id);
  expect(ids).toHaveLength(32);
  expect(new Set(ids).size).toBe(32);
  await expect(page.locator('.bracket-match')).toHaveCount(32);
  await card(page).evaluate(element => element.focus({ preventScroll: true }));
  const records = [];
  const address = page.url();
  for (const { match, round } of matches) {
    const { id } = match;
    const sameId = details.filter(detail => detail.id === id);
    expect(sameId).toHaveLength(1);
    const [detail] = sameId;
    expect([detail.home.code, detail.away.code]).toEqual([match.home, match.away]);
    const day = new Date(detail.date + 'T00:00:00Z').toLocaleDateString('en-US', {
      timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric',
    });
    const score = detail.penaltyShootout
      ? `${detail.score} (Penalties: ${detail.penaltyShootout.home}–${detail.penaltyShootout.away})`
      : detail.score;
    const fields = {
      teams: `${teams[match.home].name.en} – ${teams[match.away].name.en}`,
      round, kickoff: `${day} · ${detail.time}`, stadium: detail.stadium, score,
    };
    await expect(panel(page)).toHaveCount(0);
    await card(page, id).evaluate(element => element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
    const { x, y, width, height } = await card(page, id).boundingBox();
    await armFrame(page, id, true, fields);
    await page.mouse.move(x + width / 2, y + height / 2);
    const opened = await measuredFrame(page, id, true);
    expect(opened.fields).toEqual(fields);
    expect(page.url()).toBe(address);
    await armFrame(page, id, false);
    await page.mouse.move(2, 2);
    const closed = await measuredFrame(page, id, false);
    records.push({ id, expected: fields, opened, closed });
  }
  const evidenceRoot = fieldsEvidence;
  mkdirSync(evidenceRoot, { recursive: true });
  const evidenceFile = join(mkdtempSync(join(evidenceRoot, 'timings-')), '32-matches.json');
  writeFileSync(evidenceFile, JSON.stringify(records, null, 2));
  await testInfo.attach('32 场开关逐次记录', { path: evidenceFile, contentType: 'application/json' });
  const round = value => Math.round(value * 10) / 10;
  console.log('32 场开关耗时（毫秒，场次/打开/关闭）', JSON.stringify(records.map(({ id, opened, closed }) => [id, round(opened.elapsed), round(closed.elapsed)])));
  console.log(`逐次记录 ${evidenceFile}`);
  console.log(`32 场逐次核对地址 ${records[0].opened.address}，焦点保持在第 73 场，打开时 1 个面板、关闭后 0 个面板`);
});

test('[V003] 缓慢跨入面板并停留后仍可阅读末项', async ({ page }) => {
  await page.route('**/data/matches.json', route => route.fulfill({
    json: readSnapshot('matches').map(match => match.id === 73
      ? { ...match, stadium: 'Synthetic venue name '.repeat(100).trim() }
      : match),
  }));
  await openBracket(page);
  await openMatch(page);
  const target = await card(page).boundingBox();
  const popup = await panel(page).boundingBox();
  const y = Math.max(target.y, popup.y) + 8;
  const right = popup.x >= target.x + target.width - 1;
  const edge = right ? target.x + target.width : target.x;
  const direction = right ? 1 : -1;
  await page.mouse.move(edge - direction * 8, y);
  for (let step = -7; step <= 8; step++) {
    await page.mouse.move(edge + step * direction, y);
    await expect(panel(page)).toBeVisible();
    await page.waitForTimeout(24);
  }
  await page.waitForTimeout(550);
  await expect(panel(page)).toHaveAttribute('data-bracket-preview', '73');
  const distance = await panel(page).evaluate(element => element.scrollHeight - element.clientHeight);
  expect(distance).toBeGreaterThan(0);
  await page.mouse.wheel(0, distance + 1);
  await expect.poll(() => panel(page).evaluate(element => element.scrollTop)).toBeGreaterThanOrEqual(distance - 1);
  const score = panel(page).locator('[data-bracket-preview-field="score"]');
  await expect(score).toBeInViewport({ ratio: 1 });
  await expect(score).toHaveText(/\d+[–:-]\d+/);
});

test('[V004] 移到空白处后逐帧确认 500 毫秒内完全关闭', async ({ page }) => {
  await openBracket(page);
  await openMatch(page);
  await armFrame(page, matchId, false);
  await page.mouse.move(2, 2);
  await measuredFrame(page, matchId, false);
});

async function installCompleteFixtures(page) {
  await page.addInitScript(() => localStorage.setItem('wc2026-lang', 'en'));
  await page.route('**/data/matches.json', route => route.fulfill({
    json: readSnapshot('matches').map(match => fixture.find(sample => sample.id === match.id) ?? match),
  }));
}

test('[V005] 两个完整样例连续切换 20 次且旧回调不会关闭新面板', async ({ page }) => {
  await installCompleteFixtures(page);
  await openBracket(page);
  await openMatch(page, 73);
  const original = await panel(page).elementHandle();
  const positions = await Promise.all(fixture.map(async ({ id }) => {
    const { x, y, width, height } = await card(page, id).boundingBox();
    return [x + width / 2, y + height / 2];
  }));
  for (let step = 1; step <= 20; step++) {
    const index = step % 2;
    await page.mouse.move(2, 2);
    await page.mouse.move(...positions[index]);
    const state = await original.evaluate(current => ({
      id: current.dataset.bracketPreview,
      count: document.querySelectorAll('[data-bracket-preview]').length,
      fields: Object.fromEntries([...current.querySelectorAll('[data-bracket-preview-field]')]
        .map(field => [field.dataset.bracketPreviewField, field.textContent])),
    }));
    expect(state).toEqual({ id: String(fixture[index].id), count: 1, fields: expected[index] });
    await expect(panel(page).locator('sofi')).toHaveCount(0);
  }
  await page.waitForTimeout(550);
  await expect(panel(page)).toHaveAttribute('data-bracket-preview', '73');
});

test('[V006] 离开淘汰赛路由后没有旧预览', async ({ page }) => {
  await openBracket(page);
  await openMatch(page);
  await page.evaluate(() => { location.hash = '/schedule'; });
  await expect(page.locator('.match-card').first()).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

const languages = {
  zh: ['轮次', '开球时间', '球场', '比分'],
  en: ['Round', 'Kick-off', 'Venue', 'Score'],
};
const demoCopy = {
  zh: '当前展示静态演示数据，不代表实时赛况或官方信息。',
  en: 'Static demo data. Results do not represent live scores or official tournament information.',
};
const themeColors = {
  light: ['rgb(255, 255, 255)', 'rgb(15, 23, 42)'],
  dark: ['rgb(17, 24, 39)', 'rgb(248, 250, 252)'],
};

async function startWithSettings(page, language, theme) {
  await page.addInitScript(({ language, theme }) => {
    localStorage.setItem('wc2026-lang', language);
    localStorage.setItem('wc2026-theme', theme);
  }, { language, theme });
}

async function expectPreviewLanguage(page, language) {
  await expect(panel(page).getByText(demoCopy[language], { exact: true })).toHaveCount(0);
  await expect(panel(page).locator('[data-bracket-preview-field="status"]')).toHaveCount(0);
  const rows = panel(page).locator(':scope > div > div');
  await expect(rows).toHaveCount(4);
  for (const [index, label] of languages[language].entries()) {
    await expect(rows.nth(index)).toContainText(label + ':');
  }
}

const fieldCopy = {
  zh: {
    home: '南非', away: '加拿大', date: '2026年6月28日', venue: 'SoFi体育场，英格尔伍德',
    seat: '第 72 场 <席位> & 后备', tbd: '待定', missing: '暂无数据',
    penalties: '点球大战',
  },
  en: {
    home: 'South Africa', away: 'Canada', date: 'June 28, 2026', venue: 'SoFi Stadium, Inglewood',
    seat: 'Winner <seat> & reserve', tbd: 'To be determined', missing: 'No data available',
    penalties: 'Penalties',
  },
};
const kickoffTime = '12:00 p.m. UTC−7';
const seatName = { zh: fieldCopy.zh.seat, en: fieldCopy.en.seat };

// 合成快照仅替换数据输入，由真实赛程页面渲染。
const fieldCases = [
  ['V009', '已知球队与有名待定席位', { away: 'W72' }, { away: { code: 'W72' }, awayName: seatName },
    copy => ({ away: copy.seat })],
  ['V010', '两侧待定分别显示有名和无名席位', { home: 'W71', away: 'W72' },
    { home: { code: 'W71' }, homeName: seatName, away: { code: 'W72' } },
    copy => ({ home: copy.seat, away: copy.tbd })],
  ['V011', '时刻待定仍显示已知日期与场地', { time: kickoffTime }, { time: 'TBD' },
    copy => ({ kickoff: `${copy.date} · ${copy.tbd}` })],
  ['V012', '场地待定覆盖旧场地并保留时间', { stadium: 'Old venue' }, { stadium: { zh: '待定', en: 'TBD' } },
    copy => ({ stadium: copy.tbd })],
  ['V013', '场地缺失保留球队与时间', { stadium: null }, { stadium: null },
    copy => ({ stadium: copy.missing })],
  ['V014', '未开赛且没有比分', {}, { status: 'scheduled' },
    () => ({})],
  ['V015', '有效零比分保留点球', {}, { homeScore: 0, awayScore: 0, status: 'finished', penaltyShootout: { home: 4, away: 3 } },
    copy => ({ score: `0–0 (${copy.penalties}: 4–3)` })],
  ['V016', '已结束但缺比分和胜者', {}, { status: 'finished' },
    () => ({})],
  ['V017', '有原始比分但状态缺失', {}, { score: '0:0' },
    () => ({ score: '0:0' })],
];

async function installFieldFixture(page, bracketFields, detailFields) {
  const bracket = readSnapshot('bracket');
  const clearResult = { homeName: null, awayName: null, score: null, homeScore: null, awayScore: null, winner: null };
  bracket.round_of_32 = bracket.round_of_32.map(match => match.id === matchId
    ? { ...match, ...clearResult, ...bracketFields }
    : match);
  const matches = readSnapshot('matches').map(match => match.id === matchId
    ? { ...match, ...clearResult, status: null, penaltyShootout: null, ...detailFields }
    : match);
  await page.route('**/data/bracket.json', route => route.fulfill({ json: bracket }));
  await page.route('**/data/matches.json', route => route.fulfill({ json: matches }));
}

for (const [language, copy] of Object.entries(fieldCopy)) {
  test.describe(`合成字段样例 ${language}`, () => {
    for (const [id, title, bracketFields, detailFields, expectedOverrides] of fieldCases) {
      test(`[${id}] ${language} ${title}`, async ({ page }, testInfo) => {
        await startWithSettings(page, language, 'light');
        await installFieldFixture(page, bracketFields, detailFields);
        await openBracket(page);
        await openMatch(page);
        await expect(panel(page)).toHaveCount(1);
        await expectPreviewLanguage(page, language);
        const expected = {
          home: copy.home, away: copy.away, round: language === 'zh' ? '三十二强' : 'Round of 32',
          kickoff: `${copy.date} · ${kickoffTime}`, stadium: copy.venue, score: copy.missing,
          ...expectedOverrides(copy),
        };
        const actual = {};
        for (const [key, value] of Object.entries(expected)) {
          const attribute = key === 'home' || key === 'away' ? 'side' : 'field';
          const content = panel(page).locator(`[data-bracket-preview-${attribute}="${key}"]`);
          await expect(content).toHaveText(value);
          await expect(content.locator(':scope > *')).toHaveCount(0);
          actual[key] = await content.textContent();
        }
        mkdirSync(fieldsEvidence, { recursive: true });
        const file = join(mkdtempSync(join(fieldsEvidence, `${id}-${language}-`)), 'fields.json');
        writeFileSync(file, JSON.stringify({ title: testInfo.title, language, result: '通过', expected, actual }, null, 2));
        await testInfo.attach('逐字段双语核对', { path: file, contentType: 'application/json' });
      });
    }
  });

  test(`[V018] ${language} 加拿大对摩洛哥的悬停预览保留五项比赛信息`, async ({ page }) => {
    await startWithSettings(page, language, 'dark');
    await openBracket(page);
    await openMatch(page, 89);
    await expectPreviewLanguage(page, language);
    await expect(panel(page).locator('[data-bracket-preview-field="teams"]'))
      .toHaveText(language === 'zh' ? '加拿大 – 摩洛哥' : 'Canada – Morocco');
    await expect(panel(page).locator('[data-bracket-preview-field="score"]')).toHaveText('0–3');
    await expect(page.locator('.bracket-page > .follow-demo')).toHaveText(demoCopy[language]);
    await expect(page.locator('.bracket-page > .follow-demo')).toBeVisible();
  });
}

async function expectPreviewTheme(page, theme) {
  const [background, foreground] = themeColors[theme];
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(panel(page)).toHaveCSS('background-color', background);
  await expect(panel(page)).toHaveCSS('color', foreground);
}

async function positionAtEdge(target, edge) {
  return target.evaluate((element, edge) => {
    const scroller = element.closest('.bracket-scroll');
    const top = document.querySelector('#topbar').getBoundingClientRect().bottom;
    const centerY = () => {
      const box = element.getBoundingClientRect();
      return box.top + box.height / 2;
    };
    if (edge === 'left') {
      const cardX = element.getBoundingClientRect().left;
      scroller.scrollLeft += cardX - scroller.getBoundingClientRect().left + 10;
    }
    if (edge === 'right') scroller.scrollLeft = scroller.scrollWidth;
    const y = { top: top + 26, bottom: innerHeight - 26 }[edge] ?? innerHeight / 2;
    window.scrollBy({ top: centerY() - y, behavior: 'instant' });
    const clip = scroller.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const x = (Math.max(box.left, clip.left) + Math.min(box.right, clip.right)) / 2;
    return {
      x, y: centerY(), top,
      distance: { top: box.top - top, bottom: innerHeight - box.bottom,
        left: Math.max(box.left, clip.left), right: innerWidth - Math.min(box.right, clip.right) }[edge],
      hit: document.elementFromPoint(x, centerY())?.closest('[data-bracket-match-id]') === element,
    };
  }, edge);
}

async function closestMatchPoint(target) {
  return target.evaluate(element => {
    const scroller = element.closest('.bracket-scroll');
    const clip = scroller.getBoundingClientRect();
    const current = element.getBoundingClientRect();
    const top = document.querySelector('#topbar').getBoundingClientRect().bottom;
    return [...scroller.querySelectorAll('[data-bracket-match-id]')].filter(card => card !== element)
      .map(card => {
        const box = card.getBoundingClientRect();
        const left = Math.max(box.left, clip.left, 0);
        const right = Math.min(box.right, clip.right, innerWidth);
        const above = Math.max(box.top, top);
        const below = Math.min(box.bottom, innerHeight);
        if (right - left < 14 || below - above < 14) return null;
        const x = (left + right) / 2;
        const y = (above + below) / 2;
        return { x, y, id: card.dataset.bracketMatchId, distance: Math.hypot(
          x - current.left - current.width / 2, y - current.top - current.height / 2,
        ) };
      }).filter(Boolean).sort((a, b) => a.distance - b.distance)[0];
  });
}

const layoutEdges = [
  ['top', '上边缘', 83], ['bottom', '下边缘', 83],
  ['left', '左边缘', 83], ['right', '右边缘', 104],
];

for (const [size, width, height] of [['1280×720', 1280, 720], ['1024×768', 1024, 768]]) {
  for (const [settings, language, theme, firstCase] of [
    ['中文浅色', 'zh', 'light', 21], ['中文深色', 'zh', 'dark', 25],
    ['英文浅色', 'en', 'light', 29], ['英文深色', 'en', 'dark', 33],
  ]) {
    for (const [index, [edge, edgeLabel, id]] of layoutEdges.entries()) {
      const caseId = `V0${firstCase + index}`;
      test(`[${caseId}] ${settings} ${edgeLabel} ${size} · 边界、末项与相邻比赛`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height });
        await startWithSettings(page, language, theme);
        // Supply a long venue via the same network response the real page reads.
        const venue = language === 'zh' ? '合成场馆名称用于验证长内容换行。'.repeat(100)
          : 'Synthetic venue name for checking long text wrapping. '.repeat(100).trim();
        await page.route('**/data/matches.json', route => route.fulfill({
          json: readSnapshot('matches').map(match => match.id === id ? { ...match, stadium: venue } : match),
        }));
        await openBracket(page);
        const target = card(page, id);
        await expect(target).toBeAttached();
        const point = await positionAtEdge(target, edge);
        expect(point.distance).toBeLessThan(edge === 'top' || edge === 'bottom' ? 45 : 272);
        expect(point.hit).toBe(true);
        const next = await closestMatchPoint(target);
        expect(next).toBeDefined();
        await page.mouse.move(point.x, point.y);
        await expect(panel(page)).toHaveAttribute('data-bracket-preview', String(id));
        await expectPreviewLanguage(page, language);
        await expectPreviewTheme(page, theme);
        await expect(panel(page).locator('[data-bracket-preview-field="stadium"]')).toHaveText(venue);

        const bounds = await panel(page).boundingBox();
        expect(bounds.x).toBeGreaterThanOrEqual(-1);
        expect(bounds.y).toBeGreaterThanOrEqual(point.top - 1);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(height + 1);
        const distance = await panel(page).evaluate(element => element.scrollHeight - element.clientHeight);
        expect(distance).toBeGreaterThan(0);
        await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        await page.mouse.wheel(0, distance + 10);
        await expect.poll(() => panel(page).evaluate(element => element.scrollTop)).toBeGreaterThanOrEqual(distance - 1);
        const last = panel(page).locator('[data-bracket-preview-field="score"]');
        await expect(last).toBeInViewport({ ratio: 1 });
        const lastItem = await last.innerText();

        const hit = await page.evaluate(({ x, y }) =>
          document.elementFromPoint(x, y)?.closest('[data-bracket-match-id]')?.dataset.bracketMatchId, next);
        expect(hit).toBe(next.id);
        await page.mouse.move(next.x, next.y);
        await expect(panel(page)).toHaveCount(1);
        await expect(panel(page)).toHaveAttribute('data-bracket-preview', next.id);
        expect(await panel(page).evaluate(element => element.scrollTop)).toBe(0);

        const evidence = { caseId, language, theme, edge, viewport: page.viewportSize(), target: id,
          edgeDistance: point.distance, bounds, scrollDistance: distance, lastItem, next: { ...next, hit } };
        await testInfo.attach('预览边界、末项与相邻比赛', {
          body: JSON.stringify(evidence, null, 2), contentType: 'application/json',
        });
      });
    }
  }
}

test('[V037] 从中文切换英文后重开比赛预览，字段标签和日期采用英文', async ({ page }) => {
  await startWithSettings(page, 'zh', 'light');
  await openBracket(page);
  await openMatch(page);
  await expectPreviewLanguage(page, 'zh');
  await expect(panel(page).locator('[data-bracket-preview-field="kickoff"]')).toContainText('月');
  await page.locator('#langToggle').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(panel(page)).toHaveCount(0);
  await openMatch(page);
  await expectPreviewLanguage(page, 'en');
  await expect(panel(page).locator('[data-bracket-preview-field="teams"]')).toContainText('South Africa');
  await expect(panel(page).locator('[data-bracket-preview-field="kickoff"]')).toContainText('June');
});

test('[V038] 从浅色切换深色后重开比赛预览，采用当前主题的前景和背景色', async ({ page }) => {
  await startWithSettings(page, 'zh', 'light');
  await openBracket(page);
  await openMatch(page);
  await expectPreviewTheme(page, 'light');
  await page.locator('#themeToggle').click();
  await expect(panel(page)).toHaveCount(0);
  await openMatch(page);
  await expectPreviewTheme(page, 'dark');
});

test('横向滚动与窗口变化后，预览继续贴住当前比赛', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openBracket(page);
  const id = 94;
  const target = card(page, id);
  await openMatch(page, id);
  const scroller = page.locator('.bracket-scroll');
  const before = await target.boundingBox();
  const popup = await panel(page).boundingBox();
  await scroller.evaluate(element => { element.scrollLeft += 24; });
  await expect.poll(async () => (await target.boundingBox()).x).toBeLessThan(before.x - 10);
  await expect.poll(async () => (await panel(page).boundingBox())?.x).not.toBe(popup.x);
  await page.setViewportSize({ width: 960, height: 680 });
  await expect(panel(page)).toHaveAttribute('data-bracket-preview', String(id));
  const after = await target.boundingBox();
  const shown = await panel(page).boundingBox();
  expect(shown.x).toBeGreaterThanOrEqual(0);
  expect(shown.y + shown.height).toBeLessThanOrEqual(681);
  expect(Math.min(
    Math.abs(shown.x + shown.width - after.x), Math.abs(shown.x - after.x - after.width),
    Math.abs(shown.y + shown.height - after.y), Math.abs(shown.y - after.y - after.height),
  )).toBeLessThan(2);
});

test('[V007] 鼠标静止时移除比赛节点会关闭预览', async ({ page }) => {
  await openBracket(page);
  await openMatch(page);
  await card(page).evaluate(target => target.remove());
  await expect(panel(page)).toHaveCount(0, { timeout: 500 });
});

test('[V008] 语言重绘替换实例并关闭旧预览，再进入才显示新预览', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('wc2026-lang', 'zh'));
  await openBracket(page);
  await openMatch(page);
  const oldTarget = await card(page).elementHandle();
  await page.locator('#langToggle').evaluate(button => button.click());
  await expect.poll(() => oldTarget.evaluate(target => target.isConnected)).toBe(false);
  await expect(panel(page)).toHaveCount(0);
  await page.mouse.move(2, 2);
  await openMatch(page);
  await expect(panel(page).locator('[data-bracket-preview-field="teams"]')).toHaveText('South Africa – Canada');
});

const aiEndpoint = /\/chat\/completions(?:\?|$)|\/\.netlify\/functions\/chat(?:\?|$)/;
for (const unavailable of [false, true]) {
  test(unavailable
    ? '[V020] AI 服务返回 503 时完成整个预览流程且零 AI 请求'
    : '[V019] AI 未配置时完成整个预览流程且零 AI 请求', async ({ page }) => {
    const requests = [];
    page.on('request', request => {
      if (aiEndpoint.test(request.url())) requests.push(request.method());
    });
    await page.route(aiEndpoint, route => route.fulfill({ status: 503, json: { error: 'Synthetic unavailable service' } }));
    await page.goto('/');
    if (unavailable) {
      const probe = await page.evaluate(async () => {
        const response = await fetch('/.netlify/functions/chat', { method: 'POST', credentials: 'omit' });
        return response.status;
      });
      expect(probe).toBe(503);
      expect(requests).toEqual(['POST']);
      requests.length = 0;
    }
    expect(await page.evaluate(() => localStorage.getItem('wc2026-chat-config'))).toBeNull();
    await page.locator('.nav-link[href="#/bracket"]').first().click();
    await expect(page).toHaveURL(/#\/bracket$/);
    await expect(page.locator('.bracket-match')).toHaveCount(32);
    await openMatch(page, 73);
    await openMatch(page, 76);
    await page.mouse.move(2, 2);
    await expect(panel(page)).toHaveCount(0, { timeout: 500 });
    await expect(page.locator('input[type="password"]:visible')).toHaveCount(0);
    expect(requests).toEqual([]);
    console.log(`AI ${unavailable ? '503' : '未配置'}预览请求数 ${requests.length}`);
  });
}

test('[V042] 预览保持实际快照输入不变，离开后仍可浏览赛程', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Response.prototype.json;
    window.previewInputs = {};
    Response.prototype.json = async function () {
      const value = await original.call(this);
      const data = new URL(this.url, location.href).pathname.match(/^\/data\/(bracket|matches|teams)\.json$/);
      if (data) window.previewInputs[data[1]] = [value, structuredClone(value)];
      return value;
    };
  });
  await openBracket(page);
  await openMatch(page, 73);
  await openMatch(page, 76);
  await page.mouse.move(2, 2);
  await expect(panel(page)).toHaveCount(0);
  const inputs = await page.evaluate(() => window.previewInputs);
  expect(Object.keys(inputs).sort()).toEqual(['bracket', 'matches', 'teams']);
  for (const [data, before] of Object.values(inputs)) expect(data).toEqual(before);
  await page.locator('.nav-link[href="#/schedule"]').first().click();
  await expect(page.locator('.match-card').first()).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});
