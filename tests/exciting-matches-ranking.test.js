import { describe, expect, it } from 'vitest';
import { buildExcitingMatchRankings } from '../src/features/exciting-matches/ranking.js';

function freezeSnapshot(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeSnapshot(child);
    Object.freeze(value);
  }
  return value;
}

// The snapshot uses the same id, team and score fields. Status is synthetic.
function match(id, home, away, homeScore, awayScore, extra = {}) {
  return {
    id, home: { code: home }, away: { code: away }, homeScore, awayScore,
    date: '2026-06-20', stage: 'group', status: 'finished', ...extra,
  };
}

const teams = freezeSnapshot(Object.fromEntries(
  ['ZZZ', 'CCC', 'BBB', 'AAA', 'LIV', 'SCH', 'BAD'].map(code => [code, { code }]),
));

function rankings(matches) {
  return buildExcitingMatchRankings(freezeSnapshot(matches), teams);
}

const matchRows = entries => entries.map(({ id, value, rank }) => [id, value, rank]);
const teamRows = entries => entries.map(({ code, value, played, rank }) => [code, value, played, rank]);

describe('精彩比赛排行榜', () => {
  it('[V002] 跳过有 0–0 占位比分的未开始比赛', () => {
    const result = rankings([match(1, 'SCH', 'CCC', 0, 0, { status: 'scheduled' })]);
    expect(result).toEqual(rankings([]));
    expect(result.validMatches).toEqual([]);
    expect(result.teamsByGoalsConceded).toEqual([]);
    expect(result.excludedMatchCount).toBe(0);
  });

  it('[V003] 进行中的 2–1 对四榜均无贡献', () => {
    const completed = match(1, 'ZZZ', 'AAA', 0, 0);
    const result = rankings([completed, match(2, 'LIV', 'AAA', 2, 1, { status: 'in_progress' })]);
    expect(result).toEqual(rankings([completed]));
    expect(teamRows(result.teamsByGoals)).toEqual([['ZZZ', 0, 1, 1], ['AAA', 0, 1, 1]]);
  });

  it('[V004] 采用加时后 1–1，双方各进失一球并各计一场', () => {
    const result = rankings([match(9, 'AAA', 'ZZZ', 1, 1, {
      stage: 'knockout', extraTime: true, penaltyShootout: { home: 5, away: 4 },
    })]);
    expect(result.validMatches).toEqual([{
      id: 9, homeCode: 'AAA', awayCode: 'ZZZ', homeScore: 1, awayScore: 1,
      date: '2026-06-20', stage: 'knockout', sourceIndex: 0, totalGoals: 2, margin: 0,
    }]);
    expect(matchRows(result.matchesByGoals)).toEqual([[9, 2, 1]]);
    expect(matchRows(result.matchesByMargin)).toEqual([[9, 0, 1]]);
    const expected = [['ZZZ', 1, 1, 1], ['AAA', 1, 1, 1]];
    expect(teamRows(result.teamsByGoals)).toEqual(expected);
    expect(teamRows(result.teamsByGoalsConceded)).toEqual(expected);
  });

  it('[V009] 四榜逐条符合手算结果，比分差采用绝对值', () => {
    const matches = [match(1, 'ZZZ', 'BBB', 3, 2), match(2, 'BBB', 'CCC', 0, 4),
      match(3, 'AAA', 'ZZZ', 1, 0, { date: '2026-06-19' })];
    const before = structuredClone({ matches, teams });
    const result = rankings(matches);
    expect(matchRows(result.matchesByGoals)).toEqual([[1, 5, 1], [2, 4, 2], [3, 1, 3]]);
    expect(matchRows(result.matchesByMargin)).toEqual([[2, 4, 1], [3, 1, 2], [1, 1, 2]]);
    expect(teamRows(result.teamsByGoals)).toEqual([
      ['CCC', 4, 1, 1], ['ZZZ', 3, 2, 2], ['BBB', 2, 2, 3], ['AAA', 1, 1, 4],
    ]);
    expect(teamRows(result.teamsByGoalsConceded)).toEqual([
      ['CCC', 0, 1, 1], ['AAA', 0, 1, 1], ['ZZZ', 3, 2, 3], ['BBB', 7, 2, 4],
    ]);
    expect(result.validMatches.map(({ id, sourceIndex }) => [id, sourceIndex])).toEqual([[1, 0], [2, 1], [3, 2]]);
    expect({ matches, teams }).toEqual(before);
    expect(Object.keys(teams)).toEqual(Object.keys(before.teams));
  });

  it('[V011] 只有有效完赛的球队可凭 0 失球入榜', () => {
    const result = rankings([match(1, 'SCH', 'LIV', 0, 0, { status: 'scheduled' }), match(2, 'ZZZ', 'AAA', 0, 0)]);
    expect(matchRows(result.matchesByGoals)).toEqual([[2, 0, 1]]);
    expect(teamRows(result.teamsByGoalsConceded)).toEqual([['ZZZ', 0, 1, 1], ['AAA', 0, 1, 1]]);
  });

  it('跨主客场累计 3 进球、1 失球和 2 场，保留球队字典原序', () => {
    const result = rankings([match(1, 'ZZZ', 'AAA', 2, 1), match(2, 'BBB', 'ZZZ', 0, 1)]);
    expect(result.teamTotals).toEqual([
      { code: 'ZZZ', sourceIndex: 0, goals: 3, goalsConceded: 1, played: 2 },
      { code: 'BBB', sourceIndex: 2, goals: 0, goalsConceded: 1, played: 1 },
      { code: 'AAA', sourceIndex: 3, goals: 1, goalsConceded: 2, played: 1 },
    ]);
  });

  it('按日期和同日源顺序打破同值排序，并计算第 11 条的并列名次', () => {
    const scores = [5, 5, 5, 4, 3, 3, 2, 2, 2, 1, 1, 0];
    const matches = scores.map((score, i) => match(i + 1, 'ZZZ', 'AAA', score, 0, {
      date: i === 1 || i === 10 ? '2026-06-19' : '2026-06-20',
    }));
    const expected = [[2, 5, 1], [1, 5, 1], [3, 5, 1], [4, 4, 4], [5, 3, 5], [6, 3, 5],
      [7, 2, 7], [8, 2, 7], [9, 2, 7], [11, 1, 10], [10, 1, 10], [12, 0, 12]];
    const result = rankings(matches);
    expect(matchRows(result.matchesByGoals)).toEqual(expected);
    expect(matchRows(result.matchesByMargin)).toEqual(expected);
    expect(teamRows(result.teamsByGoals)).toEqual([['ZZZ', 33, 12, 1], ['AAA', 0, 12, 2]]);
    expect(teamRows(result.teamsByGoalsConceded)).toEqual([['ZZZ', 0, 12, 1], ['AAA', 33, 12, 2]]);
  });

  it('两场并列第一时下一场排第三，同日保持原序', () => {
    const result = rankings([match(9, 'ZZZ', 'AAA', 2, 1), match(1, 'ZZZ', 'AAA', 1, 2),
      match(4, 'ZZZ', 'AAA', 1, 1)]);
    expect(matchRows(result.matchesByGoals)).toEqual([[9, 3, 1], [1, 3, 1], [4, 2, 3]]);
  });

  it.each([
    ['旧记录有比分 (无完赛状态)', { status: undefined }],
    ['只有点球比分', { homeScore: undefined, awayScore: undefined, penaltyShootout: { home: 5, away: 4 } }],
    ['点球大战记录的主比分未打平，口径无法确认', { penaltyShootout: { home: 5, away: 4 } }],
    ['缺少主队比分', { homeScore: undefined }],
    ['缺少客队比分', { awayScore: undefined }],
    ['空值', { homeScore: null }],
    ['空字符串', { homeScore: '' }],
    ['数字字符串', { homeScore: '1' }],
    ['负数', { homeScore: -1 }],
    ['小数', { homeScore: 1.5 }],
    ['NaN', { homeScore: NaN }],
    ['Infinity', { homeScore: Infinity }],
    ['缺主队', { home: undefined }],
    ['缺客队', { away: undefined }],
    ['主队代码未知', { home: { code: '???' } }],
    ['客队代码未知', { away: { code: 'toString' } }],
    ['双方为同一支球队', { away: { code: 'BAD' } }],
    ['缺比赛 ID', { id: undefined }],
  ])('整场排除%s，任何一方均不累计', (_name, extra) => {
    const valid = match(1, 'AAA', 'ZZZ', 2, 1);
    const invalid = match(2, 'BAD', 'AAA', 2, 1, extra);
    expect(rankings([valid, invalid])).toEqual({ ...rankings([valid]), excludedMatchCount: 1 });
    expect(rankings([invalid])).toEqual({ ...rankings([]), excludedMatchCount: 1 });
  });

  it('没有完赛依据也没有比分的记录不列入候选', () => {
    expect(rankings([match(1, 'AAA', 'ZZZ', undefined, undefined, { status: undefined })])).toEqual(rankings([]));
  });

  it('拒绝无法读取的顶层结构，空快照返回空榜', () => {
    expect(() => buildExcitingMatchRankings({}, teams)).toThrow(TypeError);
    expect(() => buildExcitingMatchRankings([], null)).toThrow(TypeError);
    expect(() => buildExcitingMatchRankings([], [])).toThrow(TypeError);
    expect(() => buildExcitingMatchRankings([], '')).toThrow(TypeError);
    expect(buildExcitingMatchRankings([], {})).toEqual({
      validMatches: [], teamTotals: [], matchesByGoals: [], matchesByMargin: [],
      teamsByGoals: [], teamsByGoalsConceded: [], excludedMatchCount: 0,
    });
  });
});
