// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { prepareDom } from './fixtures/follow-dom.js';
import { matches, teams } from './fixtures/follow-teams.js';
import { clearDataCache } from '../src/store.js';
import { handleRoute } from '../src/router.js';
import { setLang } from '../src/i18n.js';

const ranked = { ...matches[0], status: 'finished', homeScore: 3, awayScore: 2 };
let fixtureFetch;

beforeAll(async () => {
  await prepareDom();
  fixtureFetch = fetch.getMockImplementation();
  history.replaceState(null, '', '#/teams');
  await import('../src/app.js');
  await vi.waitFor(() => expect(document.querySelector('#navLinks a')).not.toBeNull());
  await handleRoute();
});

beforeEach(() => {
  clearDataCache();
  fetch.mockImplementation(fixtureFetch);
});

afterAll(() => vi.unstubAllGlobals());

const app = () => document.querySelector('#app');
const response = data => ({ ok: true, json: async () => data });

function serve(data = [ranked], teamData = teams) {
  fetch.mockImplementation(async url => {
    if (url === '/data/matches.json') return response(data);
    if (url === '/data/teams.json') return response(teamData);
    return fixtureFetch(url);
  });
}

function open(path) {
  history.replaceState(null, '', '#' + path);
  return handleRoute();
}

it('[V018] 两个球队榜都用对应球队链接，并以现有词典显示累计值和场次', async () => {
  serve([
    { ...ranked, homeScore: 2, awayScore: 1 },
    { ...ranked, id: 2, homeScore: 1, awayScore: 0 },
  ], { ...teams, ARG: { ...teams.ARG, name: { zh: '阿根廷', en: 'Argentina' } } });
  const entries = key => app().querySelector('#exciting-panel-' + key).querySelectorAll('li');
  try {
    for (const [lang, name, rank, goals, conceded, played] of [
      ['zh', '阿根廷', '第 1 名', '累计进球 3', '累计失球 1', '完赛 2 场'],
      ['en', 'Argentina', 'Rank 1', 'Goals scored: 3', 'Goals conceded: 1', 'Completed matches: 2'],
    ]) {
      await setLang(lang);
      await open('/exciting-matches');
      for (const [key, stat] of [['teamsByGoals', goals], ['teamsByGoalsConceded', conceded]]) {
        const row = entries(key)[0];
        expect(row.querySelector('a')?.getAttribute('href')).toBe('#/team/ARG');
        expect(row.querySelector('a span')?.textContent).toBe(name);
        expect(row.querySelector('img.flag')?.getAttribute('src')).toBe('/assets/flags/ARG.png');
        expect(row.querySelector('[data-rank]').textContent).toBe(rank);
        expect(row.textContent).toContain(stat + ' · ' + played);
      }
    }
  } finally {
    await setLang('zh');
  }
});

it('[V019] 比赛和球队的旗帜加载失败后仍保留名称与对应球队入口', async () => {
  serve();
  await open('/exciting-matches');
  for (const key of ['matchesByGoals', 'teamsByGoals', 'teamsByGoalsConceded']) {
    const image = app().querySelector(`#exciting-panel-${key} img[alt="ARG"]`);
    image.dispatchEvent(new Event('error'));
    expect(image.style.display).toBe('none');
    expect(image.nextElementSibling.style.display).toBe('flex');
    expect(image.closest('a')?.getAttribute('href')).toBe('#/team/ARG');
    expect(image.closest('a')?.querySelector('span').textContent).toBe('ARG');
  }
});

it('[V015] 真实应用注册榜单，默认显示总进球榜', async () => {
  serve();
  await open('/exciting-matches');
  expect(document.querySelector('#navLinks a[href="#/exciting-matches"]')?.textContent).toBe('精彩比赛');
  expect(app().querySelector('[aria-selected="true"]')?.textContent).toBe('进球最多的比赛');
  expect(app().textContent).toContain('赛事数据快照，非实时赛果');
});

it('切换四榜并保留派生值，离开后恢复默认榜单', async () => {
  serve([
    ranked,
    { ...ranked, id: 2, homeScore: 4, awayScore: 0 },
    { ...ranked, id: 3, homeScore: 1, awayScore: 0 },
    { ...ranked, id: 4, homeScore: 1, awayScore: 0, date: undefined },
  ]);
  await open('/exciting-matches');
  app().querySelector('h1').click();
  const tabs = [...app().querySelectorAll('[role=tab]')];
  for (const [tab, text] of [
    [tabs[1], '比分差 4'],
    [tabs[2], '累计进球 9'],
    [tabs[3], '累计失球 2'],
  ]) {
    tab.click();
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(app().querySelector('[role=tabpanel]:not([hidden])').textContent).toContain(text);
  }
  expect(app().querySelectorAll('[role=tabpanel]:not([hidden])')).toHaveLength(1);
  await open('/missing-route');
  await open('/exciting-matches');
  expect(app().querySelector('[aria-selected="true"]').textContent).toBe('进球最多的比赛');
});

