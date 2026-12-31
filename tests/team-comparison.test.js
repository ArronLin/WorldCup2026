import { expect, it } from 'vitest';
import { matches, teams } from './fixtures/follow-teams.js';
import { compareTeams } from '../src/features/team-comparison/model.js';

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function snapshot(records) {
  return freeze(structuredClone({ status: 'ready', teams, matches: records }));
}

function match(id, home, away, homeScore, awayScore, fields = {}) {
  return {
    ...matches[0], id, status: 'finished', home: { code: home }, away: { code: away },
    homeScore, awayScore, ...fields,
  };
}

function compare(records) {
  return compareTeams(snapshot(records), 'ARG', 'BRA');
}

it('[V001] 只统计本队各阶段明确完赛的比赛，保持输入和顺序', () => {
  const data = snapshot([
    ...matches.map(m => ({ ...m, status: 'finished' })),
    { ...matches[0], id: 4 },
    ...['scheduled', 'in_progress', 'unknown'].map((status, i) => ({
      ...matches[0], id: 5 + i, status,
    })),
  ]);
  const before = structuredClone(data);
  const result = compareTeams(data, 'ARG', 'BRA');
  expect(result).toMatchObject({
    left: { code: 'ARG', played: 2, won: 1, drawn: 1, lost: 0, excluded: 0 },
    right: { code: 'BRA', played: 2, won: 0, drawn: 0, lost: 2, excluded: 0 },
  });
  for (const team of [result.left, result.right]) {
    expect(team.played).toBe(team.won + team.drawn + team.lost);
  }
  expect(data).toEqual(before);
});

it('[V003] 加时 2:1 只计一次，双方胜负和进失球相反', () => {
  expect(compare([match(0, 'BRA', 'ARG', 2, 1, { extraTime: true })])).toMatchObject({
    left: { played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 1, goalsAgainst: 2 },
    right: { played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 2, goalsAgainst: 1 },
  });
});

const keys = ['played', 'won', 'drawn', 'lost', 'winRate', 'goalsFor', 'goalsAgainst',
  'goalDifference', 'avgFor', 'avgAgainst'];

function sample(code, count, start) {
  return Array.from({ length: count }, (_, i) => match(start + i, code, 'ESP', i === 0 ? 1 : 0, 0));
}

function row(result, key) {
  return result.rows?.find(item => item.key === key);
}

it('[V002] 三场主客换算，点球决胜计平，十项逐一对照手算值', () => {
  const result = compare([
    match(1, 'ARG', 'BRA', 2, 0),
    match(2, 'ESP', 'ARG', 1, 1),
    match(3, 'ARG', 'BRA', 2, 2, { extraTime: true, penaltyShootout: { home: 4, away: 3 } }),
  ]);
  expect(result.left).toEqual({
    code: 'ARG', played: 3, won: 1, drawn: 2, lost: 0, winRate: 33.3, goalsFor: 5,
    goalsAgainst: 3, goalDifference: 2, avgFor: 1.67, avgAgainst: 1, excluded: 0,
  });
  expect(result.rows.map(r => r.key)).toEqual(keys);
  expect(result.rows.map(r => r.left.display)).toEqual(
    ['3', '1', '2', '0', '33.3%', '5', '3', '+2', '1.67', '1.00']);
});

it('[V004] 各用本队分母，百分比和场均值在半数处进一，净胜球零无符号', () => {
  const records = [...sample('ARG', 16, 1), ...sample('BRA', 8, 17)];
  records[1].awayScore = 1;
  const result = compare(records);
  expect(row(result, 'winRate')).toMatchObject({ left: { display: '6.3%' }, right: { display: '12.5%' } });
  expect(row(result, 'avgFor').right.display).toBe('0.13');
  expect(row(result, 'goalDifference').left.display).toBe('0');
  expect(row(result, 'played').left.display).toBe('16');
});

it('[V005] 分项取大或取小，场次和平局中性，交换后优势归属不变', () => {
  const data = snapshot([
    match(1, 'ARG', 'ESP', 2, 1), match(2, 'BRA', 'ESP', 1, 3),
    match(3, 'ESP', 'BRA', 0, 0),
  ]);
  const a = compareTeams(data, 'ARG', 'BRA');
  const b = compareTeams(data, 'BRA', 'ARG');
  expect(a.rows?.map(r => r.betterCode)).toEqual(
    [null, 'ARG', null, 'ARG', 'ARG', 'ARG', 'ARG', 'ARG', 'ARG', 'ARG']);
  expect(b.rows).toEqual(a.rows.map(r => ({ ...r, left: r.right, right: r.left })));
  expect(b.left).toEqual(a.right);
  expect(b.right).toEqual(a.left);
  expect(a).not.toHaveProperty('betterCode');
});

