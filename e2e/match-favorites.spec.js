import { test, expect, chromium } from '@playwright/test';

const key = 'worldcup2026.matchFavorites';
const teams = Object.fromEntries([
  ['ARG', 'Argentina', '阿根廷'], ['BRA', 'Brazil', '巴西'], ['ESP', 'Spain', '西班牙'],
  ['JPN', 'Japan', '日本'],
].map(([code, en, zh]) => [code, { code, name: { en, zh }, group: 'A', stats: {} }]));
const side = code => ({ code, name: teams[code].name.en, nameZh: teams[code].name.zh });
const matches = [
  [11, 'ARG', 'JPN', '2026-07-03'], [22, 'BRA', 'ESP', '2026-06-12'], [33, 'JPN', 'BRA', '2026-06-30'],
].map(([id, home, away, date], i) => ({
  id, home: side(home), away: side(away), date, stage: 'group', group: 'A',
  status: i ? 'finished' : 'scheduled', homeScore: i ? 5 - i : null, awayScore: i ? 1 : null,
}));
const expected = matches.map(({ id }, i) => ({ matchId: String(id), savedAt: 1780100000123 + i * 1001 }));
const [a, b, c] = expected;
const lost = { matchId: 'lost', savedAt: 42, extra: ['kept'] };
const nav = (page, name = 'favorites') => page.locator('#navLinks a[href="#/' + name + '"]');
const star = (page, id) => page.locator('[data-favorite-match="' + id + '"]:visible');
const row = (page, id) => page.locator('[data-favorite-id="' + id + '"]');
const remove = (page, id) => row(page, id).locator('button');
const undo = page => page.locator('#favoriteUndo');
const retry = page => page.locator('#favoriteRetry');
const notice = page => page.locator('#favoriteFeedback [role=status]');
const saved = page => page.evaluate(k => JSON.parse(localStorage.getItem(k))?.records ?? [], key);
const list = page => page.locator('[data-favorites-body]');
const order = page => page.locator('[data-favorite-id]').evaluateAll(nodes => nodes.map(n => n.dataset.favoriteId));
const sortDate = page => page.locator('[data-favorite-sort=date]');
const openList = async page => {
  await nav(page).click();
  await expect(page.locator('[data-favorites-body]:not([aria-busy])')).toBeVisible();
};
const setFault = (page, fault) => page.evaluate(value => { window.fault = value; }, fault);

async function setup(page, { records, lang = 'zh', theme = 'light', fault, data = matches, ai = false } = {}) {
  await page.route('**/data/matches.json', r => r.fulfill({ json: data }));
  await page.route('**/data/teams.json', r => r.fulfill({ json: teams }));
  await page.route(/^https:\/\/fonts\./, r => r.abort());
  await page.addInitScript(({ key, records, lang, theme, fault, ai }) => {
    if (!localStorage.getItem('wc2026-lang')) {
      localStorage.setItem('wc2026-lang', lang);
      localStorage.setItem('wc2026-theme', theme);
      if (records) localStorage.setItem(key, JSON.stringify({ version: 1, records }));
      if (ai) localStorage.setItem('wc2026-chat-config', JSON.stringify({
        provider: 'deepseek', apiKey: 'synthetic-test-only', model: 'deepseek-v4-flash',
      }));
    }
    window.fault = fault;
    window.writes = 0;
    // 控制器启动时即保存 Date.now 引用，必须在加载应用前安装测试时钟。
    const now = Date.now;
    Date.now = () => window.favoriteTime ?? now();
    const { getItem, setItem } = Storage.prototype;
    Storage.prototype.getItem = function (name) {
      if (name === key && window.fault === 'read') throw new DOMException('blocked', 'SecurityError');
      return getItem.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        window.writes++;
        if (window.fault === 'write') throw new DOMException('full', 'QuotaExceededError');
      }
      return setItem.call(this, name, value);
    };
  }, { key, records, lang, theme, fault, ai });
}

