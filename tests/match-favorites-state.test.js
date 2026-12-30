import { expect, it } from 'vitest';
import { decodeFavorites, favoriteEntries } from '../src/features/match-favorites/state.js';
import { createBrowserStorage } from '../src/browser-storage.js';

const matches = [{ id: 1 }, { id: 2, date: null }];
const collection = records => ({ version: 1, records });

it('缺键表示空集合，损坏的集合不能当作空集合', () => {
  expect(decodeFavorites(null)).toEqual(collection([]));
  for (const text of ['', '{', 'null', '[]', '{}', '{"version":1,"records":{}}',
    '{"version":"1","records":[]}', '{"version":2,"records":[]}']) {
    expect(decodeFavorites(text)).toBeNull();
  }
});

it('混合历史数据按原值保留，只有规范标识和非负安全整数时间能关联比赛', () => {
  const records = [
    { matchId: '1', savedAt: 0 }, { matchId: '2', savedAt: Number.MAX_SAFE_INTEGER },
    ...[null, 1, '', ' ', '01', ' 1', '3', ['1']].map(matchId => ({ matchId, savedAt: 1 })),
    ...[-1, 0.5, 2 ** 53, '1', null, true].map(savedAt => ({ matchId: '1', savedAt })),
    {}, null, '1', [], { matchId: '2' }, { savedAt: 0 },
  ];
  const parsed = decodeFavorites(JSON.stringify(collection(records)));
  expect(parsed).toEqual(collection(records));
  const entries = favoriteEntries(parsed, matches);
  expect(entries.map(e => e.raw)).toEqual(records);
  expect(entries.filter(e => e.valid).map(e => e.matchId)).toEqual(['1', '2']);
  expect(entries.slice(2).every(e => e.valid === false)).toBe(true);
  expect(entries.at(-2)).toMatchObject({ matchId: '2', savedAt: null });
  expect(entries.at(-1)).toMatchObject({ matchId: null, savedAt: 0 });
  expect(favoriteEntries(parsed, null).every(e => e.valid === null)).toBe(true);
});

it('同场采用最早时间，同时间取首条，同值条目按出现次序定位', () => {
  const first = { matchId: '1', savedAt: 2 };
  const records = [{ ...first, savedAt: 3 }, first, null, first, null];
  const entries = favoriteEntries(collection(records), matches);
  expect(entries.map(e => e.valid)).toEqual([false, true, false, false, false]);
  expect(new Set(entries.map(e => e.key)).size).toBe(5);
  const shifted = favoriteEntries(collection([{}, ...records]), matches);
  expect(shifted.slice(1).map(e => e.key)).toEqual(entries.map(e => e.key));
});

it('仅显式启用时返回安全原因码，不泄露异常文本', () => {
  for (const [name, reason] of [['SecurityError', 'denied'], ['QuotaExceededError', 'quota'], ['Other', 'unknown']]) {
    const denied = () => { throw new DOMException('private', name); };
    expect(createBrowserStorage(denied).read('x')).toEqual({ ok: false });
    const storage = createBrowserStorage(denied, { reasons: true });
    expect(storage.read('x')).toEqual({ ok: false, reason });
    expect(storage.write('x', 'y')).toEqual({ ok: false, reason });
  }
});