it('[V006] 45 场与 46 场各一胜，显示 2.2% 时等长且中性', () => {
  const result = compare([...sample('ARG', 45, 1), ...sample('BRA', 46, 46)]);
  const side = { display: '2.2%', length: 1, start: 0 };
  expect(row(result, 'winRate')).toMatchObject({ left: side, right: side, betterCode: null });
});

function checkTracks(rows) {
  for (const { left, right } of rows) {
    for (const { start, length } of [left, right]) {
      expect(Number.isFinite(start) && Number.isFinite(length)).toBe(true);
      expect(start).toBeGreaterThanOrEqual(0);
      expect(length).toBeGreaterThanOrEqual(0);
      expect(start + length).toBeLessThanOrEqual(1);
    }
  }
}

it('[V007] 共用尺度，双零空条，净胜球 -2 与 +4 从中线反向延展', () => {
  const { rows } = compare([match(1, 'ARG', 'ESP', 2, 4), match(2, 'BRA', 'ESP', 4, 0)]);
  expect(rows).toBeDefined();
  expect(rows[5]).toMatchObject({ left: { start: 0, length: 0.5 }, right: { start: 0, length: 1 } });
  expect(rows[2]).toMatchObject({ left: { length: 0 }, right: { length: 0 }, betterCode: null });
  expect(rows[7]).toMatchObject({
    left: { display: '-2', start: 0.25, length: 0.25 },
    right: { display: '+4', start: 0.5, length: 0.5 }, betterCode: 'BRA',
  });
  checkTracks(rows);
});

it('[V007] 一队或两队零场时保留七个零和三个空值，十项均中性', () => {
  for (const records of [[], sample('ARG', 1, 1), sample('BRA', 1, 1)]) {
    const result = compare(records);
    expect(result.rows).toHaveLength(10);
    for (const side of ['left', 'right']) {
      if (records[0]?.home.code === result[side].code) continue;
      expect(keys.map(k => result[side][k])).toEqual([0, 0, 0, 0, null, 0, 0, 0, null, null]);
      expect(result.rows.map(r => r[side].display)).toEqual(['0', '0', '0', '0', '—', '0', '0', '0', '—', '—']);
      expect(result.rows.every(r => r[side].length === 0)).toBe(true);
    }
    expect(result.rows.every(r => r.betterCode === null)).toBe(true);
    checkTracks(result.rows);
  }
});

it('[V001] 拒绝未就绪快照、无效字典和伪造或重复的球队选择', () => {
  const ready = snapshot([]);
  const inherited = Object.assign(Object.create({ ARG: teams.ARG }), { BRA: teams.BRA });
  for (const data of [
    null, { ...ready, status: 'error' }, { ...ready, matches: {} }, { ...ready, teams: null },
    { ...ready, teams: [] }, { ...ready, teams: inherited },
    { ...ready, teams: { ...teams, ARG: teams.ESP } },
  ]) {
    expect(compareTeams(data, 'ARG', 'BRA')).toBeNull();
  }
  for (const code of ['ARG', 'XYZ', 'arg', '', null, ['BRA'], 'constructor']) {
    expect(compareTeams(ready, 'ARG', code)).toBeNull();
  }
});

it('[V008] 主客两侧的异常主分均整场排除，保留有效统计并暂停判优', () => {
  const valid = match(1, 'ARG', 'BRA', 3, 1);
  const before = compare([valid]);
  const invalid = [undefined, null, '', '2', false, true, -1, 0.25, NaN, Infinity, -Infinity,
    Number.MAX_SAFE_INTEGER + 1, {}, []];
  for (const field of ['homeScore', 'awayScore']) {
    for (const score of invalid) {
      const bad = match(2, 'ARG', 'BRA', 2, 1, { [field]: score, score: '2–1' });
      if (score === undefined) delete bad[field];
      const result = compare([valid, bad]);
      expect(result.left, field + '=' + String(score)).toEqual({ ...before.left, excluded: 1 });
      expect(result.right).toEqual({ ...before.right, excluded: 1 });
      expect(result.meetings[1]).toMatchObject({ id: 2, scoreAvailable: false, homeScore: null, awayScore: null });
      expect(result.rows.every(r => r.betterCode === null)).toBe(true);
    }
  }
});

it('[V008] 仅有点球、非平主分附点球或比分混杂时不补分，全部异常时仍计排除', () => {
  const shootout = { home: 4, away: 3 };
  const result = compare([
    match(1, 'ARG', 'BRA', null, null, { penaltyShootout: shootout }),
    match(2, 'BRA', 'ARG', 1, 2, { penaltyShootout: shootout }),
    match(3, 'ARG', 'BRA', 1, 1, { penaltyShootout: '1:1 (4:3)' }),
    match(4, 'BRA', 'ARG', 2, 2, { penaltyShootout: { homeScore: 2, awayScore: 2, ...shootout } }),
  ]);
  for (const team of [result.left, result.right]) {
    expect(team).toMatchObject({ played: 0, excluded: 4, goalsFor: 0, goalsAgainst: 0, winRate: null });
  }
  expect(result.rows.every(r => r.betterCode === null)).toBe(true);
});