async function enter(page, records, path = 'favorites', options = {}) {
  await setup(page, { records, ...options });
  await page.goto('/#/' + path);
  await expect(nav(page)).toBeVisible();
  if (path === 'favorites') {
    await expect(page.locator('.match-favorites-page')).toBeVisible();
    await expect(page.locator('[data-favorites-body]:not([aria-busy])')).toBeAttached();
  }
}
async function pressed(button, selected = true, lang = 'zh') {
  await expect(button).toHaveAttribute('aria-pressed', String(selected));
  const caption = selected ? (lang === 'zh' ? '★ 已收藏' : '★ Favorited') : (lang === 'zh' ? '☆ 收藏' : '☆ Favorite');
  if (await button.evaluate(el => el.tagName === 'INPUT')) await expect(button).toHaveValue(caption);
  else await expect(button).toHaveText(caption);
}
async function detail(page, match, selected) {
  const root = page.locator('.match-detail-page');
  await expect(root).toHaveAttribute('data-copy-match-route', '#/match/' + match.id);
  await expect(root.locator('.team-code')).toHaveText([match.home.code, match.away.code]);
  await expect(root.locator('.team-full')).toHaveText([match.home.nameZh, match.away.nameZh]);
  await expect(root.locator('[data-copy-match]')).toBeEnabled();
  await pressed(star(page, match.id), selected);
}
async function verifyRows(page, checkpoint, targets = expected) {
  await expect(page.locator('[data-favorite-id]')).toHaveCount(targets.length);
  await expect(list(page)).toContainText('有效收藏 ' + targets.length + ' 场');
  await expect(list(page)).toContainText('失效记录 0 条');
  await expect(page.locator('#app')).toContainText('演示快照');
  expect(await saved(page)).toHaveLength(targets.length);
  for (const record of targets) await test.step(checkpoint + ' #' + record.matchId, async () => {
    const m = matches.find(m => String(m.id) === record.matchId);
    expect((await saved(page)).filter(r => r.matchId === record.matchId)).toEqual([record]);
    const card = row(page, m.id);
    await expect(card).toHaveCount(1);
    await expect(card.locator('[data-favorite-team]')).toHaveText([m.home.nameZh, m.away.nameZh]);
    await expect(card.locator('time')).toHaveText(m.date);
    await expect(card.locator('.badge-stage')).toHaveText('小组赛');
    await pressed(remove(page, m.id));
  });
}
async function collect(page, i) {
  const record = expected[i];
  const button = star(page, record.matchId);
  await pressed(button, false);
  const before = page.url();
  await page.evaluate(time => { window.favoriteTime = time; }, record.savedAt);
  await button.click();
  await pressed(button);
  expect(page.url()).toBe(before);
  await expect(notice(page)).toHaveText('已加入收藏');
}
test('[V001] 赛程未开赛比赛收藏保留分组筛选', async ({ page }) => {
  await enter(page, [], 'schedule');
  const group = page.locator('[data-filter=group]');
  await group.click();
  await expect(group).toHaveAttribute('aria-pressed', 'true');
  await collect(page, 0);
  await expect(group).toHaveAttribute('aria-pressed', 'true');
  await openList(page);
  await verifyRows(page, '赛程', [a]);
});
test('[V002] 精彩比赛收藏后仍可从榜单查看原比赛', async ({ page }) => {
  await enter(page, [], 'exciting-matches');
  await collect(page, 1);
  await page.getByRole('tabpanel').locator('a[href="#/match/22"]').click();
  await detail(page, matches[1], true);
  await openList(page);
  await verifyRows(page, '榜单', [b]);
});
test('[V003] 详情收藏保留相邻比赛操作', async ({ page }) => {
  await enter(page, [], 'match/33');
  await collect(page, 2);
  await page.locator('.adjacent-match-link').click();
  await detail(page, matches[1], false);
  await openList(page);
  await verifyRows(page, '详情', [c]);
});
test('[V008] 主导航直达收藏并打开对应比赛', async ({ page }) => {
  await enter(page, expected, 'schedule');
  await expect(nav(page)).toHaveAccessibleName('我的收藏');
  await openList(page);
  await verifyRows(page, '导航');
  await row(page, 22).getByRole('link').click();
  await detail(page, matches[1], true);
});
test('[V005] 刷新保留每场原时间和星形', async ({ page }) => {
  await enter(page, expected);
  await verifyRows(page, '刷新前');
  await page.reload();
  await verifyRows(page, '刷新后');
});
test('[V006] 三场收藏即时保存、换页、刷新及同配置重开', async ({ baseURL }, info) => {
  test.setTimeout(90000);
  const profile = info.outputPath('profile');
  const checkpoints = [];
  for (const reopen of [false, true]) {
    const context = await chromium.launchPersistentContext(profile, { baseURL });
    try {
      const page = context.pages()[0];
      await enter(page, undefined, reopen ? 'favorites' : 'schedule');
      if (!reopen) {
        for (const [i, record] of expected.entries()) await test.step('即时保存 #' + record.matchId, async () => {
          if (i === 0) {
            await page.locator('[data-filter=group]').click();
            await expect(page.locator('[data-filter=group]')).toHaveAttribute('aria-pressed', 'true');
          }
          if (i === 1) {
            await nav(page, 'exciting-matches').click();
            await expect(page.getByRole('tabpanel')).toBeVisible();
          }
          if (i === 2) {
            await page.getByRole('tabpanel').locator('a[href="#/match/33"]').click();
            await detail(page, matches[i], false);
          }
          await collect(page, i);
          expect(await saved(page)).toEqual(expected.slice(0, i + 1));
          if (!i) await expect(page.locator('[data-filter=group]')).toHaveAttribute('aria-pressed', 'true');
          if (i === 2) await detail(page, matches[i], true);
          checkpoints.push(['即时保存', record, await star(page, record.matchId).getAttribute('aria-pressed')]);
        });
        await openList(page);
      }
      for (const label of reopen ? ['重开'] : ['换页', '刷新']) {
        if (label === '刷新') await page.reload();
        await verifyRows(page, label);
        for (const r of await saved(page)) checkpoints.push([label, r, await remove(page, r.matchId).getAttribute('aria-pressed')]);
      }
    } finally { await context.close(); }
  }
  expect(checkpoints).toHaveLength(12);
  await info.attach('逐场保存与星形', { body: JSON.stringify(checkpoints), contentType: 'application/json' });
  const fresh = await chromium.launchPersistentContext(info.outputPath('fresh'), { baseURL });
  try {
    await enter(fresh.pages()[0]);
    await expect(list(fresh.pages()[0])).toContainText('还没有收藏的比赛');
    expect(await saved(fresh.pages()[0])).toEqual([]);
  } finally { await fresh.close(); }
});
test('[V043] 全新配置仅说明本地保存且不恢复其他配置记录', async ({ page }) => {
  await enter(page);
  await expect(list(page)).toContainText('还没有收藏的比赛');
  await expect(page.locator('#app')).toContainText('收藏仅保存在当前浏览器的本站数据中');
  await expect(page.locator('#app')).toContainText('更换浏览器或设备、开启新的隐私会话后，可能无法恢复收藏');
  expect(await saved(page)).toEqual([]);
});

