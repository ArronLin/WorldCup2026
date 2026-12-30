// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createFavoritesController, favoritesController } from '../src/features/match-favorites/controller.js';
import games from '../public/data/matches.json';
import teams from '../public/data/teams.json';
import zh from '../public/i18n/zh.json';
import en from '../public/i18n/en.json';

const key = 'worldcup2026.matchFavorites';
const matches = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
const a = { matchId: '1', savedAt: 10 };
const b = { matchId: '2', savedAt: 20 };
const c = { matchId: '3', savedAt: 30 };
const encode = records => JSON.stringify({ version: 1, records });

function fixture(records) {
  const values = new Map([['wc2026-lang', 'zh'], ['wc2026-theme', 'dark'], ['wc2026-followed-teams', 'other']]);
  if (records) values.set(key, encode(records));
  const medium = {
    getItem: vi.fn(k => values.get(k) ?? null),
    setItem: vi.fn((k, v) => values.set(k, v)),
  };
  const clock = { time: 0, date: 100, timers: [] };
  const create = () => createFavoritesController({
    getStorage: () => medium, now: () => clock.time, timestamp: () => clock.date,
    schedule: (callback, ms) => clock.timers.push({ callback, ms }),
    cancel: vi.fn(),
  });
  const controller = create();
  return { controller, create, values, medium, clock, read: () => JSON.parse(values.get(key)).records };
}

it('延迟读取一次，缺键时不写入，赛事加载后再判断失效', () => {
  const { controller, medium, create, values } = fixture();
  expect(controller.getSnapshot()).toMatchObject({ status: 'loading', entries: null });
  expect(medium.getItem).not.toHaveBeenCalled();
  expect(controller.initialize(matches)).toMatchObject({ status: 'ready', entries: [] });
  controller.initialize(matches);
  expect(medium.getItem).toHaveBeenCalledExactlyOnceWith(key);
  values.set(key, encode([a, null]));
  const second = create();
  expect(second.initialize(null).entries.map(e => e.valid)).toEqual([null, null]);
  expect(second.initialize(matches).entries.map(e => e.valid)).toEqual([true, false]);
  expect(medium.setItem).not.toHaveBeenCalled();
});

it.each(['{', '{"version":2,"records":[]}', '{"version":1}'])('集合损坏时暂停，不覆盖原文，显式重读恢复 %s', text => {
  const { controller, values, medium } = fixture();
  values.set(key, text);
  expect(controller.initialize(matches)).toMatchObject({ status: 'read-error', reason: 'corrupt', entries: null });
  controller.add('1');
  expect(values.get(key)).toBe(text);
  values.set(key, encode([b]));
  expect(controller.retry()).toMatchObject({ status: 'ready', entries: [{ raw: b }] });
  expect(medium.setItem).not.toHaveBeenCalled();
});

const deny = () => { throw new DOMException('private', 'SecurityError'); };
const full = () => { throw new DOMException('private', 'QuotaExceededError'); };

function initialized(records = [a, b]) {
  const f = fixture(records);
  const { controller } = f;
  const initial = controller.initialize(matches);
  const remove = index => controller.remove(controller.getSnapshot().entries[index].key);
  return { ...f, initial, remove };
}

