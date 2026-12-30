import { expect, it } from 'vitest';
import { createFavoritesController } from '../src/features/match-favorites/controller.js';
import { projectFavorites } from '../src/features/match-favorites/list.js';

const record = (matchId, savedAt) => ({ matchId, savedAt });
const records = [
  record('2', 20), record('10', 20), record('3', 30), record('4', 10),
  record('6', 40), record('5', 40), record('z', 50), record('a', 50),
  record('2', 70), record('2', 20), null, null, { savedAt: 50 }, { matchId: 'b' },
];
const matches = [2, 10, 3, 4, 6, 5].map((id, i) => ({
  id, date: ['2026-07-02', '2026-07-02', '2026-07-02', '2026-07-03'][i],
  home: { code: 'AAA' }, away: { code: 'BBB' }, stage: 'group',
}));

function entries() {
  const controller = createFavoritesController({
    getStorage: () => ({ getItem: () => JSON.stringify({ version: 1, records }) }),
  });
  return controller.initialize(matches).entries;
}

it('[V009] 默认按收藏时间、字符串标识和原始身份逐条排序', () => {
  const source = entries();
  const { rows, validCount, unavailableCount } = projectFavorites(source, matches);
  expect(rows.map(row => row.index)).toEqual([5, 4, 2, 1, 0, 3, 8, 7, 6, 12, 9, 13, 10, 11]);
  expect(rows.map(row => row.matchId)).toEqual(['5','6','3','10','2','4','2','a','z',null,'2','b',null,null]);
  expect([validCount, unavailableCount]).toEqual([6, 8]);
  expect(source.map(row => row.raw)).toEqual(records);
  expect(rows.map(row => row.key)).toEqual(rows.map(({ index }) =>
    JSON.stringify([records[index], [9, 11].includes(index) ? 1 : 0])));
});

it('[V010] 比赛日期降序，同日按收藏时间及标识，缺日期排在失效项前', () => {
  const source = entries();
  const before = structuredClone(source);
  const { rows } = projectFavorites(source, matches, 'date');
  expect(rows.map(row => row.index)).toEqual([3, 2, 1, 0, 5, 4, 8, 7, 6, 12, 9, 13, 10, 11]);
  expect(rows.map(row => row.matchId)).toEqual(['4','3','10','2','5','6','2','a','z',null,'2','b',null,null]);
  expect(rows.map(row => row.key)).toEqual([3, 2, 1, 0, 5, 4, 8, 7, 6, 12, 9, 13, 10, 11].map(i => before[i].key));
  expect(rows.slice(6).every(row => row.match == null)).toBe(true);
  expect(source).toEqual(before);
});

it('日期全部缺失时仍按时间排序，加载不完整时数量未知', () => {
  const undated = matches.map(({ date, ...match }) => match);
  expect(projectFavorites(entries(), undated, 'date').rows.map(row => row.index))
    .toEqual([5, 4, 2, 1, 0, 3, 8, 7, 6, 12, 9, 13, 10, 11]);
  expect(projectFavorites(null, matches)).toBeNull();
  expect(projectFavorites(entries(), null)).toBeNull();
  expect(projectFavorites([{ valid: null }], matches)).toBeNull();
});