it('[V007] 解码后的 NaN 在同一生产入口被排除，保留有效比赛且不改写快照', async () => {
  const invalid = Object.freeze({ ...ranked, id: 2, homeScore: NaN });
  const input = Object.freeze([Object.freeze(ranked), invalid]);
  serve(input);
  await open('/exciting-matches');
  expect(app().textContent).toContain('部分比赛数据不完整，未计入排名');
  expect([...app().querySelectorAll('[role=tabpanel]:not([hidden]) a[href^="#/match/"]')].map(a => a.hash)).toEqual(['#/match/1']);
  expect(invalid.homeScore).toBeNaN();
});

it('[V008] 缺失相邻球队时有效比赛和球队详情仍保留比赛、射手与关注', async () => {
  const valid = { ...ranked, goals: [{ player: 'Test Finisher', team: 'ARG', minute: 30 }] };
  serve([valid, { ...ranked, id: 2, home: undefined }, matches[2]]);
  await open('/match/1');
  expect(app().querySelector('.match-detail-teams')?.textContent).toContain('ARG');
  expect(app().querySelector('.adjacent-match-link')?.hash).toBe('#/match/3');
  await open('/team/ARG');
  expect(app().querySelector('.team-header h2')?.textContent).toBe('ARG');
  expect(app().querySelector('.top-scorers')?.textContent).toContain('Test Finisher');
  expect(app().querySelector('[data-route="/match/1"]')).not.toBeNull();
  expect(app().querySelector('[data-follow-action="toggle"]')).not.toBeNull();
});

it.each([
  ['[V020] 全部排除', [{ ...ranked, away: undefined }], true],
  ['[V024] 成功读取空快照', [], false],
  ['只存在未开赛及进行中比赛', [{ ...ranked, status: 'scheduled' }, { ...ranked, status: 'in_progress' }], false],
])('%s', async (_title, data, excluded) => {
  serve(data);
  await open('/exciting-matches');
  expect(app().textContent).toContain('暂无已结束比赛数据');
  expect(app().textContent.includes('部分比赛数据不完整，未计入排名')).toBe(excluded);
  expect(app().textContent).not.toContain('排行榜暂时无法加载');
  expect(app().querySelector('[role=tabpanel] li')).toBeNull();
});

it.each([
  ['[V021] 比赛顶层错误', {}, teams],
  ['[V022] 球队顶层错误', [ranked], []],
])('%s', async (_title, data, teamData) => {
  serve(data, teamData);
  await open('/exciting-matches');
  expect(app().textContent).toContain('排行榜暂时无法加载');
  expect(app().textContent).not.toContain('暂无已结束比赛数据');
});

it('离开后才返回的快照不能覆盖接下来的路由', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  clearDataCache();
  fetch.mockClear();
  fetch.mockImplementation(url => url === '/data/matches.json' ? pending : fixtureFetch(url));
  const oldRender = open('/exciting-matches');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith('/data/matches.json'));
  await open('/missing-route');
  const committedPage = app().innerHTML;
  release(response([ranked]));
  expect((await oldRender).committed).toBe(false);
  expect(app().innerHTML).toBe(committedPage);
});

const visiblePanel = () => app().querySelector('[role=tabpanel]:not([hidden])');
const visibleIds = () => [...visiblePanel().querySelectorAll('li:not([hidden])')].map(row =>
  (row.querySelector('a[href^="#/match/"]') || row.querySelector('a')).hash);

