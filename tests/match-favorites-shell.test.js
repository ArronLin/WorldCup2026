// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { FAVORITES_KEY } from '../src/features/match-favorites/state.js';

vi.mock('../src/features/chat/index.js', () => ({ initChat() {}, refreshChat() {} }));
vi.mock('../src/features/search/index.js', () => ({ initSearch() {}, refreshSearch() {} }));
vi.mock('../src/features/export-logs/collector.js', () => ({ logCollector: { init() {} } }));

const one = s => document.querySelector(s);
const nav = '#navLinks a[href="#/favorites"]';
const remove = '[data-favorite-remove]';
const undo = '#favoriteUndo';
const retry = '#favoriteRetry';
const status = () => one('#favoriteFeedback [role=status]').textContent;
const records = [{ matchId: '1', savedAt: 11 }, { matchId: '2', savedAt: 22 }];
const saved = () => JSON.parse(localStorage.getItem(FAVORITES_KEY)).records;
const settle = async () => { await vi.dynamicImportSettled(); await Promise.resolve(); };
async function route(path, options = {}) {
  history.replaceState(null, '', '#' + path);
  await handleRoute(options);
  await settle();
}

let favorites, handleRoute, setLang;
const listeners = [];
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  for (const target of [document, window]) {
    const add = target.addEventListener.bind(target);
    vi.spyOn(target, 'addEventListener').mockImplementation((...args) => {
      listeners.push(() => target.removeEventListener(...args));
      add(...args);
    });
  }
  ({ favoritesController: favorites } = await import('../src/features/match-favorites/controller.js'));
  ({ handleRoute } = await import('../src/router.js'));
  ({ setLang } = await import('../src/i18n.js'));
  document.body.innerHTML = readFileSync('index.html', 'utf8').split('<body>')[1].split('</body>')[0];
  history.replaceState(null, '', '#/favorites');
  localStorage.setItem('wc2026-lang', 'zh');
  localStorage.setItem(FAVORITES_KEY, JSON.stringify({ version: 1, records }));
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', async url => ({ ok: true, json: async () =>
    JSON.parse(readFileSync('public/' + url.replace(/^\//, ''), 'utf8')) }));
  await import('../src/app.js');
  await settle();
});
afterEach(() => {
  favorites.dispose();
  for (const cleanup of listeners.splice(0)) cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('主导航挂载真实收藏页，重绘恢复导航焦点，公告独立于页面', async () => {
  expect(one(nav)?.textContent).toBe('我的收藏');
  expect(one(nav).classList.contains('active')).toBe(true);
  expect(one('#app').contains(one('#favoriteFeedback'))).toBe(false);
  expect(one('#favoriteFeedback [role=status]').getAttribute('aria-atomic')).toBe('true');
  expect(document.querySelectorAll(remove)).toHaveLength(2);
  await route('/favorites/', { preserveScroll: true, focusKey: 'shell-nav:/favorites' });
  expect(document.activeElement).toBe(one(nav));
});

test('移除后聚焦相邻项，换语言和路由复用原期限，跨页撤销恢复原记录', async () => {
  await route('/favorites');
  one(remove).focus();
  one(remove).click();
  await settle();
  expect(document.activeElement).toBe(one(remove));
  expect(status()).toBe('已取消收藏');
  const deadline = favorites.getSnapshot().undo.deadline;
  const button = one(undo);
  await setLang('en');
  await settle();
  expect(one(nav).textContent).toBe('My Favorites');
  expect(status()).toContain('Removed from favorites');
  await route('/teams');
  expect(one(undo)).toBe(button);
  expect(button.hidden).toBe(false);
  expect(favorites.getSnapshot().undo.deadline).toBe(deadline);
  button.focus();
  button.click();
  await settle();
  expect(saved()).toEqual(records);
  expect(status()).toBe('Favorite restored');
  expect(document.activeElement).toBe(one(nav));
});

test('保存失败聚焦重试，重试成功后可撤销，最后一项移除后到期转向空态链接', async () => {
  await setLang('en');
  await route('/favorites');
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  one(remove).focus();
  one(remove).click();
  await settle();
  expect(status()).toContain('not enough browser storage');
  expect(document.activeElement).toBe(one(retry));
  expect(saved()).toEqual(records);
  write.mockRestore();
  one(retry).click();
  await settle();
  expect(saved()).toEqual(records.slice(0, 1));
  expect(one(undo).hidden).toBe(false);
  one(remove).focus();
  one(remove).click();
  await settle();
  expect(document.activeElement).toBe(one(undo));
  await vi.advanceTimersByTimeAsync(4999);
  expect(one(undo).hidden).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(one(undo).hidden).toBe(true);
  expect(document.activeElement).toBe(one('.follow-empty a'));
  expect(status()).toBe('');
});

test('读取失败暂停操作，显式重试后焦点回到原比赛并可再次收藏', async () => {
  await setLang('en');
  await route('/match/3');
  const star = one('[data-favorite-match]');
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  star.focus();
  star.click();
  await settle();
  expect(status()).toContain('blocks access');
  expect(star.disabled).toBe(true);
  read.mockRestore();
  one(retry).click();
  await settle();
  expect(document.activeElement).toBe(star);
  expect(star.disabled).toBe(false);
  star.click();
  expect(status()).toBe('Added to favorites');
  expect(saved()).toEqual([...records, { matchId: '3', savedAt: expect.any(Number) }]);
});

test('撤销到期重绘不能丢失正在聚焦的详情链接', async () => {
  one(remove).click();
  await settle();
  const link = '[data-favorite-id="1"] a';
  one(link).focus();
  await vi.advanceTimersByTimeAsync(5000);
  expect(document.activeElement).toBe(one(link));
  expect(one(undo).hidden).toBe(true);
});

test('延迟完成的路由不能覆盖收藏页或重复绑定撤销', async () => {
  const { addRoute } = await import('../src/router.js');
  const pending = Promise.withResolvers();
  addRoute(/^\/slow$/, () => pending.promise);
  history.replaceState(null, '', '#/slow');
  const older = handleRoute();
  await route('/favorites');
  one(remove).click();
  await settle();
  pending.resolve('<p>旧页面</p>');
  expect((await older).committed).toBe(false);
  expect(one('.match-favorites-page')).toBeTruthy();
  const write = vi.spyOn(Storage.prototype, 'setItem');
  one(undo).click();
  expect(write).toHaveBeenCalledTimes(1);
  expect(saved()).toEqual(records);
});

test('赛程保留独立日期公告，收藏只通过外壳播报一次', async () => {
  await route('/schedule');
  expect(one('#scheduleDateStatus').getAttribute('role')).toBe('status');
  expect(document.querySelectorAll('.schedule-page [role=status]')).toHaveLength(0);
  const button = one('[data-favorite-match="1"]');
  button.focus();
  button.click();
  await settle();
  expect(status()).toBe('已取消收藏');
  expect(document.activeElement).toBe(button);
});

test('两种比赛榜单均保留球队、球队、详情、收藏的自然键盘顺序', async () => {
  await route('/exciting-matches');
  const cards = document.querySelectorAll('.exciting-matches-page [role=tabpanel] li:first-child:has([data-favorite-match])');
  expect(cards).toHaveLength(2);
  for (const card of cards) {
    const controls = card.querySelectorAll('a, input');
    expect([...controls].map(item => item.tagName)).toEqual(['A', 'A', 'A', 'INPUT']);
    const star = controls[3];
    expect(star.tabIndex).toBe(0);
    expect(star.disabled).toBe(false);
    expect(controls[2].hash).toBe('#/match/' + star.dataset.favoriteMatch);
  }
});
