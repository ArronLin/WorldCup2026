// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import zh from '../public/i18n/zh.json';
import en from '../public/i18n/en.json';

const key = 'worldcup2026.matchFavorites';
const encode = records => JSON.stringify({ version: 1, records });
const all = selector => [...document.querySelectorAll(selector)];
const one = selector => document.querySelector(selector);
const content = () => document.querySelector('#app').textContent;
const record = (matchId, savedAt) => ({ matchId, savedAt });
const a = record('1', 10);
const b = record('2', 20);
const c = record('3', 30);
const teams = {
  AAA: { code: 'AAA', name: { zh: '甲队', en: 'Alpha' } },
  BBB: { code: 'BBB', name: { zh: '乙队', en: 'Beta' } },
};
const match = (id, date) => ({
  id, date, stage: 'group', home: { code: 'AAA' }, away: { code: 'BBB' },
});
const matches = [match(1, '2026-07-02'), match(2), match(3, '2026-06-02')];
const read = () => JSON.parse(localStorage.getItem(key)).records;
const ids = () => all('[data-favorite-id]').map(el => el.dataset.favoriteId);
const buttons = () => all('[data-favorite-remove]');
const retry = () => one('[data-favorite-retry]').click();
const undo = () => one('[data-favorite-undo]');
const counts = (valid, invalid) => {
  expect(content()).toContain('有效收藏 ' + valid + ' 场');
  expect(content()).toContain('失效记录 ' + invalid + ' 条');
};
const settled = () => vi.waitFor(() => expect(one('[aria-busy="true"]')).toBeNull());
let controller;

afterEach(() => {
  controller?.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.body.replaceChildren();
  vi.resetModules();
});

async function openPage(records, options = {}) {
  const raw = typeof records === 'string' ? records : encode(records);
  const get = Storage.prototype.getItem;
  const set = Storage.prototype.setItem;
  const seed = next => set.call(localStorage, key, encode(next));
  localStorage.setItem(key, raw);
  localStorage.setItem('wc2026-theme', 'dark');
  const clock = { now: 0 };
  vi.spyOn(performance, 'now').mockImplementation(() => clock.now);
  vi.spyOn(Date, 'now').mockReturnValue(100);
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', async url => {
    if (url === '/data/matches.json' && options.request) return options.request();
    return { ok: true, json: async () => ({
      'i18n/zh.json': zh, 'i18n/en.json': en, '/data/teams.json': options.teams ?? teams,
      '/data/matches.json': options.matches ?? matches,
    })[url] };
  });
  const { setLang } = await import('../src/i18n.js');
  await setLang('zh');
  const reads = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (k) {
    if (k === key && options.deny) throw new DOMException('private', 'SecurityError');
    return get.call(this, k);
  });
  const writes = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (k, value) {
    if (k === key && options.failure) throw new DOMException('private', options.failure);
    return set.call(this, k, value);
  });
  const { addRoute, handleRoute } = await import('../src/router.js');
  controller = (await import('../src/features/match-favorites/controller.js')).favoritesController;
  addRoute(/^\/favorites$/, (await import('../src/views/match-favorites.js')).default);
  addRoute(/^\/match\/(\d+)\/?$/, (await import('../src/views/match-detail.js')).default);
  const render = async () => { await handleRoute(); await settled(); };
  location.hash = '#/favorites';
  await handleRoute();
  if (!options.pending) await settled();
  return { reads, writes, seed, clock, render, setLang };
}

it('[V014] 空集合显示说明及两个真实浏览入口', async () => {
  await openPage([]);
  expect(content()).toContain('还没有收藏的比赛');
  expect(all('#app a').map(a => a.getAttribute('href'))).toEqual(['#/schedule', '#/exciting-matches']);
  expect(one('[role="alert"]')).toBeNull();
});