it('仅保存可访问比赛，保留其他设置和新增记录，订阅者只看到已写入的结果', () => {
  const { initial, controller, medium, values, create, clock } = initialized([a]);
  initial.entries[0].raw.savedAt = 500;
  values.set(key, encode([a, c]));
  const seen = [];
  const unsubscribe = controller.subscribe(state => seen.push([state.feedback, values.get(key)]));
  const result = controller.add('2');
  const saved = { matchId: '2', savedAt: 100 };
  expect(result.feedback).toBe('added');
  expect(medium.getItem).toHaveBeenCalledTimes(2);
  expect(medium.getItem.mock.invocationCallOrder.at(-1)).toBeLessThan(medium.setItem.mock.invocationCallOrder[0]);
  expect(medium.setItem).toHaveBeenCalledExactlyOnceWith(key, encode([a, c, saved]));
  expect(seen).toEqual([['added', encode([a, c, saved])]]);
  unsubscribe();
  clock.date = 200;
  expect(controller.add('2').feedback).toBe('unchanged');
  expect(medium.setItem).toHaveBeenCalledOnce();
  expect(create().initialize(matches).entries.map(e => e.raw)).toEqual([a, c, saved]);
  expect([...values].filter(([k]) => k !== key)).toEqual([
    ['wc2026-lang', 'zh'], ['wc2026-theme', 'dark'], ['wc2026-followed-teams', 'other'],
  ]);
  controller.add('4');
  expect(seen).toHaveLength(1);
});

it.each([
  ['空集合', [], [0]],
  ['含历史重复项', [a], [0, 1]],
])('过期重复索引不影响新增收藏，重复添加后保留首次时间和历史身份（%s）', (_, records, duplicateIndexes) => {
  const { controller, values, create, medium, clock, read } = fixture();
  values.set(key, JSON.stringify({ version: 1, records, duplicateIndexes }));
  const initial = controller.initialize(games);
  const saved = { matchId: '1', savedAt: clock.date };
  const added = controller.add('1');
  expect(added.entries.at(-1)).toMatchObject({ raw: saved, valid: true, duplicate: false });
  clock.date = 200;
  expect(controller.add('1').feedback).toBe('unchanged');
  expect(medium.setItem).toHaveBeenCalledOnce();
  expect(read()).toEqual([...records, saved]);
  const { entries } = create().initialize(games);
  expect(entries.filter(entry => entry.valid).map(entry => entry.raw)).toEqual([saved]);
  expect(entries.slice(0, -1)).toEqual(initial.entries);
});

it('拒绝空白、别名、错误类型、未知标识和非法新时间，快照未就绪时不修改', () => {
  const { controller, medium, clock, initial } = initialized();
  for (const id of [undefined, '', ' ', '03', '3 ', 3, [], '5']) {
    expect(controller.add(id).feedback).toBe('invalid');
  }
  for (const value of [-1, 2 ** 53, 1.1]) {
    clock.date = value;
    expect(controller.add('3').feedback).toBe('invalid');
  }
  controller.initialize(null);
  expect(controller.remove(initial.entries[0].key).feedback).toBe('invalid');
  expect(medium.setItem).not.toHaveBeenCalled();
});

it('只移除选中的第二个同值异常条目，撤销按原位置恢复，非目标记录保持不变', () => {
  const raw = { matchId: '<bad>', nested: ['<text>', 1] };
  const { remove, controller, read } = initialized([raw, a, raw, b]);
  const removed = remove(2);
  expect(read()).toEqual([raw, a, b]);
  expect(removed.entries.map(e => e.valid)).toEqual([false, true, true]);
  expect(controller.undo(removed.undo.token).feedback).toBe('restored');
  expect(read()).toEqual([raw, a, raw, b]);
});

it('取消最早记录后重复项仍为失效，重新读取不会自动恢复星形，撤销恢复原记录', () => {
  const later = { ...a, savedAt: 90 };
  const { remove, controller, create, read } = initialized([later, a, a]);
  const removed = remove(1);
  expect(read()).toEqual([later, a]);
  expect(create().initialize(matches).entries.map(e => e.valid)).toEqual([false, false]);
  expect(controller.undo(removed.undo.token).entries.map(e => e.valid)).toEqual([false, true, false]);
  expect(read()).toEqual([later, a, a]);
});

it('同值条目数变化或目标已被替换时停止写入，刷新真实集合', () => {
  for (const replacement of [[null, b], [null, null, null, b], [b]]) {
    const { remove, values, medium } = initialized([null, null, b]);
    values.set(key, encode(replacement));
    const snapshot = remove(0);
    expect(snapshot.feedback).toBe('conflict');
    expect(snapshot.entries.map(e => e.raw)).toEqual(replacement);
    expect(medium.setItem).not.toHaveBeenCalled();
  }
});