for (const allMissing of [false, true]) test('缺日期比赛详情和返回路径，全部缺日期=' + allMissing, async ({ page }) => {
  const data = matches.map((m, i) => i === 0 || allMissing ? { ...m, date: undefined } : m);
  data[0] = { ...data[0], home: { code: 'ABC', name: 'Fallback', nameZh: '替补队' } };
  await enter(page, expected, 'favorites', { data });
  await sortDate(page).click();
  expect(await order(page)).toEqual(['33', '22', '11']);
  await expect(list(page).getByText(/日期待定/)).toHaveCount(allMissing ? 3 : 1);
  await expect(row(page, 11).locator('[data-favorite-team]')).toHaveText(['替补队', '日本']);
  await row(page, 11).getByRole('link').click();
  await detail(page, data[0], true);
  await expect(page.locator('[data-copy-match-field=date]')).toHaveCount(0);
  await expect(page.locator('#app')).not.toContainText(/Invalid Date|NaN|undefined|null/);
  await page.goBack();
  await expect(row(page, 11)).toContainText('日期待定');
});

test('异常标识、日期、球队和历史字段隔离，正常比赛仍可打开', async ({ page }) => {
  const invalid = [
    { id: 41, date: '2026-02-29' }, { id: 42, home: { code: 'ABC', name: 'null' } },
    { id: 43, away: { code: 'XYZ', name: 'undefined' } }, { id: 44, home: { code: 'constructor' } },
    { id: 45, goals: [null] }, { id: 46 }, { id: 46 }, { id: '47' }, { id: true }, { id: -2 }, { id: 1.1 },
  ].map(fields => ({ ...matches[0], ...fields }));
  const records = [a, ...invalid.map(m => ({ matchId: String(m.id), savedAt: 1 })),
    null, { matchId: 22, savedAt: 1 }, { matchId: ' ', savedAt: true }, { matchId: '33', savedAt: -1 }, '<img src=x>'];
  await enter(page, records, 'favorites', { data: matches.concat(invalid) });
  await expect(list(page)).toContainText('有效收藏 1 场');
  await expect(list(page)).toContainText('失效记录 ' + (records.length - 1) + ' 条');
  await expect(list(page).locator('[data-favorite-unavailable] :is(a,img)')).toHaveCount(0);
  await expect(list(page)).toContainText('<img src=x>');
  await row(page, 11).getByRole('link').click();
  await detail(page, matches[0], true);
  expect(await saved(page)).toEqual(records);
});