it('[V011] 选择日期后新增、取消、切换语言及撤销保持顺序与原时间', async () => {
  const { render, setLang } = await openPage([a, b, record('99', 40)]);
  expect(ids()).toEqual(['2', '1']);
  expect(content()).toContain(zh['favorites.snapshot']);
  expect(content()).toContain(zh['favorites.localOnly']);
  expect(one('[data-favorite-sort="time"]').getAttribute('aria-pressed')).toBe('true');
  one('[data-favorite-sort="date"]').click();
  expect(ids()).toEqual(['1', '2']);
  expect(content()).toContain('日期待定');
  expect(content()).toContain('小组赛');
  controller.add('3');
  expect(content()).toContain('已加入收藏');
  expect(ids()).toEqual(['1', '3', '2']);
  const original = read();
  expect(original.at(-1)).toEqual(record('3', 100));
  const button = buttons()[1];
  expect(button.getAttribute('aria-label')).toContain('甲队');
  expect(button.getAttribute('aria-label')).toContain('乙队');
  expect(button.getAttribute('aria-pressed')).toBe('true');
  button.focus();
  button.click();
  expect(document.activeElement).toBe(buttons()[1]);
  expect(ids()).toEqual(['1', '2']);
  expect(content()).toContain('已取消收藏');
  const opportunity = controller.getSnapshot().undo;
  await setLang('en');
  await render();
  expect(controller.getSnapshot().undo).toEqual(opportunity);
  expect(undo().textContent).toContain('Undo');
  undo().click();
  expect(ids()).toEqual(['1', '3', '2']);
  expect(read()).toEqual(original);
  expect(one('[data-favorite-sort="date"]').getAttribute('aria-pressed')).toBe('true');
  expect(content()).toContain('Favorite restored');
  expect(content()).toContain('Date to be confirmed');
  expect(content()).toContain('Group Stage');
  expect(content()).toContain('Available favorites: 3');
  expect(content()).toContain('Unavailable favorites: 1');
  expect(buttons()[0].getAttribute('aria-label')).toContain('Alpha');
  expect(one('[data-favorite-unavailable]').textContent).toContain('Remove unavailable favorite');
  one('[data-favorite-sort="time"]').click();
  expect(ids()).toEqual(['3','2','1']);
});

it.each([
  ['空白', '   '],
  ['空值', null],
  ['缺失', undefined],
  ['类型错误', { zh: 42 }],
])('[V009] BRA 队名%s时按代码展示，保留默认排序、计数和真实详情', async (_, name) => {
  const game = {
    id: 1, stage: 'group', group: 'A', date: '2026-06-12', status: 'finished',
    home: { code: 'ARG' }, away: { code: 'BRA' }, homeScore: 3, awayScore: 1,
  };
  const snapshotTeams = {
    ...teams, ARG: { code: 'ARG', name: { zh: '<i>甲</i>', en: 'Alpha' } },
    BRA: { code: 'BRA', name },
  };
  const raw = [record('99', 40), b, record('1', 20), c];
  const { render } = await openPage(raw, { teams: snapshotTeams, matches: [game, match(2), matches[2]] });
  counts(3, 1);
  expect(ids()).toEqual(['3', '1', '2']);
  expect(buttons().map(button => button.dataset.favoriteRemove)).toEqual(['3', '2', '1', '0']);
  expect(one('[data-favorite-id="2"]').textContent).toContain('日期待定');
  expect(one('[data-favorite-unavailable] a')).toBeNull();
  const row = one('[data-favorite-id="1"]');
  const names = ['<i>甲</i>', 'BRA'];
  expect([...row.querySelectorAll('[data-favorite-team]')].map(el => el.textContent)).toEqual(names);
  expect(row.querySelector('[data-favorite-remove]').getAttribute('aria-label')).toContain('<i>甲</i> vs BRA · #1');
  const link = row.querySelector('a');
  expect(link.hash).toBe('#/match/1');
  link.click();
  await vi.waitFor(() => expect(location.hash).toBe('#/match/1'));
  await render();
  expect(one('.match-detail-page').dataset.copyMatchRoute).toBe('#/match/1');
  expect(all('.team-full').map(el => el.textContent)).toEqual(names);
  expect(all('.team-code').map(el => el.textContent)).toEqual(['ARG', 'BRA']);
  expect(all('.score-num').map(el => el.textContent)).toEqual(['3', '1']);
  expect(read()).toEqual(raw);
});