it('变更前无法重读则暂停，显式重试只重新读取，不重放未确认的操作', () => {
  const { controller, medium, values, remove } = initialized();
  medium.getItem.mockImplementationOnce(deny);
  expect(remove(0)).toMatchObject({ status: 'read-error', entries: null, reason: 'denied' });
  controller.add('3');
  controller.undo(1);
  values.set(key, encode([c]));
  expect(controller.retry()).toMatchObject({ status: 'ready', entries: [{ raw: c }] });
  expect(medium.setItem).not.toHaveBeenCalled();
});

it('取消保存成功后计时，4999 毫秒恢复原时间，刷新不保留撤销机会', () => {
  const { remove, controller, create, clock, read, values, medium } = initialized([a]);
  medium.setItem.mockImplementationOnce((k, v) => { clock.time = 30; values.set(k, v); });
  const state = remove(0);
  expect(state).toMatchObject({ entries: [], feedback: 'removed', undo: { deadline: 5030 } });
  expect(values.get(key)).toBe(encode([]));
  expect(create().initialize(matches)).toMatchObject({ entries: [], undo: null });
  clock.time = 5029;
  expect(controller.undo(state.undo.token)).toMatchObject({ feedback: 'restored', undo: null });
  expect(read()).toEqual([a]);
  controller.undo(state.undo.token);
  expect(medium.setItem).toHaveBeenCalledTimes(2);
});

it('收藏页移除无法关联的重复记录，切到另一场详情后 4999 毫秒仍可原样撤销', async () => {
  const first = { matchId: '46', savedAt: 10 };
  const later = { matchId: '46', savedAt: 90 };
  const original = encode([first, later, a]);
  const data = {
    'i18n/zh.json': zh, '/data/teams.json': teams,
    '/data/matches.json': games.map(game => game.id === 46 ? { ...game, date: '2026-02-30' } : game),
  };
  localStorage.setItem(key, original);
  document.body.innerHTML = '<main id="app"></main>';
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', async url => ({ ok: true, json: async () => data[url] }));
  try {
    const { setLang } = await import('../src/i18n.js');
    await setLang('zh');
    const { addRoute, handleRoute } = await import('../src/router.js');
    addRoute(/^\/favorites$/, (await import('../src/views/match-favorites.js')).default);
    addRoute(/^\/match\/(\d+)$/, (await import('../src/views/match-detail.js')).default);
    location.hash = '#/favorites';
    await handleRoute();
    const one = selector => document.querySelector(selector);
    await vi.waitFor(() => expect(document.querySelectorAll('[data-favorite-unavailable]')).toHaveLength(2));
    const button = one('[data-favorite-unavailable] [data-favorite-remove="1"]');
    expect(button.closest('[data-favorite-unavailable]').textContent).toContain('#46');
    button.click();
    expect(localStorage.getItem(key)).toBe(encode([first, a]));
    expect(favoritesController.getSnapshot().entries[0].valid).toBe(false);
    one('[data-favorite-id="1"] a').click();
    await vi.waitFor(() => expect(location.hash).toBe('#/match/1'));
    await handleRoute();
    await vi.waitFor(() => expect(one('[data-favorite-undo]').hidden).toBe(false));
    expect([...document.querySelectorAll('.team-full')].map(el => el.textContent)).toEqual(['墨西哥', '南非']);
    expect(one('[data-favorite-match="1"]').getAttribute('aria-pressed')).toBe('true');
    expect(favoritesController.getSnapshot().entries[0].valid).toBe(true);
    clock.mockReturnValue(4999);
    one('[data-favorite-undo]').click();
    expect(one('[data-favorite-status]').textContent).toBe(zh['favorites.restored']);
    expect(one('[data-favorite-undo]').hidden).toBe(true);
    expect(localStorage.getItem(key)).toBe(original);
  } finally {
    favoritesController.dispose();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    document.body.replaceChildren();
  }
});