it('[V008] 仅向可识别的相关队记排除，无关异常不影响判优', () => {
  const valid = match(0, 'BRA', 'ARG', 1, 0);
  const unrelated = match(1, 'ESP', 'FRA', null, 0);
  const data = { ...snapshot([valid, unrelated]), teams: { ...teams, FRA: { code: 'FRA' } } };
  expect(compareTeams(data, 'ARG', 'BRA')).toEqual(compare([valid]));
  const bad = [
    match(2, 'ARG', 'ESP', 1, null), match(3, 'ARG', 'ARG', 2, 1),
    match(4, 'XXX', 'ARG', 1, 0), match(5, 'ARG', 'ESP', 1, 0, { away: null }),
    match(6, 'ESP', 'ARG', 1, 0, { home: {} }),
  ];
  const result = compare([valid, ...bad, null, {}]);
  expect(result.left).toEqual({ ...compare([valid]).left, excluded: 5 });
  expect(result.right).toEqual(compare([valid]).right);
  const swapped = compareTeams(snapshot([valid, ...bad]), 'BRA', 'ARG');
  expect(swapped.right).toEqual(result.left);
  expect(swapped.left).toEqual(result.right);
  expect(swapped.rows.every(r => r.betterCode === null)).toBe(true);
  expect(result.rows.every(r => r.betterCode === null)).toBe(true);
});

it('[V008] 无效 ID 逐条排除，重复 ID 按同一场对每支相关队只排除一次', () => {
  const records = [undefined, null, -1, 1.5, '3', Number.MAX_SAFE_INTEGER + 1]
    .map(id => match(id, 'ARG', 'BRA', 2, 1));
  const result = compare([
    ...records, match(7, 'ARG', 'BRA', 2, 0), match(7, 'BRA', 'ARG', 1, 0),
    match(8, 'ESP', 'ARG', 2, 0), match(8, 'BRA', 'ESP', 3, 1),
  ]);
  expect(result.left).toMatchObject({ played: 0, excluded: 8 });
  expect(result.right).toMatchObject({ played: 0, excluded: 8 });
});

it('[V009] 交手日期倒序、同日原序，保留主客、阶段、加时和独立点球', () => {
  const data = snapshot([
    match(1, 'ARG', 'BRA', 2, 0),
    match(7, 'BRA', 'ARG', 2, 2, {
      date: '2026-07-19', stage: 'knockout', round: 'final', group: null,
      extraTime: true, penaltyShootout: { home: 4, away: 3 },
    }),
    match(5, 'ARG', 'BRA', null, 1, { date: '2026-07-19' }),
    match(2, 'BRA', 'ARG', 2, 1, { date: '2026-06-12', extraTime: true }),
    match(3, 'ESP', 'ARG', 1, 1),
    match(4, 'ARG', 'BRA', 1, 0, { status: 'in_progress' }),
    match(6, 'BRA', 'ARG', 2, 2, { status: 'scheduled' }),
    { ...matches[0], id: 8 },
  ]);
  const before = structuredClone(data);
  const result = compareTeams(data, 'ARG', 'BRA');
  expect(result.meetings).toMatchObject([
    {
      id: 7, date: '2026-07-19', stage: 'knockout', group: null, round: 'final',
      home: { code: 'BRA' }, away: { code: 'ARG' }, homeScore: 2, awayScore: 2,
      scoreAvailable: true, extraTime: true, penaltyShootout: { home: 4, away: 3 },
    },
    {
      id: 5, date: '2026-07-19', stage: 'group', group: 'A', home: { code: 'ARG' },
      away: { code: 'BRA' }, scoreAvailable: false, homeScore: null, awayScore: null,
      extraTime: false, penaltyShootout: null,
    },
    {
      id: 2, date: '2026-06-12', stage: 'group', group: 'A', home: { code: 'BRA' },
      away: { code: 'ARG' }, scoreAvailable: true, homeScore: 2, awayScore: 1,
      extraTime: true, penaltyShootout: null,
    },
    {
      id: 1, date: '2026-06-11', stage: 'group', group: 'A', home: { code: 'ARG' },
      away: { code: 'BRA' }, scoreAvailable: true, homeScore: 2, awayScore: 0,
      extraTime: false, penaltyShootout: null,
    },
  ]);
  expect(compareTeams(data, 'BRA', 'ARG').meetings).toEqual(result.meetings);
  expect(result.left).toMatchObject({ played: 4, excluded: 1 });
  expect(result.right).toMatchObject({ played: 3, excluded: 1 });
  expect(data).toEqual(before);
});