it.each(['zh', 'en'])('无日期、未开赛且客队使用备用名称，同一条链接进入真实详情 %s', async lang => {
  const away = { code: 'CCC', name: 'C <Three>', nameZh: '丙 & 三' };
  const game = { ...match(2), away, stage: 'knockout', round: 'final', status: 'scheduled' };
  const { render, setLang } = await openPage([b], { matches: [game] });
  await setLang(lang);
  await render();
  const names = lang === 'zh' ? ['甲队', '丙 & 三'] : ['Alpha', 'C <Three>'];
  const stage = lang === 'zh' ? '决赛' : 'Final';
  const row = one('[data-favorite-id="2"]');
  expect(row.textContent).toContain(lang === 'zh' ? '日期待定' : 'Date to be confirmed');
  expect(row.textContent).toContain(stage);
  expect(all('[data-favorite-team]').map(n => n.textContent)).toEqual(names);
  expect(all('img.flag').map(n => n.alt)).toEqual(['AAA', 'CCC']);
  const link = row.querySelector('a');
  expect(link.getAttribute('href')).toBe('#/match/2');
  expect(link.querySelector('button')).toBeNull();
  link.click();
  await vi.waitFor(() => expect(location.hash).toBe('#/match/2'));
  await render();
  expect(one('.match-detail-page').dataset.copyMatchRoute).toBe('#/match/2');
  expect(all('.team-full').map(n => n.textContent)).toEqual(names);
  expect(all('.team-code').map(n => n.textContent)).toEqual(['AAA', 'CCC']);
  expect(one('.badge-stage').textContent).toBe(stage);
  expect(one('[data-copy-match-field="date"]')).toBeNull();
  expect(content()).not.toMatch(/NaN|Invalid Date|Error:|undefined/);
  expect(read()).toEqual([b]);
  location.hash = '#/favorites';
  await render();
  expect(ids()).toEqual(['2']);
});

it('[V012] 混合历史值只作文本，重复、无标识和未知引用可按身份逐条移除和恢复', async () => {
  const tag = '<img src=x onerror="bad()">';
  const original = [null, record(tag, 90), a, null, record('1', 40), { note: tag }, record('99', 0)];
  await openPage(original);
  counts(1, 6);
  const unavailable = all('[data-favorite-unavailable]');
  expect(unavailable.map(el => el.querySelector('a, img, time, .badge-stage'))).toEqual(Array(6).fill(null));
  expect(unavailable[0].textContent).toContain(tag);
  expect(unavailable[2].textContent).toContain('#99');
  expect(unavailable[2].textContent).toContain('收藏时间');
  expect(unavailable[2].textContent).not.toMatch(/matchId|savedAt/);
  expect(unavailable[4].textContent).not.toContain('甲队');
  expect(unavailable[5].textContent).toContain(tag);
  const order = [1, 4, 6, 0, 3, 5];
  for (const [i, index] of order.entries()) {
    const remove = buttons()[i + 1];
    expect(remove.textContent).toContain('移除失效收藏');
    remove.click();
    expect(read()).toEqual(original.filter((_, j) => j !== index));
    expect(ids()).toEqual(['1']);
    counts(1, 5);
    undo().click();
    expect(read()).toEqual(original);
    counts(1, 6);
  }
});

it('[V013] 直接打开仅两条失效记录，最后一条移除后才显示空态，仍可撤销', async () => {
  await openPage([null, record('404', 20)]);
  counts(0, 2);
  expect(buttons()).toHaveLength(2);
  expect(one('[data-favorite-unavailable]').textContent).toContain('#404');
  expect(undo()).toBeNull();
  expect(content()).not.toContain('还没有收藏的比赛');
  expect(all('#app a')).toHaveLength(0);
  buttons()[0].click();
  counts(0, 1);
  expect(read()).toEqual([null]);
  buttons()[0].focus();
  buttons()[0].click();
  expect(read()).toEqual([]);
  expect(content()).toContain('还没有收藏的比赛');
  expect(document.activeElement).toBe(undo());
  undo().click();
  counts(0, 1);
  expect(read()).toEqual([null]);
});