it.each([
  ['[V024]', 0], ['[V025]', 1], ['[V026]', 9], ['[V027]', 10],
  ['[V028]', 11], ['[V029]', 12],
])('%s 比赛榜的完整身份、显示数量及展开边界（%i 条）', async (_marker, count) => {
  const data = Array.from({ length: count }, (_, index) => ({
    ...ranked, id: index + 1, date: '2026-06-11',
    homeScore: Math.max(1, 10 - index), awayScore: 0,
  }));
  const ids = data.map(match => '#/match/' + match.id);
  serve(data);
  await open('/exciting-matches');
  const tabs = app().querySelectorAll('[role=tab]');
  for (const tab of [tabs[0], tabs[1]]) {
    tab.click();
    expect(visibleIds()).toEqual(ids.slice(0, 10));
    const toggle = visiblePanel().querySelector('button');
    if (count <= 10) {
      expect(toggle).toBeNull();
      if (count) {
        expect(visiblePanel().textContent).toContain(`已显示 ${count} / ${count} 条`);
        expect(visiblePanel().querySelector('[data-rank]').textContent).toBe('第 1 名');
        expect(visiblePanel().querySelectorAll('[data-medal]')).toHaveLength(Math.min(count, 3));
      }
      continue;
    }
    expect(toggle?.textContent).toBe('展开全部');
    expect(visiblePanel().textContent).toContain(`已显示 10 / ${count} 条`);
    toggle.click();
    expect(visibleIds()).toEqual(ids);
    expect(visiblePanel().textContent).toContain(`已显示 ${count} / ${count} 条`);
    expect(visiblePanel().querySelector('button').textContent).toBe('收起');
    visiblePanel().querySelector('button').click();
    expect(visibleIds()).toEqual(ids.slice(0, 10));
  }
});

const fixtureCodes = ['ARG', 'BRA', 'CAN', 'MEX', 'ESP', 'JPN', 'USA', 'KOR', 'FRA', 'GER', 'POR', 'NED'];
const browseTeams = Object.fromEntries(fixtureCodes.map(code => [code, { code, name: code }]));
const draw = (home, away, index) => ({
  ...ranked, id: index + 1, date: '2026-06-11', homeScore: 1, awayScore: 1,
  home: { code: home }, away: { code: away },
});

it.each([0, 2, 9, 10, 11, 12])('球队榜保留 %i 支球队的完整身份和展开边界', async count => {
  const codes = fixtureCodes.slice(0, count);
  const ids = codes.map(code => '#/team/' + code);
  serve(codes.map((code, index) => draw(code, codes[(index + 1) % count], index)), browseTeams);
  await open('/exciting-matches');
  const tabs = app().querySelectorAll('[role=tab]');
  for (const tab of [tabs[2], tabs[3]]) {
    tab.click();
    expect(visibleIds()).toEqual(ids.slice(0, 10));
    const toggle = visiblePanel().querySelector('button');
    if (count <= 10) {
      expect(toggle).toBeNull();
    } else {
      expect(toggle?.textContent).toBe('展开全部');
      toggle.click();
      expect(visibleIds()).toEqual(ids);
      expect(toggle.textContent).toBe('收起');
      toggle.click();
      expect(visibleIds()).toEqual(ids.slice(0, 10));
    }
  }
});

it('[V031] 四个榜独立保留展开状态并在重新进入时还原', async () => {
  const data = fixtureCodes.map((code, index) => draw(code, fixtureCodes[(index + 1) % fixtureCodes.length], index));
  const full = [data.map(m => '#/match/' + m.id), fixtureCodes.map(code => '#/team/' + code)];
  serve(data, browseTeams);
  await open('/exciting-matches');
  const check = (index, expanded) => {
    app().querySelectorAll('[role=tab]')[index].click();
    expect(visibleIds()).toEqual(full[Math.floor(index / 2)].slice(0, expanded ? 12 : 10));
  };
  for (let index = 0; index < 4; index++) {
    check(index, false);
    expect(visiblePanel().querySelector('button')?.textContent).toBe('展开全部');
    visiblePanel().querySelector('button').click();
    check(index, true);
  }
  for (let index = 0; index < 4; index++) check(index, true);
  await open('/exciting-matches');
  for (let index = 0; index < 4; index++) check(index, true);
  await open('/missing-route');
  await open('/exciting-matches');
  expect(app().querySelector('[aria-selected=true]').textContent).toBe('进球最多的比赛');
  for (let index = 0; index < 4; index++) check(index, false);
});

it('只让当前标签进入 Tab 顺序，方向键移动实际焦点', async () => {
  serve();
  await open('/exciting-matches');
  const tabs = [...app().querySelectorAll('[role=tab]')];
  tabs[0].focus();
  for (const [from, key, to] of [
    [0, 'ArrowLeft', 3], [3, 'ArrowRight', 0], [0, 'End', 3], [3, 'Home', 0],
  ]) {
    tabs[from].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    expect(document.activeElement).toBe(tabs[to]);
    expect(tabs[to].getAttribute('aria-selected')).toBe('true');
    expect(tabs.map(tab => tab.tabIndex)).toEqual(tabs.map((_, index) => index === to ? 0 : -1));
  }
});