async function empty(page) {
  await expect(list(page)).toContainText('还没有收藏的比赛');
  await expect(list(page).getByRole('link')).toHaveText(['赛程列表', '精彩比赛']);
  await expect(list(page).locator('a[href="#/schedule"],a[href="#/exciting-matches"]')).toHaveCount(2);
  await expect(undo(page)).toBeEnabled();
  await expect(notice(page)).toContainText('已取消收藏');
}
async function freeze(page) {
  const time = 1781000000000;
  await page.clock.install({ time });
  await page.clock.pauseAt(time + 10000);
}
test('[V015] 取消最后有效项后仍可管理失效记录', async ({ page }) => {
  await enter(page, [a, lost], 'match/11');
  await star(page, 11).click();
  await pressed(star(page, 11), false);
  await openList(page);
  await expect(list(page)).toContainText('有效收藏 0 场');
  await expect(list(page)).toContainText('失效记录 1 条');
  await expect(list(page)).not.toContainText('还没有收藏');
  await expect(list(page).getByRole('button', { name: /移除失效/ })).toBeEnabled();
  await expect(notice(page)).toHaveText('已取消收藏');
  await undo(page).click();
  expect(await saved(page)).toEqual([a, lost]);
});
test('[V016] 移除最后失效项或唯一有效项保留空态和撤销', async ({ page }) => {
  await enter(page, [lost]);
  await list(page).getByRole('button', { name: /移除失效/ }).click();
  await empty(page);
  await list(page).getByRole('link', { name: '赛程列表' }).click();
  await star(page, 11).click();
  await openList(page);
  await remove(page, 11).click();
  await empty(page);
  await undo(page).click();
  await pressed(remove(page, 11));
});
test('[V017] 第4999毫秒恢复有效项原时间和顺序', async ({ page }) => {
  await freeze(page);
  await enter(page, expected);
  await sortDate(page).click();
  expect(await order(page)).toEqual(['11','33','22']);
  await remove(page, 33).click();
  await page.clock.fastForward(4999);
  await undo(page).click();
  expect(await saved(page)).toEqual(expected);
  expect(await order(page)).toEqual(['11','33','22']);
  await expect(notice(page)).toHaveText('已恢复收藏');
  await nav(page, 'schedule').click();
  await pressed(star(page, 33));
});
test('[V018] 第4999毫秒恢复原失效值和位置', async ({ page }) => {
  await freeze(page);
  const records = [lost, a, { matchId: 'other', savedAt: 1 }];
  await enter(page, records);
  const cards = page.locator('[data-favorite-unavailable]');
  const before = await cards.allTextContents();
  await cards.first().getByRole('button').click();
  await page.clock.fastForward(4999);
  await undo(page).click();
  expect(await saved(page)).toEqual(records);
  expect(await cards.allTextContents()).toEqual(before);
  await expect(cards.first().getByRole('button')).toBeEnabled();
});
test('[V019] 满5000毫秒后跨页失效，重新收藏使用新时间', async ({ page }) => {
  await freeze(page);
  await enter(page, [a]);
  await remove(page, 11).click();
  await page.clock.fastForward(3000);
  await nav(page, 'schedule').click();
  await pressed(star(page, 11), false);
  await page.clock.fastForward(2000);
  await expect(undo(page)).toBeHidden();
  expect(await saved(page)).toEqual([]);
  const savedAt = await page.evaluate(() => Date.now());
  await star(page, 11).click();
  expect(await saved(page)).toEqual([{ matchId: '11', savedAt }]);
});
test('[V022] 切页沿用原期限，只能撤销最近一次取消', async ({ page }) => {
  await freeze(page);
  await enter(page, expected, 'schedule');
  await star(page, 11).click();
  await pressed(star(page, 11), false);
  expect(await saved(page)).toEqual([b, c]);
  await page.clock.fastForward(2000);
  await star(page, 22).click();
  await pressed(star(page, 22), false);
  expect(await saved(page)).toEqual([c]);
  await page.clock.fastForward(3000);
  await nav(page, 'history').click();
  await expect(page.locator('.history-page .section-title')).toBeVisible();
  await page.clock.fastForward(1999);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toHaveCount(1);
  await undo(page).click();
  expect(await saved(page)).toEqual([b, c]);
  await nav(page, 'exciting-matches').click();
  await pressed(star(page, 22));
  await star(page, 22).click();
  await expect(undo(page)).toBeVisible();
  await nav(page, 'schedule').click();
  await star(page, 11).click();
  await expect(undo(page)).toBeHidden();
  expect((await saved(page)).map(r => r.matchId)).toEqual(['33', '11']);
});
test('[V023] 取消后刷新保留取消结果', async ({ page }) => {
  await enter(page, [a], 'match/11');
  await star(page, 11).click();
  await expect(undo(page)).toBeVisible();
  await page.reload();
  await pressed(star(page, 11), false);
  expect(await saved(page)).toEqual([]);
});
test('[V024] 首次读取被拒绝时保持数量未知并允许浏览和重试', async ({ page }) => {
  await enter(page, [a], 'favorites', { fault: 'read' });
  await expect(notice(page)).toContainText('暂时无法读取收藏');
  await expect(notice(page)).toContainText('浏览器不允许');
  await expect(list(page)).not.toContainText(/有效收藏|失效记录|还没有收藏/);
  await expect(undo(page)).toBeHidden();
  await retry(page).click();
  await nav(page, 'schedule').click();
  for (const id of [11,22]) {
    await expect(star(page, id)).toBeDisabled();
    await expect(star(page, id)).not.toHaveAttribute('aria-pressed');
    await expect(star(page, id)).toHaveText('收藏状态未知');
  }
  await page.locator('.match-card[href="#/match/11"]').click();
  await expect(star(page, 11)).toBeDisabled();
  await setFault(page, '');
  await retry(page).click();
  await pressed(star(page, 11));
  expect(await saved(page)).toEqual([a]);
  expect(await page.evaluate(() => window.writes)).toBe(0);
});

