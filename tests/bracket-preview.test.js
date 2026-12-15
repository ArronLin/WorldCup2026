import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, setLang } from '../src/i18n.js';
import { JSDOM } from 'jsdom';
import * as preview from '../src/features/bracket-preview.js';
import { addRoute, handleRoute, subscribeRouteLifecycle } from '../src/router.js';
import { clearDataCache } from '../src/store.js';
import bracketView from '../src/views/bracket.js';

const { projectBracketMatch } = preview;

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const bracket = readJson('../public/data/bracket.json');
const matches = readJson('../public/data/matches.json');
const teams = readJson('../public/data/teams.json');
const dictionaries = { zh: readJson('../public/i18n/zh.json'), en: readJson('../public/i18n/en.json') };
const project = (id, rounds = bracket, details = matches) => projectBracketMatch(id, rounds, details, teams);

beforeEach(async () => {
  vi.stubGlobal('window', { localStorage: { getItem: () => 'zh', setItem() {} } });
  vi.stubGlobal('document', { documentElement: {}, dispatchEvent() {} });
  vi.stubGlobal('fetch', async path => ({
    ok: true,
    json: async () => dictionaries[path === 'i18n/en.json' ? 'en' : 'zh'],
  }));
  await initI18n();
});

describe('淘汰赛悬停生命周期', () => {
  let dom, root, first, second, panel, dispose, send;

  beforeEach(() => {
    vi.useFakeTimers();
    dom = new JSDOM(`<main><div class="bracket-scroll">
      <div data-bracket-match-id="73"><span>甲</span><span>乙</span></div>
      <div data-bracket-match-id="96">丙</div>
      <div data-bracket-match-id="1">无效目标</div>
    </div></main>`);
    root = dom.window.document.querySelector('main');
    [first, second] = root.querySelectorAll('[data-bracket-match-id]');
    const rect = { left: 20, top: 50, right: 140, bottom: 100, width: 120, height: 50 };
    for (const target of [first, second, root.firstElementChild, second.nextElementSibling]) {
      target.getBoundingClientRect = () => rect;
    }
    send = (target, type = 'pointermove', relatedTarget = null, pointerType = 'mouse') => {
      const event = new dom.window.MouseEvent(type, { bubbles: true, relatedTarget });
      Object.defineProperty(event, 'pointerType', { value: pointerType });
      target.dispatchEvent(event);
    };
    dispose = preview.mountBracketPreview?.(root, project);
    panel = () => root.querySelector('[data-bracket-preview]');
  });

  afterEach(() => {
    dispose?.();
    dom.window.close();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('在子节点、比赛与面板之间移动时保留同一个面板，移出后关闭', () => {
    const [left, right] = first.children;
    send(left);
    expect(panel()?.dataset.bracketPreview).toBe('73');
    const opened = panel();
    send(left, 'pointerout', right);
    send(right, 'pointermove', left);
    vi.advanceTimersByTime(510);
    expect(panel()).toBe(opened);
    send(right, 'pointerout', root);
    send(opened);
    vi.advanceTimersByTime(510);
    expect(panel()).toBe(opened);
    send(opened, 'pointerout', first);
    send(first, 'pointermove', opened);
    vi.advanceTimersByTime(510);
    expect(panel()).toBe(opened);
    send(first, 'pointerout', root);
    vi.advanceTimersByTime(500);
    expect(panel()).toBeNull();
  });

  it('切换整组字段并且拒绝晚到的旧回调', () => {
    const timers = vi.spyOn(globalThis, 'setTimeout');
    send(first);
    const opened = panel();
    expect(opened?.dataset.bracketPreview).toBe('73');
    send(first, 'pointerout', root);
    const [staleClose] = timers.mock.calls.at(-1);
    send(second);
    expect(panel()).toBe(opened);
    expect(panel().dataset.bracketPreview).toBe('96');
    expect(panel().textContent).toContain('瑞士');
    expect(panel().textContent).not.toContain('南非');
    staleClose();
    expect(panel()).toBe(opened);
  });

  it('目标移除、节点替换和身份失效自动清理，重新进入时才打开', async () => {
    send(first);
    expect(panel()?.dataset.bracketPreview).toBe('73');
    first.remove();
    await Promise.resolve();
    expect(panel()).toBeNull();
    send(second);
    const replacement = second.cloneNode(true);
    replacement.getBoundingClientRect = second.getBoundingClientRect;
    second.replaceWith(replacement);
    await Promise.resolve();
    expect(panel()).toBeNull();
    send(replacement);
    expect(panel()?.dataset.bracketPreview).toBe('96');
    replacement.dataset.bracketMatchId = '1';
    await Promise.resolve();
    expect(panel()).toBeNull();
  });

  it('忽略触屏和无效目标，并在销毁后清除面板、计时器及监听', () => {
    send(first, 'pointerover');
    send(first, 'pointermove', null, 'touch');
    send(second.nextElementSibling);
    send(root);
    expect(panel()).toBeNull();
    send(first);
    expect(panel()?.dataset.bracketPreview).toBe('73');
    expect(preview.mountBracketPreview(root, project)).toBe(dispose);
    send(first, 'pointerout', root, 'touch');
    vi.advanceTimersByTime(510);
    expect(panel()).not.toBeNull();
    send(first, 'pointerout', root);
    dispose();
    expect(panel()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    send(second);
    expect(panel()).toBeNull();
  });

  it('滚动和缩放后重新锚定，目标从可见区域消失时关闭', () => {
    dom.window.dispatchEvent(new dom.window.Event('resize'));
    send(first);
    expect(panel()?.dataset.bracketPreview).toBe('73');
    const clip = root.firstElementChild;
    const visible = { left: 800, right: 1000, top: 50, bottom: 150 };
    clip.getBoundingClientRect = () => visible;
    first.getBoundingClientRect = () => ({ left: 880, right: 980, top: 80, bottom: 140 });
    clip.dispatchEvent(new dom.window.Event('scroll'));
    expect(panel().style.left).toBe('608px');
    first.getBoundingClientRect = () => ({ left: 880, right: 980, top: -30, bottom: 20 });
    dom.window.dispatchEvent(new dom.window.Event('resize'));
    expect(panel()).toBeNull();
    send(second);
    expect(panel()).toBeNull();
  });

  it('两侧均过窄时在较宽裕的纵向一侧贴边放置，并限制宽高', () => {
    const clip = root.firstElementChild;
    clip.getBoundingClientRect = () => ({ left: 0, right: 300, top: 0, bottom: 500 });
    Object.assign(dom.window, { innerWidth: 300, innerHeight: 500 });
    first.getBoundingClientRect = () => ({ left: 40, right: 260, top: 20, bottom: 110 });
    send(first);
    expect(panel().style.width).toBe('272px');
    expect(panel().style.top).toBe('110px');
    expect(parseFloat(panel().style.maxHeight)).toBeLessThanOrEqual(390);

    first.getBoundingClientRect = () => ({ left: 40, right: 260, top: 400, bottom: 520 });
    Object.defineProperty(panel(), 'offsetHeight', { value: 240 });
    dom.window.dispatchEvent(new dom.window.Event('resize'));
    expect(panel().style.top).toBe('160px');
    expect(panel().style.width).toBe('272px');
  });

  it('右侧会挡住相邻比赛中央时翻到左侧，并随横向滚动贴住当前比赛', () => {
    const clip = root.firstElementChild;
    clip.getBoundingClientRect = () => ({ left: 0, right: 1024, top: 0, bottom: 768 });
    first.getBoundingClientRect = () => ({ left: 300, right: 480, top: 100, bottom: 170 });
    second.getBoundingClientRect = () => ({ left: 500, right: 680, top: 110, bottom: 180 });
    send(first);
    expect(panel().style.left).toBe('28px');

    first.getBoundingClientRect = () => ({ left: 270, right: 450, top: 100, bottom: 170 });
    second.getBoundingClientRect = () => ({ left: 470, right: 650, top: 110, bottom: 180 });
    clip.dispatchEvent(new dom.window.Event('scroll'));
    expect(panel().style.left).toBe('0px');
    expect(panel().style.width).toBe('270px');
  });
});

describe('淘汰赛路由接入', () => {
  addRoute(/^\/bracket\/?$/, bracketView);
  addRoute(/^\/preview-test-exit$/, () => '<p>赛程</p>');
  let dom, snapshot;

  beforeEach(() => {
    dom = new JSDOM('<div id="app"></div>', { url: 'http://localhost/#/bracket' });
    dom.window.scrollTo = vi.fn();
    vi.stubGlobal('window', dom.window);
    vi.stubGlobal('document', dom.window.document);
    vi.stubGlobal('location', dom.window.location);
    clearDataCache();
    snapshot = { bracket, matches, teams };
    vi.stubGlobal('fetch', async path => ({
      ok: true,
      json: async () => snapshot[path.slice('/data/'.length, -'.json'.length)],
    }));
  });

  afterEach(async () => {
    location.hash = '/preview-test-exit';
    await handleRoute();
    dom.window.close();
    clearDataCache();
  });

  const visit = async () => {
    await handleRoute({ preserveScroll: true });
    // Let the rendered-route listener finish reading the in-memory snapshot.
    await new Promise(resolve => setImmediate(resolve));
  };

  const open = (id = 73) => {
    const card = document.querySelector(`[data-bracket-match-id="${id}"]`);
    const scroller = document.querySelector('.bracket-scroll');
    for (const element of [card, scroller]) {
      element.getBoundingClientRect = () => ({ left: 10, right: 120, top: 30, bottom: 100 });
    }
    const event = new dom.window.MouseEvent('pointermove', { bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: 'mouse' });
    card.dispatchEvent(event);
    return document.querySelector(`[data-bracket-preview="${id}"]`);
  };

  it('第 89 场悬停预览保留比赛信息，状态行和演示说明不进入面板', async () => {
    await visit();
    const panel = open(89);
    expect(panel.querySelector('[data-bracket-preview-side="home"]').textContent).toBe('加拿大');
    expect(panel.querySelector('[data-bracket-preview-side="away"]').textContent).toBe('摩洛哥');
    expect([...panel.querySelectorAll('[data-bracket-preview-field]')].map(node => node.dataset.bracketPreviewField))
      .toEqual(['teams', 'round', 'kickoff', 'stadium', 'score']);
    expect(panel.textContent).not.toContain(dictionaries.zh['follow.demo']);
  });

  it('在真实视图的六轮共 32 个入口绑定身份，重绘和离页均释放面板', async () => {
    await visit();
    const ids = [...document.querySelectorAll('[data-bracket-match-id]')].map(node => Number(node.dataset.bracketMatchId));
    expect(ids.sort((a, b) => a - b)).toEqual(Array.from({ length: 32 }, (_, index) => 73 + index));
    const original = open();
    expect(original?.isConnected).toBe(true);
    await visit();
    expect(original.isConnected).toBe(false);
    expect(document.querySelector('[data-bracket-preview]')).toBeNull();
    const current = open();
    expect(current?.isConnected).toBe(true);
    location.hash = '/preview-test-exit';
    await visit();
    expect(current.isConnected).toBe(false);
  });

  it('空快照及渲染提交时立即离开的页面都不会遗留预览监听', async () => {
    snapshot = { ...snapshot, bracket: {} };
    await visit();
    expect(document.querySelector('.bracket-page .loading')).toBeTruthy();
    expect(document.querySelector('[data-bracket-preview]')).toBeNull();
    snapshot = { bracket, matches, teams };
    clearDataCache();
    let routeChange;
    const unsubscribe = subscribeRouteLifecycle(event => {
      if (event.type === 'rendered' && event.path === '/bracket') {
        location.hash = '/preview-test-exit';
        routeChange = handleRoute();
      }
    });
    try {
      await visit();
      await routeChange;
      expect(document.querySelector('#app').textContent).toBe('赛程');
      expect(document.querySelector('[data-bracket-preview]')).toBeNull();
    } finally {
      unsubscribe();
    }
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('淘汰赛同场字段投影', () => {
  // 合成输入仅用于核对缺失字段和占位文案。
  it.each([
    ['zh', '待定', '暂无数据', '第 102 场 <席位> & 后备', '2026年7月19日', '西班牙'],
    ['en', 'To be determined', 'No data available', 'Winner <seat> & reserve', 'July 19, 2026', 'Spain'],
  ])('%s 区分逐侧席位、显式待定和缺失字段', async (language, tbd, missing, seat, date, team) => {
    await setLang(language);
    const round = {
      id: 104, home: 'ESP', away: 'W102', awayName: { [language]: seat },
      date: '2026-07-19', stadium: 'Old venue',
    };
    const detail = { id: 104, stadium: { zh: '待定', en: 'TBD' }, status: 'unknown', homeScore: 0.5, awayScore: 0 };
    expect(project(104, { final: round }, [detail])).toMatchObject({
      home: team, away: seat, date, time: missing, stadium: tbd, score: missing,
    });
    expect(project(104, { final: { ...round, home: 'W101', homeName: '待定', stadium: undefined } }, [
      { id: 104, away: { code: 'W102' }, time: 'TBD', stadium: ' ' },
    ])).toMatchObject({ home: tbd, away: seat, date, time: tbd, stadium: missing });
  });

  it('保留同一条合成详情的零比分和点球原文，并拒绝非整数比分', () => {
    const rounds = { final: { id: 104, homeScore: 0 } };
    expect(project(104, rounds, [{ id: 104, awayScore: 0 }]).score).toBe('暂无数据');
    expect(project(104, rounds, [{ id: 104, homeScore: 0, awayScore: 0.5 }]).score).toBe('暂无数据');
    expect(project(104, rounds, [{ id: 104, homeScore: 0, awayScore: 0 }]).score).toBe('0–0');
    expect(project(104, rounds, [{ id: 104, score: '0:0 (pen: 4–3)' }]).score).toBe('0:0 (pen: 4–3)');
  });

  it('逐项投影完整比赛，详情优先且不改变任何输入', () => {
    const rounds = structuredClone(bracket);
    const roundMatch = rounds.round_of_16.find(match => match.id === 96);
    Object.assign(roundMatch, { date: '2026-07-06', time: '8:00 a.m. UTC−7', stadium: '旧场地', score: '1–2' });
    const detail = { ...structuredClone(matches.find(match => match.id === 96)), status: 'finished', round: 'final' };
    const inputs = [rounds, [detail], structuredClone(teams)];
    const before = structuredClone(inputs);
    expect(projectBracketMatch(96, ...inputs)).toEqual({
      id: 96, home: '瑞士', away: '哥伦比亚', round: '十六强',
      date: '2026年7月7日', time: '1:00 p.m. UTC−7', stadium: 'BC广场体育场，温哥华',
      score: '0–0 (点球大战: 4–3)',
    });
    expect(inputs).toEqual(before);
  });

  it('[V002] 第 73 场采用详情页的中英文日期格式并保留原始开球时刻和 UTC 偏移', async () => {
    expect(project(73)).toMatchObject({ date: '2026年6月28日', time: '12:00 p.m. UTC−7' });
    await setLang('en');
    expect(project(73)).toMatchObject({ date: 'June 28, 2026', time: '12:00 p.m. UTC−7', home: 'South Africa' });
    expect(project(104)).toMatchObject({ date: 'July 19, 2026', time: '3:00 p.m. UTC−4', round: 'Final' });
  });

  it('支持单对象轮次和每组对阵图的实际轮次译名', () => {
    for (const [id, round] of [[73, '三十二强'], [89, '十六强'], [97, '四分之一决赛'], [101, '半决赛'], [103, '季军战'], [104, '决赛']]) {
      expect(project(id)).toMatchObject({ id, round });
    }
    expect(project(1)).toBeNull();
    expect(project('73')).toBeNull();
    expect(project(73, { ...bracket, final: bracket.round_of_32[0] })).toBeNull();
  });

  it('拒绝重复详情和任一侧参赛方冲突，只保留本场对阵图字段', () => {
    const detail = matches.find(match => match.id === 96);
    const sameMatch = { id: 96, round: '十六强', home: '瑞士', away: '哥伦比亚',
      time: '暂无数据', score: '0–0 (pen: 4–3)' };
    expect(project(96, bracket, [detail, { ...detail }])).toMatchObject(sameMatch);
    expect(project(96, bracket, [{ ...detail, home: { code: 'ARG' }, status: 'finished' }])).toMatchObject(sameMatch);
    expect(project(96, bracket, [{ ...detail, away: { code: 'ARG' }, status: 'finished' }])).toMatchObject(sameMatch);
    expect(project(96, bracket, [{ ...detail, id: 89 }])).toMatchObject(sameMatch);
    expect(project(96, bracket, [])).toMatchObject(sameMatch);
  });

  it('独立处理两个席位，并且显式待定优先于旧日期、时间和场地', () => {
    const rounds = { final: { id: 104, home: 'ESP', away: 'W102', homeName: '错误席位',
      awayName: { zh: '第 102 场胜者', en: 'Winner of match 102' }, date: '2026-07-19',
      time: '3:00 p.m. UTC−4', stadium: '旧场地' } };
    expect(project(104, rounds, [{ id: 104, time: 'TBD', stadium: '待定' }])).toMatchObject({
      home: '西班牙', away: '第 102 场胜者', date: '2026年7月19日', time: '待定', stadium: '待定',
    });
    expect(project(104, rounds, [{ id: 104, date: 'To be determined' }])).toMatchObject({
      date: '待定', time: '3:00 p.m. UTC−4',
    });
    expect(project(104, rounds, [{ id: 104, away: { code: 'ARG' } }])).toMatchObject({ away: '阿根廷' });
    expect(project(104, { final: { id: 104, home: 'W101', homeName: '第 101 场胜者', away: 'W102' } }, [])).toMatchObject({
      home: '第 101 场胜者', away: '待定', stadium: '暂无数据',
    });
  });

  it('独立回退字段，拒绝无效日期、无效比分和由跨记录组成的半场比分', () => {
    const rounds = { final: { id: 104, date: '2026-07-19', homeScore: 0, time: '3:00 p.m. UTC−4' } };
    expect(project(104, rounds, [{ id: 104, date: '2026-02-30', time: '无效', awayScore: 0, status: 'scheduled' }])).toMatchObject({
      date: '2026年7月19日', time: '3:00 p.m. UTC−4', stadium: '暂无数据', score: '暂无数据',
    });
    expect(project(104, rounds, [{ id: 104, score: '不明', homeScore: -1, awayScore: 2, status: 'finished' }])).toMatchObject({
      score: '暂无数据',
    });
    expect(project(104, rounds, [{ id: 104, score: '0:0', status: 'unknown', winner: 'ARG' }])).toMatchObject({
      score: '0:0',
    });
    expect(project(104, rounds, [{ id: 104, score: '0:0', penaltyShootout: { home: 0, away: null } }])).toMatchObject({
      score: '0:0',
    });
    expect(project(104, rounds, [{ id: 104, score: '0:0', penaltyShootout: { home: 4, away: 3 } }])).toMatchObject({
      score: '0:0 (点球大战: 4–3)',
    });
  });
});