it('带过期索引时详情页点亮星形，切换语言并往返收藏列表后仍选中', async () => {
  vi.resetModules();
  const data = {
    'i18n/zh.json': zh, 'i18n/en.json': en,
    '/data/teams.json': teams, '/data/matches.json': games,
  };
  localStorage.setItem(key, '{"version":1,"records":[],"duplicateIndexes":[0]}');
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', async url => ({ ok: Object.hasOwn(data, url), json: async () => data[url] }));
  const { favoritesController: favorites } = await import('../src/features/match-favorites/controller.js');
  try {
    const { setLang } = await import('../src/i18n.js');
    await setLang('zh');
    const { addRoute, handleRoute } = await import('../src/router.js');
    addRoute(/^\/match\/(\d+)$/, (await import('../src/views/match-detail.js')).default);
    addRoute(/^\/favorites$/, (await import('../src/views/match-favorites.js')).default);
    const star = () => document.querySelector('[data-favorite-match="1"]');
    history.replaceState(null, '', '#/match/1');
    await handleRoute();
    await vi.waitFor(() => expect(star()?.getAttribute('aria-pressed')).toBe('false'));
    star().click();
    expect(star().getAttribute('aria-pressed')).toBe('true');
    await setLang('en');
    history.replaceState(null, '', '#/favorites');
    await handleRoute();
    await vi.waitFor(() => expect(document.querySelectorAll('[data-favorite-id="1"]')).toHaveLength(1));
    history.replaceState(null, '', '#/match/1');
    await handleRoute();
    await vi.waitFor(() => expect(star()?.getAttribute('aria-pressed')).toBe('true'));
    expect(star().textContent).toContain(en['favorites.favorited']);
  } finally {
    favorites.dispose();
    vi.unstubAllGlobals();
    localStorage.clear();
    document.body.replaceChildren();
  }
});

it.each(['9007199254740993', '1e400', '1e-400', '1.0000000000000001'])('[V038] 移除与撤销保留目标和未选历史记录的数值原文 %s', number => {
  const { controller, values, clock, medium, create } = fixture();
  const target = `{"matchId":"unknown","savedAt":70,"data":[${number}]}`;
  const other = `{"note":${number}}`;
  const original = `{"version":1,"records":[${target},${JSON.stringify(a)},${other}]}`;
  values.set(key, original);
  const initial = controller.initialize(matches);
  expect(initial.entries.map(e => e.valid)).toEqual([false, true, false]);
  const removed = controller.remove(initial.entries[0].key);
  expect(removed.feedback).toBe('removed');
  expect(values.get(key)).toBe(`{"version":1,"records":[${JSON.stringify(a)},${other}]}`);
  clock.time = 4999;
  expect(controller.undo(removed.undo.token)).toMatchObject({ feedback: 'restored', undo: null });
  expect(values.get(key)).toBe(original);
  expect(create().initialize(matches).entries).toEqual(initial.entries);
  expect(medium.setItem.mock.calls.map(([k]) => k)).toEqual([key, key]);
});

it('[V038] 版本、收藏时间和重复索引使用等值数值写法时仍能关联并原样恢复记录', () => {
  const { controller, values } = fixture();
  const original = '{"version":1.0,"records":[{"matchId":"1","savedAt":1e1},{"matchId":"1","savedAt":5.0}],"duplicateIndexes":[1.0]}';
  values.set(key, original);
  const { entries } = controller.initialize(matches);
  expect(entries).toMatchObject([
    { savedAt: 10, valid: true, duplicate: false },
    { savedAt: 5, valid: false, duplicate: true },
  ]);
  const removed = controller.remove(entries[1].key);
  expect(controller.undo(removed.undo.token).entries).toEqual(entries);
  expect(values.get(key)).toBe('{"version":1.0,"records":[{"matchId":"1","savedAt":1e1},{"matchId":"1","savedAt":5.0}],"duplicateIndexes":[1]}');
});