it('辨认历史文本和可用时间，超出日期范围的时间不生成错误日期', async () => {
  await openPage(['<b>旧记录</b>', record('gone', Number.MAX_SAFE_INTEGER), { savedAt: 0 },
    { matchId: 'lost' }, { note: { reason: '历史' } }]);
  counts(0, 5);
  expect(content()).toContain('<b>旧记录</b>');
  expect(one('article b')).toBeNull();
  expect(content()).toContain('#gone');
  expect(content()).toContain('#lost');
  expect(content()).toContain('1970');
  expect(content()).not.toMatch(/matchId|savedAt|Invalid Date|NaN/);
});

it('取消最后一场后保留异常条目及原撤销期限', async () => {
  const { clock, render } = await openPage([a, null]);
  buttons()[0].click();
  counts(0, 1);
  expect(content()).not.toContain('还没有收藏的比赛');
  clock.now = 4999;
  await render();
  expect(controller.getSnapshot().undo.deadline).toBe(5000);
  undo().click();
  counts(1, 1);
  expect(read()).toEqual([a, null]);
});

it('赛事请求未完成和失败时不判失效，重试成功后重新关联', async () => {
  let finish;
  const options = { pending: true, request: () => new Promise(resolve => { finish = resolve; }) };
  const { writes } = await openPage([a, null], options);
  expect(content()).toContain('正在读取收藏');
  expect(content()).not.toContain('失效记录');
  finish({ ok: false });
  await settled();
  expect(content()).toContain(zh['follow.loadError']);
  expect(content()).not.toMatch(/失效记录|还没有收藏|有效收藏/);
  expect(buttons()).toHaveLength(0);
  expect(read()).toEqual([a, null]);
  options.request = null;
  retry();
  await settled();
  counts(1, 1);
  expect(ids()).toEqual(['1']);
  expect(writes).not.toHaveBeenCalled();
});

it.each([
  ['[V025]', '{'],
  ['[V026]', '{"version":2,"records":[]}'],
  ['顶层结构错误', '{"version":1,"records":{}}'],
])('%s 读取与显式重试均保留无法识别的原文', async (_, raw) => {
  const { reads, writes } = await openPage(raw);
  for (let count = 1; count <= 2; count++) {
    if (count === 2) retry();
    expect(one('[role="alert"]').textContent).toContain(zh['favorites.invalidData']);
    expect(content()).toContain('暂时无法读取收藏');
    expect(content()).toContain(zh['favorites.paused']);
    expect(content()).not.toMatch(/有效收藏|失效记录|还没有收藏/);
    expect(buttons()).toHaveLength(0);
    expect(reads.mock.calls.filter(([k]) => k === key)).toHaveLength(count);
  }
  expect(localStorage.getItem(key)).toBe(raw);
  expect(writes).not.toHaveBeenCalled();
});

it('[V030] 读取被拒绝时暂停，重试恢复后读回期间新增记录', async () => {
  const options = { deny: true };
  const { seed, writes } = await openPage([a], options);
  retry();
  expect(content()).toContain(zh['favorites.permissionDenied']);
  expect(content()).not.toMatch(/还没有收藏|有效收藏|失效记录/);
  expect(one('a').hash).toBe('#/schedule');
  options.deny = false;
  seed([a, c]);
  retry();
  expect(ids()).toEqual(['3', '1']);
  expect(one('[role="alert"]')).toBeNull();
  expect(buttons()[0].disabled).toBe(false);
  expect(writes).not.toHaveBeenCalled();
  expect(localStorage.getItem('wc2026-theme')).toBe('dark');
});

