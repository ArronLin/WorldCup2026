// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import zh from '../public/i18n/zh.json';
import en from '../public/i18n/en.json';

const key = 'worldcup2026.matchFavorites';
const other = { matchId: '2', savedAt: 42, note: '原值' };
const teams = {
  ARG: { code: 'ARG', name: { zh: '甲队', en: 'Alpha' } },
  BRA: { code: 'BRA', name: { zh: '乙队', en: 'Beta' } },
};
const game = {
  id: 1, stage: 'group', group: 'A', date: '2026-06-12', status: 'finished',
  home: { code: 'ARG' }, away: { code: 'BRA' }, homeScore: 3, awayScore: 1,
};
const future = { ...game, id: 2, stage: 'final', status: 'scheduled', homeScore: null, awayScore: null };
const records = () => JSON.parse(localStorage.getItem(key)).records;
const find = selector => document.querySelector(selector);
const button = (id = 1, root = document) => root.querySelector(`[data-favorite-match="${id}"]`);
const starText = star => star instanceof HTMLInputElement ? star.value : star.textContent;
let router, favorites, stopFollowing, setLang, data;

beforeEach(async () => {
  vi.resetModules();
  document.body.innerHTML = '<main id="app"></main>';
  localStorage.setItem(key, JSON.stringify({ version: 1, records: [other] }));
  data = { '/data/teams.json': structuredClone(teams), '/data/matches.json': [game, future],
    'i18n/zh.json': zh, 'i18n/en.json': en };
  vi.stubGlobal('fetch', vi.fn(async url => ({ ok: Object.hasOwn(data, url), json: async () => data[url] })));
  vi.stubGlobal('scrollTo', vi.fn());
  ({ setLang } = await import('../src/i18n.js'));
  await setLang('zh');
  router = await import('../src/router.js');
  favorites = (await import('../src/features/match-favorites/controller.js')).favoritesController;
  router.addRoute(/^\/schedule$/, (await import('../src/views/schedule.js')).default);
  router.addRoute(/^\/exciting-matches$/, (await import('../src/views/exciting-matches.js')).default);
  router.addRoute(/^\/match\/(\d+)\/?$/, (await import('../src/views/match-detail.js')).default);
  router.addRoute(/^\/other$/, () => '<p>其他页面</p>');
  stopFollowing = (await import('../src/features/follow-teams/controller.js')).initFollowTeams();
});

async function open(hash) {
  history.replaceState(null, '', hash);
  expect((await router.handleRoute()).committed).toBe(true);
  await vi.waitFor(() => expect(find('[data-favorite-match]:not([aria-label])')).toBeNull());
}

