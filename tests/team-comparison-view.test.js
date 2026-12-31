// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { prepareDom } from './fixtures/follow-dom.js';
import { teams, matches } from './fixtures/follow-teams.js';

const one = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const texts = s => all(s).map(el => el.textContent.trim());
const control = name => one('[data-compare="' + name + '"]');
const region = () => one('.team-comparison');
const game = { ...matches[0], status: 'finished', homeScore: 2,
  goals: [10, 30].map(minute => ({ minute, team: 'ARG', player: 'Synthetic Home Scorer' })) };
const missing = { ...game, id: 2, homeScore: null };
const invalid = { ...game, id: 3, away: { code: 'ESP' }, awayScore: -1 };
const empty = ['0','0','0','0','—','0','0','0','—','—'];
const win = ['1','1','0','0','100.0%','2','0','+2','2.00','0.00'];
const loss = ['1','0','0','1','0.0%','0','2','-2','0.00','2.00'];
const values = side => texts('.comparison-row [data-side="' + side + '"] strong');
let view, store, data, i18n, fault;
beforeEach(async () => {
  vi.resetModules();
  history.replaceState(null, '', '#/team/ARG');
  i18n = await prepareDom();
  store = await import('../src/store.js');
  view = (await import('../src/views/team-detail.js')).default;
  store.clearDataCache();
  fault = null;
  data = { teams: structuredClone(teams), matches: [game],
    'wc-history': { meta: { teams: ['ARG', 'BRA'], editions: [2022] }, matches: [{ ...game, edition: 2022 }] } };
  const original = fetch.getMockImplementation();
  fetch.mockImplementation(async url => {
    const key = String(url).match(/data\/([\w-]+)\.json/)?.[1];
    if (fault?.key === key && fault) return fault.respond();
    if (!Object.hasOwn(data, key)) return original(url);
    return new Response(JSON.stringify(data[key]).replaceAll('"overflow"', '1e309'));
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function render(code = 'ARG') {
  one('#app').innerHTML = await view(code);
}
function pick(side, code) {
  const select = control(side);
  select.value = code;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}
function enter(choose = true) {
  expect(control('open')?.textContent).toBe('对比球队');
  control('open').click();
  if (choose) pick('right', 'BRA');
}
async function readRaw() {
  await render();
  const snapshot = await store.getTournamentSnapshot({ allowIncompleteMatches: true });
  expect(snapshot.status).toBe('ready');
  expect.soft(snapshot.matches).toStrictEqual(JSON.parse(JSON.stringify(data.matches).replaceAll('"overflow"', '1e309')));
  return snapshot;
}
it('[V010] 初始选队只允许字典内的不同球队，拒绝伪造动作与选项', async () => {
  data.teams.ESP.name.zh = '<img onerror="alert(1)">';
  await readRaw();
  enter(false);
  expect(location.hash).toBe('#/team/ARG');
  expect(one('.team-detail-page').closest('[hidden][inert]')).toBeTruthy();
  expect(one('#navLinks').closest('[hidden]')).toBeNull();
  expect(document.activeElement).toBe(control('right'));
  expect(control('right').selectedOptions[0].textContent).toBe('请选择对比球队');
  expect(control('left').value).toBe('ARG');
  expect(region().querySelector('img').alt).toBe('ARG');
  expect(region().querySelector('[onerror]')).toBeNull();
  expect([...control('right').options].map(o => o.value)).toEqual(['', 'BRA', 'ESP']);
  expect([...control('left').options].map(o => o.value)).toEqual(['ARG', 'BRA', 'ESP']);
  expect(control('swap').disabled).toBe(true);
  control('swap').disabled = false;
  control('swap').click();
  region().insertAdjacentHTML('beforeend','<button data-compare="other">?</button>');
  control('other').click();
  for (const code of ['ARG','XXX','bra','toString','']) {
    control('right').add(new Option(code, code));
    pick('right', code);
    expect(control('right').value).toBe('');
    expect(control('left').value).toBe('ARG');
    expect(one('.comparison-row, .comparison-meetings')).toBeNull();
  }
  pick('right','BRA');
  expect([...control('left').options].map(o => o.value)).toEqual(['ARG','ESP']);
  expect(values('left')).toEqual(win);
  expect(values('right')).toEqual(loss);
  pick('left','ESP');
  expect(control('right').value).toBe('BRA');
  expect(document.activeElement).toBe(control('left'));
  expect(region().querySelector('[onerror]')).toBeNull();
  expect(region().textContent).toContain('<img onerror="alert(1)">');
  control('back').click();
  expect(document.activeElement).toBe(control('open'));
  expect(one('.team-header h2').textContent).toBe('ARG');
});

it('[V010] 选队与返回保留原比赛卡的交互，拒绝伪造选择框', async () => {
  await readRaw();
  const original = one('.match-card');
  enter();
  region().insertAdjacentHTML('beforeend','<select data-compare="left"><option value="ESP">ESP</option></select>');
  region().lastElementChild.dispatchEvent(new Event('change',{bubbles:true}));
  expect(control('left').value).toBe('ARG');
  control('back').click();
  expect(one('.match-card') === original).toBe(true);
});
it('连续换队只接受当前两侧控件，保持来源并复用同一快照', async () => {
  data.matches.push({ ...matches[1], status: 'finished' });
  const snapshot = await readRaw();
  const original = structuredClone(snapshot);
  const storage = [localStorage, sessionStorage].map(s => ({ ...s }));
  const followed = one('[data-follow-action="toggle"]').outerHTML;
  fetch.mockClear();
  enter();
  function check(left, right, ids) {
    for (const [side, code, other] of [['left',left,right], ['right',right,left]]) {
      expect(control(side).value).toBe(code);
      expect([...control(side).options].map(o => o.value)).toEqual(Object.keys(teams).filter(c => c !== other));
      expect(texts('[data-side="' + side + '"] span')).toEqual(Array(10).fill(code));
    }
    expect(texts('.comparison-name')).toEqual([left,right]);
    expect(all('.comparison-meetings a').map(a => a.hash)).toEqual(ids.map(id => '#/match/' + id));
  }
  check('ARG','BRA',[1]);
  pick('left','ESP');
  check('ESP','BRA',[]);
  pick('right','ARG');
  check('ESP','ARG',[2]);
  for (const [side, code] of [['left','ARG'],['right','XXX']]) {
    control(side).add(new Option(code,code));
    pick(side,code);
    check('ESP','ARG',[2]);
  }
  const left = control('left');
  const forged = left.cloneNode(true);
  left.after(forged);
  forged.value = 'BRA';
  for (const action of ['other','left']) {
    forged.dataset.compare = action;
    forged.dispatchEvent(new Event('change',{bubbles:true}));
    check('ESP','ARG',[2]);
  }
  left.before(forged);
  forged.dispatchEvent(new Event('change',{bubbles:true}));
  forged.remove();
  check('ESP','ARG',[2]);
  pick('left','BRA');
  pick('right','ESP');
  pick('right','ARG');
  check('BRA','ARG',[1]);
  expect(document.activeElement).toBe(control('right'));
  control('back').click();
  expect(one('.team-header h2').textContent).toBe('ARG');
  expect(one('[data-follow-action="toggle"]').outerHTML).toBe(followed);
  expect([localStorage, sessionStorage].map(s => ({ ...s }))).toEqual(storage);
  expect(fetch).not.toHaveBeenCalled();
  expect(snapshot).toStrictEqual(original);
});

async function openMeeting(hash) {
  const { addRoute, handleRoute } = await import('../src/router.js');
  addRoute(/^\/match\/(\d+)$/, (await import('../src/views/match-detail.js')).default);
  history.replaceState(null, '', hash);
  expect((await handleRoute()).committed).toBe(true);
  expect(one('.match-detail-page')?.dataset.copyMatchRoute).toBe(hash);
}

it('[V020] [V022] 缺译名时换队和交换每次只扫描一次赛程，逐场核对主客和详情', async () => {
  data.teams.ARG.name = null;
  data.teams.BRA.name = {};
  data.teams.ESP.name = { zh: ' ' };
  const first = { ...game, home: { code: 'ARG', nameZh: '甲' }, away: { code: 'BRA', name: 'Brazil' } };
  const last = { ...matches[2], status: 'finished', home: { code: 'BRA', nameZh: '乙' },
    away: { code: 'ARG', nameZh: '甲<客>' }, homeScore: 1, awayScore: 1,
    extraTime: true, penaltyShootout: { home: 5, away: 4 } };
  data.matches = [first, { ...matches[1], status: 'finished' }, last];
  const original = structuredClone(data.matches);
  const reads = [0, 0, 0];
  const observed = new Proxy(data.matches, {
    get(target, key, receiver) {
      if (Object.hasOwn(reads, key) && key !== 'length') reads[key]++;
      return Reflect.get(target, key, receiver);
    },
  });
  fault = { key: 'matches', respond: () => ({ ok: true, json: async () => observed }) };
  await render();
  enter(false);
  function update(action, names, ids) {
    reads.fill(0);
    action();
    expect.soft([...reads]).toEqual([1, 1, 1]);
    expect(texts('.comparison-name')).toEqual(names);
    expect(all('.comparison-meetings a').map(a => a.hash)).toEqual(ids.map(id => '#/match/' + id));
  }
  update(() => pick('right','BRA'), ['甲','Brazil'], [3,1]);
  update(() => pick('right','ESP'), ['甲','ESP'], [2]);
  update(() => pick('right','BRA'), ['甲','Brazil'], [3,1]);
  update(() => control('swap').click(), ['Brazil','甲'], [3,1]);
  expect(data.matches).toStrictEqual(original);
  expect(texts('.comparison-meetings [aria-label="比赛日期"]')).toEqual(['7月19日','6月11日']);
  expect(texts('.comparison-meetings [aria-label="比赛阶段"]')).toEqual(['决赛','小组赛']);
  expect(texts('.comparison-meetings strong')).toEqual(['1:1','2:0']);
  const rows = all('.comparison-meetings li');
  expect(rows[0].textContent).toMatch(/乙.*1:1.*甲<客>.*加时赛.*点球大战 5:4/s);
  expect(rows[1].textContent).toMatch(/甲.*2:0.*Brazil/s);
  for (const [index, match, names, stage] of [[0,last,['乙','甲<客>'],'决赛'], [1,first,['甲','Brazil'],'小组赛']]) {
    await openMeeting(rows[index].querySelector('a').hash);
    expect(texts('.team-code')).toEqual([match.home.code,match.away.code]);
    expect(texts('.team-full')).toEqual(names);
    expect(texts('.badge-stage')).toEqual([stage]);
    expect(texts('.match-detail-score .score-num')).toEqual([String(match.homeScore),String(match.awayScore)]);
    expect(texts('.badge-aet, .badge-pen')).toEqual(index === 0 ? ['加时赛','点球大战'] : []);
    expect(one('.match-detail-score').textContent.includes('(5-4)')).toBe(index === 0);
  }
});

it('连续换队前后忽略无关变更，未选对手时更换左队仍等待选择', async () => {
  await readRaw();
  const unrelated = one('.team-header h2');
  unrelated.dispatchEvent(new Event('change',{bubbles:true}));
  expect(region()).toBeNull();
  enter(false);
  pick('left','ESP');
  expect(control('right').value).toBe('');
  expect(control('swap').disabled).toBe(true);
  pick('right','ARG');
  unrelated.dispatchEvent(new Event('change',{bubbles:true}));
  expect(texts('.comparison-name')).toEqual(['ESP','ARG']);
  expect(values('right')).toEqual(win);
});

it('[V013] 交换后重试若缺少原对手则继续报错，成功后按英文恢复', async () => {
  await fail();
  fault = null;
  delete data.teams.BRA;
  control('retry').click();
  await vi.waitFor(() => expect(control('retry')?.disabled).toBe(false));
  expect(texts('.comparison-name')).toEqual(['BRA','ARG']);
  data.teams = { ...teams, BRA: { ...teams.BRA, name: { en:'Brazil' } } };
  await i18n.setLang('en');
  control('retry').click();
  await vi.waitFor(() => expect(values('left')).toEqual(loss));
  expect(texts('.comparison-name')).toEqual(['Brazil','ARG']);
  expect(region().textContent).toContain('Comparison updated');
  expect(region().textContent).toContain('Group Stage');
  expect(region().textContent).not.toMatch(/teamComparison\.|[\u4e00-\u9fff]/);
});

function checkDetail() {
  expect(texts('.match-card .match-team.home .match-team-name')).toEqual(['ARG']);
  expect(texts('.match-card .match-team.away .match-team-name')).toEqual(['BRA']);
  expect(all('.match-card').map(c => c.dataset.route)).toEqual(['/match/1']);
  expect(texts('.match-card .score-num')).toEqual(['2','0']);
  expect(texts('.scorer-row > span:first-child')).toEqual(['1. Synthetic Home Scorer']);
  expect(texts('.scorer-row .pts')).toEqual(['2']);
}
function neutral() {
  expect(all('.comparison-row')).toHaveLength(10);
  expect(region().querySelector('.is-better')).toBeNull();
  expect(texts('.comparison-row').join('')).not.toMatch(/较优|NaN|Infinity/);
  expect(texts('.comparison-label small')).toEqual(Array(10).fill('中性'));
}
it('[V012] 混合样本进入前和返回后保留有效卡片和射手，比较中按球队排除', async () => {
  data.matches = [game, missing, invalid];
  await readRaw();
  checkDetail();
  enter();
  expect(values('left')).toEqual(win);
  expect(values('right')).toEqual(loss);
  expect(texts('.comparison-excluded')).toEqual(['未计入 2 场已完赛比赛','未计入 1 场已完赛比赛']);
  expect(region().textContent).toContain('数据不完整，暂不判断较优');
  neutral();
  expect(all('.comparison-meetings a').map(a => a.hash)).toEqual(['#/match/1']);
  expect(texts('.comparison-meetings li')[1]).toMatch(/6月11日.*小组赛.*ARG.*比分暂不可用.*BRA/s);
  control('back').click();
  expect(location.hash).toBe('#/team/ARG');
  checkDetail();
});

it.each([[],[invalid,missing],[{ ...game, away: { code: 'ESP' } }]])
  ('[V011] 零场仍显示十项并整组中性 %#', async (...args) => {
    data.matches = args;
    await readRaw();
    enter();
    const single = args.length === 1;
    expect(values('left')).toEqual(single ? win : empty);
    expect(values('right')).toEqual(empty);
    expect(texts('.comparison-empty')).toEqual(Array(single ? 1 : 2).fill('暂无可统计的完赛数据'));
    expect(texts('.comparison-excluded')).toEqual(args.length === 2
      ? ['未计入 2 场已完赛比赛','未计入 1 场已完赛比赛'] : []);
    neutral();
  });

const scoreCases = [undefined, null, '', '2', false, -1, 0.5, 'overflow', 2 ** 53].map(value =>
  [String(value), { homeScore: value }]);
const defects = [...scoreCases,
  ['仅点球', { homeScore: undefined, awayScore: undefined, penaltyShootout: { home: 4, away: 3 } }],
  ['主分非平', { penaltyShootout: { home: 4, away: 3 } }],
  ['混杂', { awayScore: 2, penaltyShootout: { homeScore: 4, awayScore: 3 } }],
  ['缺主队', { home: undefined }, [0,1]], ['未知客队', { away: { code: 'XXX' } }, [1,0]],
  ['自赛', { away: { code: 'ARG' } }, [1,0]], ['非法 ID', { id: -1 }, [1,1]],
  ['缺少 ID', { id: undefined }, [1,1]], ['小数 ID', { id: 1.5 }, [1,1]],
  ['重复 ID', { id: 9 }, [1,1]], ['引用类型错误', { home: { code: ['ARG'] } }, [0,1]],
];
for (const mixed of [true,false]) {
  it.each(defects)('[V012] ' + (mixed ? '混合' : '全部异常') + '原始记录 %s', async (name, patch, broken) => {
    const bad = { ...game, id: 9, ...patch };
    if (!mixed) {
      [bad.home,bad.away] = [bad.away,bad.home];
      [bad.homeScore,bad.awayScore] = [bad.awayScore,bad.homeScore];
    }
    data.matches = [...(mixed ? [game] : []), bad, ...(name === '重复 ID' ? [bad] : [])];
    await readRaw();
    if (mixed) checkDetail();
    else expect(all('.match-card, .scorer-row')).toHaveLength(0);
    enter();
    expect(values('left')).toEqual(mixed ? win : empty);
    expect(values('right')).toEqual(mixed ? loss : empty);
    expect(texts('.comparison-excluded')).toEqual((broken ?? [1,1]).map(n => '未计入 ' + n + ' 场已完赛比赛'));
    expect(region().textContent).toContain('数据不完整，暂不判断较优');
    neutral();
    expect(all('.comparison-meetings a').map(a => a.hash)).toEqual(mixed ? ['#/match/1'] : []);
    expect(all('.comparison-meetings li')).toHaveLength(Number(mixed) + Number(!broken));
    if (!broken) expect(texts('.comparison-meetings li').at(-1)).toMatch(mixed
      ? /6月11日.*小组赛.*ARG.*比分暂不可用.*BRA/s : /6月11日.*小组赛.*BRA.*比分暂不可用.*ARG/s);
  });
}
it('[V012] 日期和进球列表损坏时隔离卡片与射手，不修改源记录', async () => {
  data.matches = [game, { ...game, id: 2, date: '2026-02-30', goals: {} },
    { ...game, id: 3, date: null, goals: [null] }, { ...game, id: 4, goals: [null, {team:'ARG',player:'__proto__'}] }];
  await readRaw();
  expect(all('.match-card').map(c => c.dataset.route)).toEqual(['/match/1','/match/4']);
  expect(texts('.scorer-row .pts')).toEqual(['2']);
  enter();
  expect(region().textContent).not.toMatch(/Invalid Date|NaN/);
  const detail = (await import('../src/views/match-detail.js')).default;
  for (const id of [2, 3, 4]) {
    expect(one(`.comparison-meetings a[href="#/match/${id}"]`)).toBeTruthy();
    const page = document.createElement('div');
    page.innerHTML = await detail(String(id));
    expect(page.querySelector('.match-detail-page').dataset.copyMatchRoute).toBe('#/match/' + id);
    expect(page.querySelector('.match-detail-hero').textContent).not.toMatch(/NaN|Invalid Date|undefined/);
    expect(page.querySelector('[data-copy-match-field="date"]') !== null).toBe(id === 4);
    expect(page.querySelector('.timeline-event')).toBeNull();
  }
});

it('[V012] 宽容读取保留未知阶段，原卡片仍只展示可浏览比赛', async () => {
  data.matches = [game, { ...game, id: 5, stage: '<img onerror="bad()">' }];
  await readRaw();
  checkDetail();
  enter();
  expect(all('.comparison-meetings a')).toHaveLength(2);
  const detail = (await import('../src/views/match-detail.js')).default;
  one('#app').innerHTML = await detail('5');
  expect(one('.badge-stage').textContent).toBe('<img onerror="bad()">');
  expect(one('.badge-stage img')).toBeNull();
});

it('[V022] 交手详情隔离错误事件，保留真实事件及安全的队名和阶段', async () => {
  data.teams.ARG.name.zh = '<b>ARG</b>';
  data.matches = [{ ...game, stage: '<i>阶段</i>', cards: [null, { type: 'yellow', team: 'BRA', minute: 20 }],
    goals: [null, { ...game.goals[0], player: '<em>甲</em>' }] }];
  await readRaw();
  enter();
  expect(one('.comparison-meetings a').hash).toBe('#/match/1');
  const detail = (await import('../src/views/match-detail.js')).default;
  one('#app').innerHTML = await detail('1');
  expect(texts('.team-full')).toEqual(['<b>ARG</b>', 'BRA']);
  expect(texts('.badge-stage')).toEqual(['<i>阶段</i>']);
  expect(texts('.timeline-minute')).toEqual(["10'", "20'"]);
  expect(one('.timeline .player').textContent).toBe('<em>甲</em>');
  expect(one('.timeline .team-tag').textContent).toBe('<b>ARG</b>');
  expect(one('.timeline em, .timeline b, .badge-stage i')).toBeNull();
});
it('[V015] 未来、进行中、未知及历史交手均不进入本届已完赛列表', async () => {
  data.matches = ['scheduled','in_progress','other',undefined].map((status, id) => ({ ...game, status, id }));
  await readRaw();
  enter();
  expect(one('.comparison-meetings').textContent).toContain('本届赛事暂无已完赛交手记录');
  expect(all('.comparison-meetings a')).toHaveLength(0);
  expect(fetch.mock.calls.some(([url]) => String(url).includes('wc-history'))).toBe(false);
});

it.each([
  ['缺主队值，ARG 主场', { away: 3 }, game.home, game.away],
  ['缺主队值，BRA 主场', { away: 3 }, game.away, game.home],
  ['缺客队值，ARG 主场', { home: 4 }, game.home, game.away],
  ['缺客队值，BRA 主场', { home: 4 }, game.away, game.home],
])('[V012] [V022] 正常完赛混合加时平局点球%s，逐场保留主比分和详情', async (_, penaltyShootout, home, away) => {
  const draw = { ...game, id: 2, date: matches[1].date, home, away, awayScore: 2, extraTime: true, penaltyShootout };
  data.matches = [game, draw];
  const snapshot = await readRaw();
  enter();
  const { compareTeams } = await import('../src/features/team-comparison/model.js');
  const { left, right } = compareTeams(snapshot, 'ARG', 'BRA');
  expect([left.excluded, right.excluded]).toEqual([0, 0]);
  expect(one('.comparison-excluded')).toBeNull();
  expect(values('left')).toEqual(['2','1','1','0','50.0%','4','2','+2','2.00','1.00']);
  expect(values('right')).toEqual(['2','0','1','1','0.0%','2','4','-2','1.00','2.00']);
  const items = all('.comparison-meetings li');
  expect(items).toHaveLength(2);
  expect(texts('.comparison-meetings strong')).toEqual(['2:2','2:0']);
  expect(items[0].textContent).toContain('点球结果不可用');
  expect(items[1].textContent).not.toContain('点球');
  const links = all('.comparison-meetings a').map(a => a.hash);
  expect(links).toEqual(['#/match/2','#/match/1']);
  const { addRoute, handleRoute } = await import('../src/router.js');
  addRoute(/^\/match\/(\d+)$/, (await import('../src/views/match-detail.js')).default);
  for (const [i, match] of [draw, game].entries()) {
    const codes = [match.home.code, match.away.code];
    expect([...items[i].querySelectorAll('img')].map(img => img.alt)).toEqual(codes);
    history.replaceState(null, '', links[i]);
    expect((await handleRoute()).committed).toBe(true);
    expect(one('.match-detail-page').dataset.copyMatchRoute).toBe(links[i]);
    expect(texts('.match-detail-team .team-code')).toEqual(codes);
    expect(texts('.match-detail-team .team-full')).toEqual(codes);
    expect(texts('.match-detail-score .score-num')).toEqual(['2', String(match.awayScore)]);
    expect(all('.badge-aet')).toHaveLength(i === 0 ? 1 : 0);
    expect(texts('.badge-pen')).toEqual(i === 0 ? ['点球结果不可用'] : []);
    expect(one('.match-detail-score').textContent).not.toContain('(');
  }
});

it.each([{away:3},{home:4},{home:4,away:4},{home:4,away:3}])('[V022] 加时平局独立点球 %j', async penaltyShootout => {
  data.matches = [{ ...game, awayScore: 2, extraTime: true, penaltyShootout }];
  const snapshot = await readRaw();
  enter();
  const { compareTeams } = await import('../src/features/team-comparison/model.js');
  const { left, right } = compareTeams(snapshot,'ARG','BRA');
  expect([left.excluded,right.excluded]).toEqual([0,0]);
  for (const side of ['left','right']) expect(values(side)).toEqual(['1','0','1','0','0.0%','2','2','0','2.00','2.00']);
  expect(one('.comparison-meetings a').hash).toBe('#/match/1');
  expect(one('.comparison-meetings').textContent).toContain(penaltyShootout.home === 4 && penaltyShootout.away === 3
    ? '点球大战 4:3' : '点球结果不可用');
});

it.each([
  [{ home: 4, away: 3 }, '(4-3)'], [{ home: 0, away: 1 }, '(0-1)'],
  [{ home: 4, away: 4 }], [{ home: '4', away: 3 }], [{ home: 4, away: false }],
  [{ home: -1, away: 3 }], [{ home: 4, away: 0.5 }], [{ home: 2 ** 53, away: 3 }],
  [{ away: 3 }], [{ home: 4 }], [{ home: 4, away: -1 }],
])('[V022] 详情只显示能判胜的独立点球 %j', async (penaltyShootout, score) => {
  data.matches = [{ ...game, awayScore: 2, extraTime: 'false', penaltyShootout }];
  await readRaw();
  enter();
  expect(one('.comparison-meetings').textContent).not.toContain('加时赛');
  expect(one('.comparison-meetings').textContent).toContain(score
    ? '点球大战 ' + score.slice(1, -1).replace('-', ':') : '点球结果不可用');
  const detail = (await import('../src/views/match-detail.js')).default;
  one('#app').innerHTML = await detail('1');
  expect(texts('.match-detail-score .score-num')).toEqual(['2', '2']);
  expect.soft(one('.match-detail-hero').textContent).toContain(score ?? '点球结果不可用');
  expect(one('.badge-aet')).toBeNull();
  if (!score) expect(one('.match-detail-score').textContent).not.toContain('(');
});

const unavailable = () => new Response('',{ status:503 });

async function routeLanguage() {
  const { addRoute, handleRoute } = await import('../src/router.js');
  addRoute(/^\/team\/(\w+)$/, view);
  return async lang => {
    let committed;
    document.addEventListener('langchange', () => {
      committed = handleRoute({ preserveScroll: true });
    }, { once: true });
    await i18n.setLang(lang);
    expect((await committed).committed).toBe(true);
    expect(region().textContent).not.toContain('teamComparison.');
  };
}

it('语言重绘保留待选、交换顺序、最后的操作焦点及来源', async () => {
  data.teams.ARG.name = { zh:'阿根廷', en:'Argentina' };
  data.teams.BRA.name = { en:'Brazil' };
  const changeLanguage = await routeLanguage();
  await render();
  enter(false);
  await changeLanguage('en');
  expect(document.activeElement).toBe(control('right'));
  expect(control('right').selectedOptions[0].textContent).toBe(translations.choose[1]);
  expect(texts('.comparison-name')).toEqual(['Argentina']);
  expect(control('open').textContent).toBe('Compare teams');
  pick('right','BRA');
  expect(document.activeElement).toBe(control('right'));
  control('swap').click();
  await changeLanguage('zh');
  expect(document.activeElement).toBe(control('swap'));
  expect(texts('.comparison-name')).toEqual(['Brazil','阿根廷']);
  expect(texts('.comparison-value.is-better span')).toEqual(Array(8).fill('ARG'));
  expect(all('.comparison-track[aria-hidden="true"]')).toHaveLength(20);
  expect(one('[role="status"]').textContent).toMatch(/BRA.*ARG/);
  const link = one('.comparison-meetings a');
  link.focus();
  await changeLanguage('en');
  expect(document.activeElement).toBe(one('.comparison-meetings a'));
  expect(document.activeElement.hash).toBe('#/match/1');
  expect(texts('.comparison-name')).toEqual(['Brazil','Argentina']);
  expect(values('left')).toEqual(loss);
  expect(values('right')).toEqual(win);
  control('swap').click();
  expect(control('left').value).toBe('ARG');
  control('back').click();
  expect(document.activeElement).toBe(control('open'));
  expect(one('.team-header h2').textContent).toBe('Argentina');
});

it('语言重绘忽略迟到的旧词典，连续操作更新同一个状态播报区', async () => {
  const changeLanguage = await routeLanguage();
  await render();
  enter(false);
  const late = Promise.withResolvers();
  const original = fetch.getMockImplementation();
  fetch.mockImplementation(url => String(url).endsWith('i18n/en.json') ? late.promise : original(url));
  const older = i18n.setLang('en');
  await changeLanguage('zh');
  const status = region().querySelector('[role="status"]');
  pick('right','BRA');
  expect(status.isConnected).toBe(true);
  expect(status.textContent).toMatch(/ARG.*BRA/);
  control('swap').click();
  late.resolve(await original('i18n/en.json'));
  await older;
  expect(i18n.getLang()).toBe('zh');
  expect(status.isConnected).toBe(true);
  expect(status.textContent).toMatch(/对比已更新.*BRA.*ARG/);
  expect(document.activeElement).toBe(control('swap'));
});

it('语言重绘翻译排除数、无效比分、零场和无交手，保留当前选择', async () => {
  data.matches = [missing];
  const changeLanguage = await routeLanguage();
  await render();
  enter();
  await changeLanguage('en');
  expect(texts('.comparison-empty')).toEqual(Array(2).fill(translations.empty[1]));
  expect(texts('.comparison-excluded')).toEqual(Array(2).fill('Completed matches excluded: 1'));
  expect(one('[role="status"]').textContent).toContain(translations.incomplete[1]);
  expect(texts('.comparison-meetings li')[0]).toMatch(/Jun 11.*Group.*ARG.*Score unavailable.*BRA/s);
  pick('right', 'ESP');
  one('#langToggle').focus();
  await changeLanguage('zh');
  expect(document.activeElement).toBe(one('#langToggle'));
  expect(texts('.comparison-excluded')).toEqual(['未计入 1 场已完赛比赛','未计入 0 场已完赛比赛']);
  expect(texts('.comparison-meetings p')).toEqual([translations.noMeetings[0]]);
  expect(texts('.comparison-name')).toEqual(['ARG','ESP']);
});

it('语言重绘保留失败和重试中的组合，加载完成后恢复可用焦点', async () => {
  const changeLanguage = await routeLanguage();
  await fail();
  control('retry').focus();
  await changeLanguage('en');
  expect(document.activeElement).toBe(control('retry'));
  expect(control('retry').textContent).toBe('Retry');
  expect(one('[role="status"]').textContent).toContain(translations.error[1]);
  const late = Promise.withResolvers();
  fault.respond = () => late.promise;
  control('retry').click();
  const redraw = changeLanguage('zh');
  await vi.waitFor(() => expect(one('[role="status"]').textContent).toContain(translations.loading[0]));
  expect(control('retry')).toBeNull();
  late.resolve(new Response(JSON.stringify([game])));
  await redraw;
  expect(requests('matches')).toBe(3);
  expect(texts('.comparison-name')).toEqual(['BRA','ARG']);
  expect(values('left')).toEqual(loss);
  expect(document.activeElement).toBe(control('right'));
});

const errors = [
  ['网络', () => Promise.reject(new Error('offline'))], ['503', unavailable],
  ['解析', () => new Response('{')], ['结构', () => new Response('null')],
];
async function fail(key = 'matches', respond = unavailable, choose = true) {
  await readRaw();
  enter(choose);
  if (choose) control('swap').click();
  store.clearDataCache();
  fault = { key, respond };
  await render();
  expect(region().textContent).toContain('暂时无法加载对比数据');
  expect(texts('.comparison-name')).toEqual(choose ? ['BRA','ARG'] : ['ARG']);
  expect(all('.team-comparison img').map(el => el.alt)).toEqual(choose ? ['BRA','ARG'] : ['ARG']);
  expect(control('back').textContent).toBe('返回球队详情');
  expect(control('retry').textContent).toBe('重试');
  expect(one('.comparison-row, .comparison-meetings, .comparison-empty')).toBeNull();
}
const requests = key => fetch.mock.calls.filter(([url]) => String(url).endsWith('/'+key+'.json')).length;
for (const key of ['teams','matches']) {
  it.each(errors)('[V013] ' + key + ' 读取失败 %s 后重试恢复原顺序及新比分', async (_, respond) => {
    await fail(key, respond);
    const before = requests(key);
    const retry = control('retry');
    data.matches = [{ ...game, homeScore: 3 }];
    fault = null;
    retry.click();
    retry.click();
    expect(region().querySelector('[role="status"]').textContent).toContain('正在加载对比数据');
    expect(one('.comparison-row')).toBeNull();
    await vi.waitFor(() => expect(values('left')[6]).toBe('3'));
    expect(control('left').value).toBe('BRA');
    expect(control('right').value).toBe('ARG');
    expect(requests(key)).toBe(before + 1);
    expect(document.activeElement).toBe(control('right'));
  });
}
it('[V013] [V014] [V022] 持续 503 返回再打开不展示旧战绩，重试恢复原组合和真实比赛详情', async () => {
  const saved = JSON.stringify({ version: 1, teamCodes: ['ARG'] });
  localStorage.setItem('wc2026-followed-teams', saved);
  await fail();
  const count = requests('matches');
  control('back').click();
  checkDetail();
  expect(document.activeElement).toBe(control('open'));
  expect(one('[data-follow-action="toggle"]').getAttribute('aria-pressed')).toBe('true');
  expect(await store.getMatch(1)).toBeUndefined();
  enter(false);
  function checkError() {
    expect(region().querySelector('[role="status"]').textContent).toBe('暂时无法加载对比数据');
    expect(texts('.comparison-name')).toEqual(['BRA','ARG']);
    expect(control('retry').textContent).toBe('重试');
    expect(document.activeElement).toBe(control('retry'));
    expect(control('back').disabled).toBe(false);
    expect(one('.comparison-row, .comparison-meetings, .comparison-empty, .team-comparison a')).toBeNull();
  }
  if (!control('right').value) pick('right','BRA');
  expect.soft(values('left')).toEqual([]);
  expect.soft(all('.comparison-meetings a').map(a => a.hash)).toEqual([]);
  checkError();
  expect(requests('matches')).toBe(count);
  control('retry').click();
  await vi.waitFor(() => expect(control('retry')).toBeTruthy());
  checkError();
  expect(requests('matches')).toBe(count + 1);
  fault = null;
  data.matches = [{ ...game, homeScore: 3 }];
  control('retry').click();
  await vi.waitFor(() => expect(values('left')[6]).toBe('3'));
  expect(texts('.comparison-name')).toEqual(['BRA','ARG']);
  expect(document.activeElement).toBe(control('right'));
  expect(texts('.comparison-meetings strong')).toEqual(['3:0']);
  expect(control('retry')).toBeNull();
  expect(requests('matches')).toBe(count + 2);
  expect(localStorage.getItem('wc2026-followed-teams')).toBe(saved);
  const link = one('.comparison-meetings a');
  expect(link.hash).toBe('#/match/1');
  await openMeeting(link.hash);
  expect(texts('.team-code')).toEqual(['ARG','BRA']);
  expect(texts('.team-full')).toEqual(['ARG','BRA']);
  expect(texts('.match-detail-score .score-num')).toEqual(['3','0']);
});

it('[V014] 重试中返回并立即重开，复用在途请求，503 后保留组合和重试焦点', async () => {
  await fail();
  const late = Promise.withResolvers();
  fault.respond = () => late.promise;
  control('retry').click();
  await vi.waitFor(() => expect(requests('matches')).toBe(3));
  control('back').click();
  checkDetail();
  enter(false);
  expect(region().querySelector('[role="status"]').textContent).toBe('正在加载对比数据');
  expect(document.activeElement).toBe(region().querySelector('[role="status"]'));
  expect(one('.comparison-row, .comparison-meetings, .comparison-empty')).toBeNull();
  late.resolve(unavailable());
  await vi.waitFor(() => expect(control('retry')).toBeTruthy());
  expect(document.activeElement).toBe(control('retry'));
  expect(texts('.comparison-name')).toEqual(['BRA','ARG']);
  expect(requests('matches')).toBe(3);
  expect(one('.comparison-row, .comparison-meetings, .comparison-empty')).toBeNull();
});

it('[V013] 待选时连续失败、来源缺失均保留重试', async () => {
  await fail('matches', unavailable, false);
  for (const next of [fault,null]) {
    fault = next;
    delete data.teams.ARG;
    control('retry').click();
    await vi.waitFor(() => expect(control('retry')?.disabled).toBe(false));
    expect(texts('.comparison-name')).toEqual(['ARG']);
  }
  data.teams = teams;
  control('retry').click();
  await vi.waitFor(() => expect(control('right')?.value).toBe(''));
  expect(one('.comparison-row')).toBeNull();
});
async function backDuringRedraw() {
  const { addRoute, handleRoute } = await import('../src/router.js');
  addRoute(/^\/team\/(\w+)$/, view);
  data.teams.ARG.name.en = 'Argentina';
  await fail();
  const late = Promise.withResolvers();
  fault.respond = () => late.promise;
  control('retry').click();
  await vi.waitFor(() => expect(requests('matches')).toBe(3));
  let redraw;
  document.addEventListener('langchange', () => {
    redraw = handleRoute({ preserveScroll: true });
  }, { once: true });
  await i18n.setLang('en');
  expect(one('.team-comparison [role="status"]').textContent).toContain(translations.loading[1]);
  control('back').click();
  expect(document.activeElement).toBe(control('open'));
  return { late, redraw, handleRoute };
}

it.each(['成功','失败'])('[V014] [V018] 重试中切换语言并返回，迟到的%s响应不替换英文详情和入口焦点', async outcome => {
  const { late, redraw } = await backDuringRedraw();
  await vi.waitFor(() => expect(control('open').textContent).toBe('Compare teams'));
  const entry = control('open');
  expect(document.activeElement).toBe(entry);
  late.resolve(outcome === '成功' ? new Response('[]') : unavailable());
  await redraw;
  expect(requests('matches')).toBe(3);
  expect(region()).toBeNull();
  expect(one('.team-detail-page').closest('[hidden], [inert]')).toBeNull();
  expect.soft(one('.team-header h2').textContent).toBe('Argentina');
  expect.soft(control('open').textContent).toBe('Compare teams');
  expect(control('open')).toBe(entry);
  expect.soft(document.activeElement === entry).toBe(true);
  expect(texts('.match-card .score-num')).toEqual(['2','0']);
  entry.click();
  pick('right','BRA');
  control('swap').click();
  expect(texts('.comparison-name')).toEqual(['BRA','Argentina']);
  if (outcome === '失败') {
    expect(one('.comparison-row, .comparison-meetings, .comparison-empty')).toBeNull();
    expect(region().querySelector('[role="status"]').textContent).toBe(translations.error[1]);
    expect(control('retry').textContent).toBe('Retry');
  }
});

it('[V014] [V018] 语言重绘中返回后立即转到另一队，旧详情不抢焦点', async () => {
  const { late, redraw, handleRoute } = await backDuringRedraw();
  history.replaceState(null, '', '#/team/ESP');
  fault = null;
  store.clearDataCache();
  expect((await handleRoute()).committed).toBe(true);
  late.resolve(new Response('[]'));
  expect((await redraw).committed).toBe(false);
  expect(region()).toBeNull();
  expect(one('.team-header h2').textContent).toBe('ESP');
  expect(one('.team-header img').alt).toBe('ESP');
  expect(control('open').textContent).toBe('Compare teams');
  expect(document.activeElement).not.toBe(control('open'));
});

it.each(['返回','另一队'])('[V014] 延迟重试时%s不会被旧响应覆盖', async target => {
  await fail();
  const late = Promise.withResolvers();
  fault.respond = () => late.promise;
  control('retry').click();
  await vi.waitFor(() => expect(requests('matches')).toBe(3));
  if (target === '返回') {
    control('back').click();
    checkDetail();
  } else {
    history.replaceState(null,'','#/team/ESP');
    const { addRoute,handleRoute } = await import('../src/router.js');
    addRoute(/^\/team\/(\w+)$/, view);
    fault = null;
    store.clearDataCache();
    await handleRoute();
  }
  late.resolve(new Response('[]'));
  await new Promise(resolve => setTimeout(resolve,10));
  expect(region()).toBeNull();
  expect(one('.team-header h2').textContent).toBe(target === '返回' ? 'ARG' : 'ESP');
  if (target === '返回') {
    expect(document.activeElement).toBe(control('open'));
    enter();
    control('swap').click();
    expect(control('left').value).toBe('BRA');
  }
});
it('[V013] [V014] 持续 503 直接返回保留关注、统计及入口焦点，真实导航进入历届世界杯', async () => {
  data.teams.ARG.stats = { played:1,won:1,goalsFor:2,goalDifference:2,points:3 };
  localStorage.setItem('wc2026-followed-teams',JSON.stringify({version:1,teamCodes:['ARG']}));
  await import('../src/app.js');
  await vi.waitFor(() => expect(one('.team-header')).toBeTruthy());
  const detail = () => {
    checkDetail();
    expect(one('.team-header h2').textContent).toBe('ARG');
    expect(one('.team-header img').alt).toBe('ARG');
    expect(texts('.standings-table td')).toEqual(['1','1','0','0','2','0','+2','3']);
    expect(one('[data-follow-action="toggle"]').getAttribute('aria-pressed')).toBe('true');
  };
  detail();
  enter();
  store.clearDataCache();
  fault = {key:'matches',respond:unavailable};
  const { handleRoute } = await import('../src/router.js');
  await handleRoute({preserveScroll:true});
  expect(region().textContent).toContain('暂时无法加载对比数据');
  const count = requests('matches');
  control('back').click();
  detail();
  expect(document.activeElement).toBe(control('open'));
  expect(requests('matches')).toBe(count);
  one('#navLinks a[href="#/history"]').click();
  await vi.waitFor(() => expect(one('.history-page h2')?.textContent).toBe('历届世界杯'));
  expect(location.hash).toBe('#/history');
  expect(texts('.history-team-chip')).toEqual(['ARGARG','BRABRA']);
  expect(one('.history-prompt').textContent).toBe('选择球队');
  expect(one('#app').textContent).not.toContain('暂时无法加载对比数据');
  expect(region()).toBeNull();
});

const translations = {
  open: ["对比球队","Compare teams"],
  title: ["球队战绩对比","Team record comparison"],
  back: ["返回球队详情","Back to team details"],
  left: ["左侧球队","Left team"],
  right: ["右侧球队","Right team"],
  choose: ["请选择对比球队","Choose a team to compare"],
  swap: ["交换左右","Swap sides"],
  played: ["比赛场次","Matches played"],
  won: ["胜","Wins"],
  drawn: ["平","Draws"],
  lost: ["负","Losses"],
  winRate: ["胜率","Win rate"],
  goalsFor: ["进球","Goals scored"],
  goalsAgainst: ["失球","Goals conceded"],
  goalDifference: ["净胜球","Goal difference"],
  avgFor: ["场均进球","Goals scored per match"],
  avgAgainst: ["场均失球","Goals conceded per match"],
  source: ["本届赛事使用演示快照，非实时或官方赛果","This tournament uses a demo snapshot, not live or official results."],
  rule: ["按各队本届有效完赛统计，含加时，不含点球大战进球。点球决胜计平局。","Each team’s record covers its own completed matches with valid scores, including extra time. Shootout goals are excluded and shootout matches count as draws."],
  better: ["较优","Better"],
  neutral: ["中性","Neutral"],
  empty: ["暂无可统计的完赛数据","No completed matches with valid scores"],
  excluded: ["未计入 {count} 场已完赛比赛","Completed matches excluded: {count}"],
  incomplete: ["数据不完整，暂不判断较优","Incomplete data. No advantage shown."],
  meetings: ["本届已完赛交手","Completed meetings this tournament"],
  noMeetings: ["本届赛事暂无已完赛交手记录","No completed meetings this tournament"],
  date: ["比赛日期","Match date"],
  stage: ["比赛阶段","Stage"],
  extra: ["加时赛","Extra time"],
  pens: ["点球大战","Penalty shootout"],
  unavailablePens: ["点球结果不可用","Shootout result unavailable"],
  unavailableScore: ["比分暂不可用","Score unavailable"],
  details: ["比赛详情","Match details"],
  loading: ["正在加载对比数据","Loading comparison data"],
  error: ["暂时无法加载对比数据","Comparison data is temporarily unavailable"],
  retry: ["重试","Retry"],
  updated: ["对比已更新","Comparison updated"],
};
it.each(['zh','en'])('[V010] 双语文案与计数 %s', async lang => {
  await i18n.setLang(lang);
  for (const [key, pair] of Object.entries(translations)) {
    for (const count of [0,2]) {
      const text = i18n.t('teamComparison.' + key, {count});
      expect(text).toBe(pair[lang === 'zh' ? 0 : 1].replace('{count}', String(count)));
      expect(text).not.toMatch(/teamComparison\.|[{}]/);
    }
  }
});
it('[V010] 读取错误先于代码校验，保留关注与原重试，非法来源无入口', async () => {
  const saved = JSON.stringify({version:1,teamCodes:['BRA']});
  localStorage.setItem('wc2026-followed-teams',saved);
  fault = {key:'matches',respond:unavailable};
  await render('XXX');
  expect(one('[data-follow-action="retry"]')).toBeTruthy();
  expect(localStorage.getItem('wc2026-followed-teams')).toBe(saved);
  fault = null;
  store.clearDataCache();
  for (const code of [undefined,null,'','arg','XXX','ARG<script>',['ARG'],'toString']) {
    one('#app').innerHTML = await view(code);
    expect(control('open')).toBeNull();
    expect(one('a[href="#/teams"]')).toBeTruthy();
  }
});