it('[V009] 平局主分明确时区分无点球、点球胜负明确和细节不可用', () => {
  const details = [null, { home: 0, away: 1 }, {}, { home: 2 }, { home: 3, away: 3 },
    { home: -1, away: 0 }, { home: 1, away: '2' }, { home: 1, away: 2.5 }];
  const result = compare(details.map((penaltyShootout, i) =>
    match(i, 'ARG', 'BRA', 1, 1, { extraTime: true, penaltyShootout })));
  expect(result.meetings).toHaveLength(8);
  expect(result.meetings[0]).toMatchObject({ penaltyShootout: null, penaltyUnavailable: false });
  expect(result.meetings[1]).toMatchObject({ penaltyShootout: { home: 0, away: 1 }, penaltyUnavailable: false });
  for (const m of result.meetings.slice(2)) {
    expect(m).toMatchObject({
      scoreAvailable: true, homeScore: 1, awayScore: 1, penaltyShootout: null, penaltyUnavailable: true,
    });
  }
  for (const team of [result.left, result.right]) {
    expect(team).toMatchObject({ drawn: 8, played: 8, goalsFor: 8, goalsAgainst: 8, excluded: 0 });
  }
});

it('[V009] 非完赛、自赛、未知对手和无法唯一定位的 ID 均不生成交手', () => {
  const result = compare([
    match(0, 'ARG', 'ARG', 0, 0), match(2, 'ARG', 'BRA', 0, 1), match(2, 'ESP', 'BRA', 1, 2),
    match(-1, 'BRA', 'ARG', 1, 0), match(3, 'ARG', 'XXX', 0, 0),
    match(4, 'ARG', 'BRA', 0, 0, { status: 'scheduled' }),
    match(5, 'BRA', 'ARG', 0, 1, { status: 'in_progress' }),
  ]);
  expect(result.meetings).toEqual([]);
});

it('[V009] 无效日历日不冒充真实日期，保留已确认交手和有效比分', () => {
  const result = compare([
    match(1, 'BRA', 'ARG', 0, 0, { date: '2026-02-29' }), match(2, 'ARG', 'BRA', 1, 0),
    match(3, 'ARG', 'BRA', 2, 1, { date: null }), match(4, 'ARG', 'BRA', 1, 2, { date: '' }),
  ]);
  expect(result.meetings?.map(m => [m.id, m.date])).toEqual([[2, '2026-06-11'], [1, null], [3, null], [4, null]]);
  expect(result.left.played).toBe(4);
});

it('[V009] 随包快照第 1 场与现有比赛详情使用同一主客和比分', async () => {
  const { default: teams } = await import('../public/data/teams.json');
  const { default: matches } = await import('../public/data/matches.json');
  const result = compareTeams({ status: 'ready', teams, matches }, 'RSA', 'MEX');
  expect(result.meetings).toMatchObject([{
    id: 1, home: { code: 'MEX' }, away: { code: 'RSA' }, scoreAvailable: true, homeScore: 2, awayScore: 0,
  }]);
  expect(Object.keys(result).sort()).toEqual(['left', 'meetings', 'right', 'rows']);
});

it('[V004] 合法安全整数相加越过精度边界时，累计值、净胜球和场均值仍精确', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const result = compare([match(1, 'ARG', 'BRA', max, max), match(2, 'ARG', 'BRA', 2, 1)]);
  expect(result.left.goalDifference).toBe(1);
  expect(row(result, 'goalsFor')).toMatchObject({
    left: { display: '9007199254740993' }, right: { display: '9007199254740992' }, betterCode: 'ARG',
  });
  expect(row(result, 'avgFor')).toMatchObject({
    left: { display: '4503599627370496.50' }, right: { display: '4503599627370496.00' }, betterCode: 'ARG',
  });
  checkTracks(result.rows);
});

it('[V005] 胜率和失球可由不同球队占优，失球条仍按实际数值绘制', () => {
  const result = compare([
    match(1, 'ARG', 'ESP', 1, 0), match(2, 'ESP', 'ARG', 1, 0), match(3, 'BRA', 'ESP', 3, 2),
  ]);
  expect(result.rows.map(r => r.betterCode)).toEqual(
    [null, null, null, 'BRA', 'BRA', 'BRA', 'ARG', 'BRA', 'BRA', 'ARG']);
  expect(row(result, 'goalsAgainst')).toMatchObject({
    left: { display: '1', length: 0.5 }, right: { display: '2', length: 1 },
  });
  expect(row(result, 'avgAgainst')).toMatchObject({
    left: { display: '0.50', length: 0.25 }, right: { display: '2.00', length: 1 },
  });
});