for (const [title, action, error] of [
  ['[V027] 添加失败保留原星形和顺序', 'add', '未能保存收藏'],
  ['[V028] 取消失败保留记录及旧期限', 'remove', '未能取消收藏'],
  ['[V029] 撤销失败保留取消结果和原截止点', 'undo', '未能撤销移除'],
]) test(title, async ({ page }) => {
  await freeze(page);
  await enter(page, expected);
  await sortDate(page).click();
  await remove(page, 33).click();
  if (action === 'add') {
    await nav(page, 'schedule').click();
    await pressed(star(page, 11));
    await pressed(star(page, 22));
    await pressed(star(page, 33), false);
  }
  const before = await saved(page);
  const originalOrder = await order(page);
  const buttons = page.locator('[data-favorite-match]:visible,[data-favorite-remove]:visible');
  const states = () => buttons.evaluateAll(nodes => nodes.map(n => [n.textContent,n.getAttribute('aria-pressed')]));
  const original = await states();
  await page.clock.fastForward(1200);
  await setFault(page, 'write');
  const target = action === 'add' ? star(page, 33) : action === 'remove' ? remove(page, 11) : undo(page);
  await target.click();
  for (let n = 0; n < 2; n++) {
    if (n) await retry(page).click();
    await expect(notice(page)).toContainText(error);
    await expect(notice(page)).toContainText('存储空间不足');
    await expect(notice(page)).not.toContainText(/已加入收藏|已取消收藏|已恢复收藏/);
    await expect(undo(page)).toBeDisabled();
    await expect(buttons.first()).toBeDisabled();
    expect(await states()).toEqual(original);
    expect(await saved(page)).toEqual(before);
    expect(await order(page)).toEqual(originalOrder);
    expect(await page.evaluate(() => window.writes)).toBe(2 + n);
  }
  await page.clock.fastForward(3799);
  await expect(undo(page)).toBeVisible();
  await setFault(page, '');
  await retry(page).click();
  await expect(retry(page)).toBeHidden();
  if (action === 'add') {
    await pressed(star(page, 33));
    expect(await saved(page)).toEqual([a, b, { matchId: '33', savedAt: 1781000011200 }]);
  } else if (action === 'remove') {
    expect(await saved(page)).toEqual([b]);
    await undo(page).click();
    expect(await saved(page)).toEqual(before);
  } else {
    expect(await saved(page)).toEqual(expected);
    expect(await order(page)).toEqual(['11', '33', '22']);
  }
});
for (const expired of [false,true]) for (const changed of [false,true]) {
  test('撤销重试核实原期限与冲突，过期=' + expired + '，目标变化=' + changed, async ({ page }) => {
    await freeze(page);
    await enter(page, [a, b]);
    await remove(page, 11).click();
    await setFault(page, 'write');
    await undo(page).click();
    await expect(retry(page)).toBeEnabled();
    await setFault(page, '');
    const external = { ...a, savedAt: 123 };
    if (changed) await page.evaluate(([k, records]) => localStorage.setItem(k, JSON.stringify({ version: 1, records })), [key,[b, external]]);
    const writes = await page.evaluate(() => window.writes);
    await page.clock.fastForward(3000);
    await nav(page, 'schedule').click();
    await expect(star(page, 11)).toBeDisabled();
    await page.clock.fastForward(expired ? 2000 : 1999);
    if (expired) await expect(undo(page)).toBeHidden();
    else await expect(undo(page)).toBeDisabled();
    await retry(page).click();
    await expect(notice(page)).toContainText(expired ? '撤销时间已过' : changed ? '收藏记录已变化' : '已恢复收藏');
    await expect(undo(page)).toBeHidden();
    expect(await page.evaluate(() => window.writes)).toBe(writes + Number(!expired && !changed));
    expect(await saved(page)).toEqual(changed ? [b, external] : expired ? [b] : [a,b]);
    await pressed(star(page, 11), changed || !expired);
  });
}