it.each([
  ['9007199254740993', '9007199254740992'],
  ['1e-400', '0'],
])('切换赛事集合后若同场记录的持久值确实改变，撤销仍拒绝覆盖 %s → %s', (before, after) => {
  const { controller, values, medium, clock } = fixture();
  const record = number => `{"matchId":"46","savedAt":10,"old":${number}}`;
  values.set(key, `{"version":1,"records":[${record(before)},{"matchId":"46","savedAt":90}]}`);
  const { entries } = controller.initialize(matches);
  const removed = controller.remove(entries[1].key);
  controller.initialize(games);
  const changed = `{"version":1,"records":[${record(after)}]}`;
  values.set(key, changed);
  clock.time = 4999;
  expect(controller.undo(removed.undo.token)).toMatchObject({ feedback: 'conflict', undo: null });
  expect(medium.setItem).toHaveBeenCalledOnce();
  expect(values.get(key)).toBe(changed);
});

it('最后一条有效记录与失效记录分别取消，撤销最后一条失效记录', () => {
  const { remove, controller, read } = initialized([a, null]);
  expect(remove(0).entries.map(e => e.valid)).toEqual([false]);
  const empty = remove(0);
  expect(empty.entries).toEqual([]);
  expect(controller.undo(empty.undo.token).entries.map(e => e.valid)).toEqual([false]);
  expect(read()).toEqual([null]);
});

it('[V020] 重复添加保留旧机会，成功添加另一场比赛终止撤销且不产生新入口', () => {
  const { controller, remove, read, clock } = initialized();
  const observed = [];
  controller.subscribe(state => observed.push(state.undo));
  const removed = remove(0);
  expect(removed.feedback).toBe('removed');
  clock.time = 1000;
  expect(controller.add('2').undo).toEqual(removed.undo);
  expect(controller.add('3')).toMatchObject({ feedback: 'added', undo: null });
  expect(observed[0]).toEqual(removed.undo);
  expect(observed.at(-1)).toBeNull();
  controller.undo(removed.undo.token);
  expect(read()).toEqual([b, { matchId: '3', savedAt: 100 }]);
});

it('[V021] 仅最新取消获得新的 5 秒，旧回调和旧令牌不能清除新机会', () => {
  const { controller, remove, clock, read } = initialized();
  const observed = [];
  controller.subscribe(state => observed.push(state.undo));
  const old = remove(0).undo;
  expect(old).toMatchObject({ deadline: 5000 });
  clock.time = 800;
  const latest = remove(0).undo;
  expect(latest.token).not.toBe(old.token);
  expect(latest.deadline).toBe(5800);
  expect(observed).toEqual([old, latest]);
  clock.time = 5000;
  clock.timers[0].callback();
  expect(controller.undo(old.token).undo).toEqual(latest);
  expect(read()).toEqual([]);
  expect(observed.at(-1)).toEqual(latest);
  clock.time = 5800;
  clock.timers[1].callback();
  expect(observed.at(-1)).toBeNull();
  expect(controller.getSnapshot().undo).toBeNull();
});

it('满 5000 毫秒即使回调延迟也失效，重新添加使用新时间', () => {
  const { controller, remove, clock, read, medium } = initialized();
  const removed = remove(0);
  expect(removed.feedback).toBe('removed');
  clock.time = 5000;
  expect(controller.getSnapshot().undo).toBeNull();
  expect(controller.undo(removed.undo.token)).toMatchObject({ feedback: 'expired', undo: null });
  expect(medium.setItem).toHaveBeenCalledOnce();
  clock.date = 300;
  controller.add('1');
  expect(read()).toEqual([b, { matchId: '1', savedAt: 300 }]);
});