it('[V031] 取消写入配额不足，保留原位置和星形，重试只修改原目标，详情返回后仍一致', async () => {
  const options = { failure: 'QuotaExceededError' };
  const { seed, writes, render } = await openPage([a, b], options);
  one('[data-favorite-sort="date"]').click();
  buttons()[0].click();
  for (let i = 0; i < 2; i++) {
    if (i) retry();
    expect(ids()).toEqual(['1','2']);
    counts(2, 0);
    expect(read()).toEqual([a, b]);
    expect(buttons().every(el => el.disabled && el.getAttribute('aria-pressed') === 'true')).toBe(true);
    expect(buttons()[0].textContent).toContain('★');
    expect(one('a[href="#/match/1"]')).not.toBeNull();
    expect(content()).toContain(zh['favorites.removeFailed']);
    expect(content()).toContain(zh['favorites.storageFull']);
    expect(content()).toContain(zh['favorites.paused']);
    expect(content()).not.toContain('已取消收藏');
    expect(undo()).toBeNull();
  }
  seed([a, b, c]);
  options.failure = null;
  retry();
  expect(writes).toHaveBeenCalledTimes(3);
  expect(read()).toEqual([b, c]);
  expect(ids()).toEqual(['3','2']);
  expect(content()).toContain('已取消收藏');
  expect(buttons()[0].disabled).toBe(false);
  expect(localStorage.getItem('wc2026-theme')).toBe('dark');
  location.hash = '#/match/3';
  await render();
  expect(one('.match-detail-page').dataset.copyMatchRoute).toBe('#/match/3');
  expect(all('.team-full').map(el => el.textContent)).toEqual(['甲队','乙队']);
  location.hash = '#/favorites';
  await render();
  expect(ids()).toEqual(['3','2']);
  expect(read()).toEqual([b, c]);
});

it('[V032] 取消失败后同标识已换时间，重试不覆盖新记录', async () => {
  const options = { failure: 'SecurityError' };
  const { seed, writes } = await openPage([a,b], options);
  buttons()[0].click();
  expect(content()).toContain(zh['favorites.permissionDenied']);
  options.failure = null;
  seed([a, record('2', 0), c]);
  retry();
  expect(writes).toHaveBeenCalledTimes(1);
  expect(content()).toContain(zh['favorites.conflict']);
  expect(ids()).toEqual(['3','1','2']);
  expect(read()).toEqual([a, record('2', 0), c]);
  expect(undo()).toBeNull();
});

it.each([[4999,false], [4999,true], [5000,false], [5000,true]])(
  '[V032] 撤销重试时刻 %i 毫秒，目标变化 %s，分别核对到期、冲突和恢复',
  async (time, changed) => {
    const options = {};
    const { seed, writes, clock } = await openPage([a,b], options);
    buttons()[0].click();
    options.failure = 'QuotaExceededError';
    undo().click();
    expect(read()).toEqual([a]);
    expect(content()).toContain(zh['favorites.undoFailed']);
    expect(content()).not.toContain('已恢复收藏');
    expect(undo().disabled).toBe(true);
    expect(controller.getSnapshot().undo.deadline).toBe(5000);
    const current = changed ? [a,record('2', 99),c] : [a,c];
    seed(current);
    options.failure = null;
    clock.now = time;
    retry();
    const restored = !changed && time < 5000;
    expect(writes).toHaveBeenCalledTimes(restored ? 3 : 2);
    expect(read()).toEqual(restored ? [a,b,c] : current);
    expect(ids()).toEqual(changed ? ['2','3','1'] : restored ? ['3','2','1'] : ['3','1']);
    expect(content()).toContain(zh[time >= 5000 ? 'favorites.undoExpired'
      : changed ? 'favorites.conflict' : 'favorites.restored']);
    expect(undo()).toBeNull();
    expect(one('[role="alert"]')).toBeNull();
  });

it('收藏新增失败时显示通用原因，跨入口重试保留其他记录', async () => {
  const options = { failure: 'UnknownError' };
  const { seed } = await openPage([b], options);
  controller.add('1');
  expect(content()).toContain(zh['favorites.addFailed']);
  expect(content()).toContain(zh['favorites.unknownReason']);
  expect(content()).not.toContain('已加入收藏');
  seed([b,c]);
  options.failure = null;
  retry();
  expect(read()).toEqual([b,c,record('1',100)]);
  expect(content()).toContain('已加入收藏');
});