async function focused(button) {
  await expect(button).toBeFocused();
  await expect(button).toBeInViewport({ ratio: 0.95 });
  await expect(button).toHaveAccessibleName(/\S/);
  await expect.poll(() => button.evaluate(el => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return getComputedStyle(el).outlineStyle !== 'none' && el.contains(document.elementFromPoint(left + width/2, top + height/2));
  })).toBe(true);
}
async function tabTo(page, target, backwards = false) {
  for (let i = 0; i < 35; i++) {
    await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab');
    if (await target.evaluate(el => document.activeElement === el)) break;
  }
  await focused(target);
}
async function fits(page) {
  expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(
    '#favoriteFeedback, .match-favorites-page, [data-favorite-id], [data-favorite-unavailable], [data-favorite-match]'
  )].filter(n => n.scrollWidth > n.clientWidth + 1).map(n => [n.tagName, n.className, n.scrollWidth,
    ...[...n.querySelectorAll('#app *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1)
      .slice(0, 4).map(el => el.className)]))).toEqual([]);
}
for (const [id,lang,theme] of [['V033','zh','light'], ['V034','zh','dark'], ['V035','en','light'], ['V039','en','dark']]) {
  test('[' + id + '] 320 像素键盘操作和长提示 ' + lang + ' ' + theme, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    const zh = lang === 'zh';
    await enter(page, [a, b, { ...lost, matchId: 'x'.repeat(150) }], 'schedule', { lang, theme });
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(nav(page)).toHaveText(zh ? '我的收藏' : 'My Favorites');
    await pressed(star(page, 11), true, lang);
    await fits(page);
    await openList(page);
    await expect(list(page)).toContainText(zh ? '比赛数据已失效' : 'Match data unavailable');
    await expect(sortDate(page)).toContainText(zh ? '比赛日期' : 'Match date');
    await tabTo(page, sortDate(page));
    await page.keyboard.press('Enter');
    await focused(sortDate(page));
    await fits(page);
    await tabTo(page, remove(page, 11));
    await pressed(remove(page, 11), true, lang);
    await setFault(page, 'write');
    await page.keyboard.press('Space');
    await focused(retry(page));
    await expect(retry(page)).toHaveText(zh ? '重试' : 'Retry');
    await expect(notice(page)).toContainText(zh ? '存储空间不足' : 'not enough browser storage');
    await fits(page);
    await setFault(page, '');
    await page.keyboard.press('Enter');
    await expect(undo(page)).toHaveText(zh ? '撤销' : 'Undo');
    await expect(notice(page)).toContainText(zh ? '已取消收藏' : 'Removed from favorites');
    await fits(page);
    await undo(page).click();
    await pressed(remove(page, 11), true, lang);
    await fits(page);
  });
}
test('[V040] 语言主题切换保留排序、收藏时间和撤销期限', async ({ page }) => {
  await freeze(page);
  await enter(page, expected);
  await sortDate(page).click();
  await remove(page, 22).click();
  await page.clock.fastForward(3000);
  await page.locator('#langToggle').click();
  await page.locator('#themeToggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(sortDate(page)).toContainText('Match date');
  await expect(sortDate(page)).toHaveAttribute('aria-pressed','true');
  await expect(undo(page)).toHaveText('Undo');
  await expect(notice(page)).toContainText('Removed from favorites');
  expect(await order(page)).toEqual(['11','33']);
  expect(await saved(page)).toEqual([a,c]);
  await page.clock.fastForward(1999);
  await expect(undo(page)).toBeEnabled();
  await page.clock.fastForward(1);
  await expect(undo(page)).toBeHidden();
});
test('[V041] Tab、回车和空格操作星形、排序、重试和撤销并恢复焦点', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await enter(page, [b], 'match/11');
  const button = star(page, 11);
  await tabTo(page, button);
  await expect(button).toHaveAccessibleName(/阿根廷.*日本.*#11/);
  await page.keyboard.press('Space');
  await pressed(button);
  await expect(page).toHaveURL(/#\/match\/11$/);
  await expect(notice(page)).toHaveText('已加入收藏');
  await focused(button);
  await openList(page);
  await tabTo(page, sortDate(page));
  await page.keyboard.press('Space');
  await tabTo(page, remove(page, 11));
  await page.keyboard.press('Enter');
  await focused(remove(page, 22));
  await tabTo(page, undo(page), true);
  await setFault(page, 'write');
  await page.keyboard.press('Enter');
  await focused(retry(page));
  await page.keyboard.press('Shift+Tab');
  await tabTo(page, retry(page));
  await setFault(page, '');
  await page.keyboard.press('Space');
  await expect(notice(page)).toHaveText('已恢复收藏');
  await focused(remove(page, 11));
  await expect(page).toHaveURL(/#\/favorites$/);
});

for (const ai of [false, true]) test(ai ? '[V037] AI 请求返回 503 后可收藏回看' : '[V036] 无 AI 配置可收藏回看', async ({ page }) => {
  await page.route('**/chat/completions', r => r.fulfill({ status: 503, json: { error: 'synthetic outage' } }));
  await enter(page, [], 'schedule', { ai });
  if (ai) {
    await page.locator('#chatToggle').click();
    await page.locator('#chatInput').fill('Synthetic test question');
    const response = page.waitForResponse(r => r.url().includes('/chat/completions'));
    await page.locator('#chatSend').click();
    expect((await response).status()).toBe(503);
    await expect(page.locator('#chatMessages .is-error')).toBeVisible();
    await page.locator('#chatClose').click();
  } else expect(await page.evaluate(() => localStorage.getItem('wc2026-chat-config'))).toBeNull();
  await collect(page, 0);
  await openList(page);
  await verifyRows(page, '回看', [a]);
  await row(page, 11).getByRole('link').click();
  await detail(page, matches[0], true);
});
test('[V038] 首次导航至刷新无外发、赛事修改、无关设置或收藏变更', async ({ page, baseURL }) => {
  const requests = [], mutations = [], snapshots = [];
  await page.exposeFunction('observeMutation', (name, value) => mutations.push([name,value]));
  await page.addInitScript(() => {
    if (!localStorage.getItem('sentinel')) localStorage.setItem('sentinel', 'keep');
    for (const method of ['setItem','removeItem','clear']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (...args) {
        if (this === localStorage) window.observeMutation(args[0] ?? '*', args[1]);
        return original.apply(this,args);
      };
    }
    const json = Response.prototype.json;
    window.sources = [];
    Response.prototype.json = async function () {
      const value = await json.call(this);
      if (/\/(teams|matches)\.json$/.test(this.url)) window.sources.push([this.url.split('/').pop(),value]);
      return value;
    };
  });
  page.on('request', r => requests.push({ url: r.url(), method: r.method(), body: r.postData(), headers: r.headers() }));
  await enter(page, [b, lost], 'schedule');
  await collect(page, 0);
  await star(page, 11).click();
  await undo(page).click();
  await setFault(page, 'write');
  await star(page, 11).click();
  await expect(retry(page)).toBeEnabled();
  await setFault(page, '');
  await retry(page).click();
  await openList(page);
  snapshots.push(await page.evaluate(() => window.sources));
  await page.reload();
  await expect(row(page, 22)).toBeVisible();
  await page.waitForLoadState('networkidle');
  snapshots.push(await page.evaluate(() => window.sources));
  for (const entries of snapshots) {
    expect(Object.fromEntries(entries)).toEqual({ 'teams.json': teams, 'matches.json': matches });
    for (const [name, value] of entries) expect(value).toEqual(name === 'teams.json' ? teams : matches);
  }
  expect(await saved(page)).toEqual([b, lost]);
  expect(await page.evaluate(() => localStorage.getItem('sentinel'))).toBe('keep');
  const writes = mutations.filter(([name]) => name === key).map(([,value]) => JSON.parse(value).records);
  expect(writes).toEqual([[b,lost], [b,lost,a], [b,lost], [b,lost,a], [b,lost]]);
  for (const [name,value] of mutations) {
    expect(value).toBeTruthy();
    expect([key, 'wc2026-lang', 'wc2026-theme']).toContain(name);
    if (name !== key) expect(value).toBe(name === 'wc2026-lang' ? 'zh' : 'light');
  }
  expect(requests.length).toBeGreaterThan(0);
  for (const request of requests) {
    expect(request.method).toBe('GET');
    const url = new URL(request.url);
    expect([new URL(baseURL).origin, 'https://fonts.googleapis.com', 'https://fonts.gstatic.com']).toContain(url.origin);
    expect(request.body).toBeNull();
    expect(decodeURIComponent(JSON.stringify(request))).not.toMatch(/matchFavorites|savedAt|matchId|1780100000|lost/);
  }
});
test('[V042] 主导航、搜索结果、语言主题和聊天入口可用', async ({ page }) => {
  await enter(page, [a]);
  await nav(page, 'schedule').click();
  await expect(page.locator('.schedule-page')).toBeVisible();
  const search = page.locator('#searchInput');
  await search.fill('ARG');
  await page.locator('#searchResults a[href="#/match/11"]').click();
  await detail(page, matches[0], true);
  await page.locator('#langToggle').click();
  await expect(nav(page)).toHaveText('My Favorites');
  await pressed(star(page, 11), true, 'en');
  await page.locator('#themeToggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.locator('#chatToggle').click();
  await expect(page.locator('#chatPanel')).toHaveClass(/open/);
});