function failedWrite(operation) {
  const f = initialized();
  const { remove, controller, medium, clock, read } = f;
  const previous = remove(0);
  expect(previous.feedback).toBe('removed');
  clock.time = 1200;
  medium.setItem.mockImplementationOnce(full);
  const state = operation === 'add' ? controller.add('3')
    : operation === 'remove' ? remove(0) : controller.undo(previous.undo.token);
  expect(state).toMatchObject({ status: 'write-error', operation, reason: 'quota', feedback: null,
    entries: previous.entries, undo: previous.undo });
  expect(read()).toEqual([b]);
  controller.add('4');
  controller.undo(previous.undo.token);
  controller.initialize(matches);
  expect(medium.setItem).toHaveBeenCalledTimes(2);
  expect(controller.getSnapshot()).toEqual(state);
  return { ...f, previous };
}

it.each(['add', 'remove', 'undo'])('%s 写失败后再次失败仍暂停，重读保留新增条目，成功后独立读回', operation => {
  const { controller, values, create, medium, previous, clock } = failedWrite(operation);
  const other = { matchId: '4', savedAt: 77 };
  values.set(key, encode([b, other]));
  medium.setItem.mockImplementationOnce(deny);
  clock.time = 2000;
  expect(controller.retry()).toMatchObject({ status: 'write-error', reason: 'denied', undo: previous.undo });
  const result = controller.retry();
  expect(result.status).toBe('ready');
  expect(result.feedback).toBe({ add: 'added', remove: 'removed', undo: 'restored' }[operation]);
  expect(medium.getItem.mock.calls).toHaveLength(5);
  expect(medium.setItem).toHaveBeenCalledTimes(4);
  const expected = operation === 'add' ? [b, other, { matchId: '3', savedAt: 100 }]
    : operation === 'remove' ? [other] : [a, b, other];
  expect(create().initialize(matches).entries.map(e => e.raw)).toEqual(expected);
  if (operation === 'remove') expect(result.undo.deadline).toBe(7000);
  else expect(result.undo).toBeNull();
});

it.each(['add', 'remove'])('%s 失败后目标变化，重试停止并要求重新选择', operation => {
  const { controller, medium, values, previous } = failedWrite(operation);
  const changed = operation === 'add' ? [b, c] : [{ ...b, savedAt: 90 }];
  values.set(key, encode(changed));
  const result = controller.retry();
  expect(result).toMatchObject({ status: 'ready', feedback: 'conflict', undo: previous.undo });
  expect(result.entries.map(e => e.raw)).toEqual(changed);
  expect(medium.setItem).toHaveBeenCalledTimes(2);
});

it.each([
  [4999, false, 'restored'], [4999, true, 'conflict'],
  [5000, false, 'expired'], [5000, true, 'expired'],
])('撤销失败后在 %i 毫秒重试，目标变化 %s，结果 %s', (time, changed, feedback) => {
  const { controller, medium, values, clock, read } = failedWrite('undo');
  const current = changed ? [b, { ...a, savedAt: 90 }] : [b];
  values.set(key, encode(current));
  clock.time = time;
  const result = controller.retry();
  expect(result).toMatchObject({ status: 'ready', feedback, undo: null });
  expect(medium.setItem).toHaveBeenCalledTimes(feedback === 'restored' ? 3 : 2);
  expect(read()).toEqual(feedback === 'restored' ? [a, b] : current);
  expect(result.entries.map(e => e.raw)).toEqual(read());
});