afterEach(async () => {
  stopFollowing();
  favorites.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function check(star, pressed) {
  expect(star).toBeInstanceOf(star?.closest('.exciting-matches-page') ? HTMLInputElement : HTMLButtonElement);
  expect(star.type).toBe('button');
  expect(star.disabled).toBe(false);
  expect(star.closest('a,[data-route],[role="link"]')).toBeNull();
  expect(starText(star).trim()).toBe(pressed ? '★ 已收藏' : '☆ 收藏');
  expect(star.getAttribute('aria-pressed')).toBe(String(pressed));
  expect(star.getAttribute('aria-label')).toContain(pressed ? '取消收藏' : '收藏比赛');
  expect(star.getAttribute('aria-label')).toContain('甲队');
  expect(star.getAttribute('aria-label')).toContain('乙队');
}

it('[V004] 赛程重新筛选、两个比赛榜及两个详情地址共用规范标识，取消不影响其他收藏', async () => {
  await open('#/schedule');
  check(button(), false);
  button().click();
  check(button(), true);
  const saved = records();
  expect(saved).toEqual([other, { matchId: '1', savedAt: expect.any(Number) }]);
  find('[data-filter="final"]').click();
  await vi.waitFor(() => expect(button()).toBeNull());
  check(button(2), true);
  find('[data-filter="group"]').click();
  await vi.waitFor(() => check(button(), true));
  await open('#/exciting-matches');
  for (const board of ['matchesByGoals', 'matchesByMargin']) {
    find('[data-exciting-board="' + board + '"]').click();
    check(button(1, find('[role="tabpanel"]:not([hidden])')), true);
  }
  for (const route of ['#/match/1', '#/match/01/']) {
    await open(route);
    check(button(), true);
    expect([...document.querySelectorAll('.team-full')].map(el => el.textContent)).toEqual(['甲队', '乙队']);
    expect(records()).toEqual(saved);
    expect(records().map(item => item.matchId)).toEqual(['2', '1']);
  }
  button().click();
  expect(location.hash).toBe('#/match/01/');
  expect(records()).toEqual([other]);
  check(button(), false);
  await open('#/schedule');
  expect(find('[data-filter="group"]').getAttribute('aria-pressed')).toBe('true');
  check(button(), false);
});

it.each([
  ['赛程', '#/schedule', null],
  ['进球榜', '#/exciting-matches', 'matchesByGoals'],
  ['比分差榜', '#/exciting-matches', 'matchesByMargin'],
  ['详情', '#/match/1', null],
])('[V007] %s 连续操作、重复添加和撤销以实际保存为准', async (_, hash, board) => {
  await open(hash);
  if (board) find('[data-exciting-board="' + board + '"]').click();
  const star = button(1, board ? find('[role="tabpanel"]:not([hidden])') : document);
  check(star, false);
  star.focus();
  window.scrollTo.mockClear();
  star.click();
  const saved = records();
  expect(saved.map(entry => entry.matchId)).toEqual(['2', '1']);
  favorites.add('1');
  expect(records()).toEqual(saved);
  for (const copy of document.querySelectorAll('[data-favorite-match="1"]')) check(copy, true);
  star.click();
  check(star, false);
  expect(records()).toEqual([other]);
  expect(find('[data-favorite-status]').textContent).toContain('已取消收藏');
  expect(document.activeElement).toBe(star);
  find('[data-favorite-undo]').click();
  check(star, true);
  expect(records()).toEqual(saved);
  expect(location.hash).toBe(hash);
  expect(window.scrollTo).not.toHaveBeenCalled();
  if (board) {
    expect(find('[role="tabpanel"]:not([hidden])').contains(star)).toBe(true);
    for (const teamBoard of ['teamsByGoals', 'teamsByGoalsConceded']) {
      const panel = find('#exciting-panel-' + teamBoard);
      expect(panel.querySelector('a[href="#/team/ARG"]')).not.toBeNull();
      expect(panel.querySelector('[data-favorite-match]')).toBeNull();
    }
  }
});

it('未开赛也能取消和重新收藏，离开时解除更新和点击监听', async () => {
  await open('#/schedule');
  const old = button(2);
  check(old, true);
  old.click();
  expect(records()).toEqual([]);
  old.click();
  expect(records()).toEqual([{ matchId: '2', savedAt: expect.any(Number) }]);
  await open('#/other');
  old.click();
  expect(records()).toHaveLength(1);
  favorites.remove(favorites.getSnapshot().entries[0].key);
  expect(records()).toEqual([]);
  check(old, true);
});

it.each(['#/schedule', '#/exciting-matches', '#/match/01/'])('%s 保存失败保留原状态，重试后恢复，读取失败不显示空心星', async hash => {
  await open(hash);
  const star = button();
  const status = find('[data-favorite-status]');
  expect(status.getAttribute('role')).toBe('status');
  const fail = () => { throw new DOMException('full', 'QuotaExceededError'); };
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(fail);
  star.click();
  expect(star.disabled).toBe(true);
  expect(star.getAttribute('aria-pressed')).toBe('false');
  expect(starText(star)).toContain('☆ 收藏');
  expect(records()).toEqual([other]);
  expect(status.textContent).toContain(zh['favorites.addFailed']);
  expect(status.textContent).toContain(zh['favorites.storageFull']);
  expect(status.textContent).not.toContain(zh['favorites.added']);
  find('[data-favorite-retry]').click();
  check(star, true);
  const saved = records();
  write.mockImplementationOnce(fail);
  star.click();
  expect(star.disabled).toBe(true);
  expect(star.getAttribute('aria-pressed')).toBe('true');
  expect(starText(star)).toContain('★ 已收藏');
  expect(status.textContent).toContain(zh['favorites.removeFailed']);
  expect(records()).toEqual(saved);
  find('[data-favorite-retry]').click();
  expect(records()).toEqual([other]);
  write.mockImplementationOnce(fail);
  find('[data-favorite-undo]').click();
  expect(status.textContent).toContain(zh['favorites.undoFailed']);
  expect(status.textContent).not.toContain(zh['favorites.restored']);
  find('[data-favorite-retry]').click();
  expect(records()).toEqual(saved);
  vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => { throw new DOMException('', 'SecurityError'); });
  star.click();
  expect(star.disabled).toBe(true);
  expect(star.hasAttribute('aria-pressed')).toBe(false);
  expect(starText(star)).toBe(zh['favorites.unknown']);
  expect(status.textContent).toContain(zh['favorites.permissionDenied']);
  expect(status.textContent).toContain(zh['favorites.paused']);
  expect(records()).toEqual(saved);
  find('[data-favorite-retry]').click();
  check(star, true);
  expect(location.hash).toBe(hash);
});

it('首次读取损坏时保留原文，语言切换后按真实数据重试', async () => {
  localStorage.setItem(key, 'broken');
  await open('#/match/1');
  expect(button().disabled).toBe(true);
  expect(find('[data-favorite-status]').textContent).toContain(zh['favorites.invalidData']);
  expect(localStorage.getItem(key)).toBe('broken');
  await setLang('en');
  await open('#/match/1');
  expect(button().textContent).toBe(en['favorites.unknown']);
  expect(find('[data-favorite-retry]').textContent).toBe('Retry');
  localStorage.removeItem(key);
  find('[data-favorite-retry]').click();
  expect(button().getAttribute('aria-label')).toContain('Favorite Alpha vs Beta');
  button().click();
  expect(button().textContent).toBe('★ Favorited');
  expect(button().getAttribute('aria-label')).toContain('Remove Alpha vs Beta');
});

it('混合快照忽略无效邻项，缺日期和特殊字符不改变目标身份', async () => {
  data['/data/matches.json'] = [null, { ...game, id: '0' }, { ...game, id: 0, home: null },
    { ...game, date: undefined }, { ...game, id: 1.5 }, future];
  data['/data/teams.json'].ARG.name.zh = '甲" <i> & $&';
  data['/data/teams.json'].BRA.name = null;
  await open('#/exciting-matches');
  const row = find('[role="tabpanel"] li');
  expect(button(1, row).getAttribute('aria-label')).toContain('甲" <i> & $& vs BRA');
  expect(row.querySelector('i')).toBeNull();
  button(1, row).click();
  await open(row.querySelector('a[href^="#/match/"]').hash);
  expect(find('.match-detail-team .team-full').textContent).toBe('甲" <i> & $&');
  expect(button().getAttribute('aria-pressed')).toBe('true');
  expect(button().getAttribute('aria-label')).toContain('甲" <i> & $& vs BRA');
  expect([...document.querySelectorAll('.adjacent-match-link')].map(a => a.hash)).toEqual(['#/match/2']);
  await open('#/match/999');
  expect(button()).toBeNull();
  expect(find('a.back-link').hash).toBe('#/schedule');
});

it('不可路由的比赛不生成收藏操作，队名缺失时使用球队代码并安全显示文字', async () => {
  data['/data/matches.json'] = [game, { ...future, id: -1 }, { ...future, id: Number.MAX_SAFE_INTEGER + 1 }];
  data['/data/teams.json'].ARG.name.zh = '<i>甲</i>';
  data['/data/teams.json'].BRA.name = '   ';
  await open('#/schedule');
  expect(document.querySelectorAll('[data-favorite-match]')).toHaveLength(1);
  expect(button().getAttribute('aria-label')).toContain('<i>甲</i> vs BRA');
  expect([...document.querySelectorAll('.match-card[data-route="/match/1"] .match-team-name')].map(n => n.textContent))
    .toEqual(['<i>甲</i>', 'BRA']);
  await open('#/match/1');
  expect([...document.querySelectorAll('.team-full')].map(n => n.textContent)).toEqual(['<i>甲</i>', 'BRA']);
  expect(button().getAttribute('aria-label')).toContain('<i>甲</i> vs BRA');
});

it.each([true, false])('旧请求晚于新页面完成时不替换按钮或可操作的比赛集合，旧请求成功为 %s', async success => {
  let release;
  data['/data/matches.json'] = new Promise((resolve, reject) => {
    release = () => success ? resolve([future]) : reject(new Error('旧响应损坏'));
  });
  history.replaceState(null, '', '#/exciting-matches');
  const pending = router.handleRoute();
  const { clearDataCache } = await import('../src/store.js');
  clearDataCache();
  data['/data/matches.json'] = [game, future];
  await open('#/schedule');
  release();
  expect((await pending).committed).toBe(false);
  button().click();
  check(button(), true);
  expect(records().map(item => item.matchId)).toEqual(['2', '1']);
});

it('赛程星形点击、回车和空格独立于原卡片跳转，原卡片仍可进入真实详情', async () => {
  history.replaceState(null, '', '#/schedule');
  router.initRouter();
  await vi.waitFor(() => check(button(), false));
  const star = button();
  star.focus();
  for (const key of ['Enter', ' ']) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    expect(star.dispatchEvent(event)).toBe(true);
    star.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    // jsdom 不执行原生按钮的键盘默认动作，在确认未被路由拦截后补发浏览器点击。
    star.click();
    check(star, key === 'Enter');
    expect(location.hash).toBe('#/schedule');
  }
  find('.match-card[data-route="/match/1"]').click();
  await vi.waitFor(() => expect(find('.match-detail-page .team-full')?.textContent).toBe('甲队'));
  expect(location.hash).toBe('#/match/1');
  check(button(), false);
});