it('拒绝歧义标识、错误队伍、无效日期和无法打开的详情，保留可用比赛', async () => {
  const raw = [a,b,c,record('03', 1),record('4', 1),record('5', 1),record('6', 1),
    record('7', 1),record('8', 1),record('9', 1),record('11', 1),record('12', 1),
    record('13', 1),record('-1', 1),record('14', 1),record('15', 1)];
  const data = [match(1), match(2), match(2), match('3'), match(4, '2026-02-30'),
    { ...match(5), away: null }, { ...match(6), home: { code: 'constructor' } },
    { ...match(7), away: { code: 'AAA' } }, { ...match(8), goals: [null] },
    { ...match(9), cards: {} }, { ...match(11), home: { code: ['AAA'] } },
    { ...match(12), away: { code: 'XXX', name: 'undefined' } },
    { ...match(13), home: { code: 'ZZZ', nameZh: 'null' } }, match(-1),
    { ...match(14), stage: '<b>final</b>' }, { ...match(15), away: { code: 'CCC' } }];
  const before = structuredClone(data);
  await openPage(raw, { matches: data });
  expect(ids()).toEqual(['1']);
  counts(1, 15);
  expect(all('#app a').map(el => el.hash)).toEqual(['#/match/1']);
  expect(one('[data-favorite-unavailable] a')).toBeNull();
  expect(content()).not.toContain('undefined');
  expect(data).toEqual(before);
  expect(read()).toEqual(raw);
});

it('损坏的收藏字段逐条隔离，合规的时间零值和缺日期仍可用', async () => {
  const raw = [record('1',0), record('2',-1), record('3',0.5), record(1,0), record(' ',4),
    record('1',true), record('1','5'), record('constructor',2), {}, false];
  await openPage(raw, { matches: [match(1, null), match(2, ''), match(3)] });
  counts(1, 9);
  expect(ids()).toEqual(['1']);
  expect(one('[data-favorite-id]').textContent).toContain('日期待定');
  expect(read()).toEqual(raw);
});

it('[V010] 从实际排序控件逐条检查同日、同时间、缺日期、失效记录与详情地址', async () => {
  const games = [match(2, '2026-07-02'), match(10, '2026-07-02'), match(3, '2026-07-02'),
    match(4, '2026-07-03'), match(6, ''), match(5, null)];
  const raw = [record('2',20), record('10',20), record('3',30), record('4',10), record('6',40),
    record('5',40), record('z',50), record('a',50), record('2',70), record('2',20),
    null, null, {savedAt:50}, {matchId:'b'}];
  await openPage(raw, { matches: games });
  const order = () => buttons().map(button => Number(button.dataset.favoriteRemove));
  expect(order()).toEqual([5,4,2,1,0,3,8,7,6,12,9,13,10,11]);
  one('[data-favorite-sort="date"]').focus();
  document.activeElement.click();
  expect(document.activeElement.dataset.favoriteSort).toBe('date');
  expect(order()).toEqual([3,2,1,0,5,4,8,7,6,12,9,13,10,11]);
  expect(all('#app a').map(link => link.hash)).toEqual([
    '#/match/4', '#/match/3', '#/match/10', '#/match/2', '#/match/5', '#/match/6',
  ]);
  expect(all('time').map(el => el.textContent)).toEqual(['2026-07-03','2026-07-02','2026-07-02','2026-07-02']);
  expect(content().match(/日期待定/g)).toHaveLength(2);
  expect(read()).toEqual(raw);
});

it('离开时丢弃迟到的快照，不能覆盖新页面或重新绑定旧操作', async () => {
  let finish;
  const options = { pending: true, request: () => new Promise(resolve => { finish = resolve; }) };
  const { render, writes } = await openPage([a], options);
  location.hash = '#/other';
  await render();
  finish({ ok: true, json: async () => matches });
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(content()).toContain('404');
  expect(controller.getSnapshot().status).toBe('loading');
  expect(writes).not.toHaveBeenCalled();
});

it('换语言后仍能重试读取，保存期间读取被拒绝则禁止写入和撤销', async () => {
  const options = {};
  const { writes, setLang, render } = await openPage([a,b], options);
  buttons()[0].click();
  options.deny = true;
  buttons()[0].click();
  expect(undo().disabled).toBe(true);
  expect(content()).not.toMatch(/有效收藏|还没有收藏/);
  await setLang('en');
  await render();
  expect(content()).toContain(en['favorites.readFailed']);
  expect(content()).toContain(en['favorites.permissionDenied']);
  expect(one('[data-favorite-retry]').textContent).toBe('Retry');
  options.deny = false;
  retry();
  expect(ids()).toEqual(['1']);
  expect(undo().disabled).toBe(false);
  expect(writes.mock.calls.filter(([k]) => k === key)).toHaveLength(1);
});