it('重试时读权限丢失，重新挂载不重放，下一次显式重试保留原意图和其他比赛', () => {
  const { controller, medium, values, create, read } = failedWrite('remove');
  medium.getItem.mockImplementationOnce(deny);
  expect(controller.retry()).toMatchObject({ status: 'read-error', reason: 'denied', entries: null });
  values.set(key, encode([c, b]));
  expect(controller.initialize(matches).status).toBe('read-error');
  expect(medium.setItem).toHaveBeenCalledTimes(2);
  expect(controller.retry()).toMatchObject({ status: 'ready', operation: null, feedback: 'removed' });
  expect(read()).toEqual([c]);
  expect(create().initialize(matches).entries.map(e => e.raw)).toEqual([c]);
});

it('重试添加时比赛不再可访问，停止写入', () => {
  const { controller, medium } = failedWrite('add');
  controller.initialize([{ id: 2 }]);
  expect(controller.retry()).toMatchObject({ status: 'ready', feedback: 'conflict', operation: null });
  expect(medium.setItem).toHaveBeenCalledTimes(2);
});

it('过期回调不解除写入故障，重试不能恢复过期收藏', () => {
  const { controller, clock, medium } = failedWrite('undo');
  clock.time = 5001;
  clock.timers[0].callback();
  expect(controller.getSnapshot()).toMatchObject({ status: 'write-error', undo: null, feedback: null });
  expect(controller.retry()).toMatchObject({ status: 'ready', feedback: 'expired', operation: null });
  expect(medium.setItem).toHaveBeenCalledTimes(2);
});

it('提前触发的计时器只等待剩余时间，释放控制器后不再通知', () => {
  const { controller, clock, remove } = initialized();
  const listener = vi.fn();
  controller.subscribe(listener);
  const { undo } = remove(0);
  clock.time = 4999;
  clock.timers[0].callback();
  expect(clock.timers.at(-1).ms).toBe(1);
  expect(controller.getSnapshot().undo).toEqual(undo);
  controller.dispose();
  clock.time = 5000;
  clock.timers.at(-1).callback();
  expect(listener).toHaveBeenCalledOnce();
  expect(controller.getSnapshot().undo).toBeNull();
});

it('收藏启用安全原因码时也能处理异常空值', () => {
  const { controller, medium } = fixture();
  medium.getItem.mockImplementationOnce(() => { throw null; });
  expect(controller.initialize(matches)).toMatchObject({ status: 'read-error', reason: 'unknown' });
  expect(controller.retry()).toMatchObject({ status: 'ready', entries: [] });
});

it('默认控制器通过浏览器介质持久化，过滤无效赛事，移除末项后按前一项恢复', () => {
  const { medium, read } = fixture([a]);
  vi.stubGlobal('window', { localStorage: medium });
  const controller = createFavoritesController();
  try {
    controller.initialize([null, {}, { id: '3' }, ...matches.slice(0, 2)]);
    expect(controller.add('3').feedback).toBe('invalid');
    const added = controller.add('2');
    expect(added.entries[1].valid).toBe(true);
    const saved = read();
    const removed = controller.remove(added.entries[1].key);
    expect(removed.entries.map(e => e.raw)).toEqual([a]);
    expect(controller.undo(removed.undo.token).feedback).toBe('restored');
    expect(read()).toEqual(saved);
    expect(controller.retry().feedback).toBe('restored');
  } finally {
    controller.dispose();
    vi.unstubAllGlobals();
  }
});

it('快照缺失和存储故障都不接受新变更，正常到期会清除取消提示', () => {
  const { controller, medium, clock, initial } = initialized();
  controller.initialize(null);
  expect(controller.add('3').feedback).toBe('invalid');
  controller.initialize(matches);
  const { undo } = controller.remove(initial.entries[0].key);
  clock.time = undo.deadline;
  clock.timers[0].callback();
  expect(controller.getSnapshot()).toMatchObject({ undo: null, feedback: null });
  medium.getItem.mockImplementationOnce(deny);
  expect(controller.add('3').status).toBe('read-error');
  expect(controller.remove(initial.entries[1].key).status).toBe('read-error');
  expect(medium.setItem).toHaveBeenCalledOnce();
});
