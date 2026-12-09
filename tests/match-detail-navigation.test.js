// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import zh from '../public/i18n/zh.json';
import en from '../public/i18n/en.json';
import snapshot from '../public/data/matches.json';
import teams from '../public/data/teams.json';
import { setLang } from '../src/i18n.js';
import matchDetailView from '../src/views/match-detail.js';
import { getMatch, getMatches, getTeams } from '../src/store.js';

vi.mock('../src/store.js', () => ({ getMatch: vi.fn(), getMatches: vi.fn(), getTeams: vi.fn() }));

const fixture = (id, date = '2026-06-12', stage = 'group') => ({
  id, date, stage, home: { code: 'AAA', name: 'Alpha', nameZh: '甲队' },
  away: { code: 'BBB', name: 'Beta', nameZh: '乙队' },
});
const unordered = [fixture(11, '2026-06-12', 'final'), fixture(2, '2026-07-12'), fixture(7, '2026-06-20', 'round-of-32')];

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn(async url => ({ ok: true, json: async () => url === 'i18n/en.json' ? en : zh })));
  await setLang('zh');
  getTeams.mockResolvedValue(teams);
});
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

async function assertNavigation(matches, id, prev, next) {
  const original = structuredClone(matches);
  getMatches.mockResolvedValue(matches);
  getMatch.mockResolvedValue(matches.find(match => match.id === id));
  document.body.innerHTML = await matchDetailView(String(id));
  const hero = document.querySelector('.match-detail-hero');
  expect(hero).not.toBeNull();
  const nav = document.querySelector('.match-detail-navigation');
  const expected = [prev, next].filter(value => value != null).map(value => `#/match/${value}`);
  expect([...document.querySelectorAll('a[href^="#/match/"]')].map(a => a.getAttribute('href'))).toEqual(expected);
  if (expected.length) {
    expect(hero.nextElementSibling).toBe(nav);
    expect(nav.querySelectorAll('a')).toHaveLength(expected.length);
    expect(nav.querySelector('[aria-disabled], button, [disabled]')).toBeNull();
  } else {
    expect(nav).toBeNull();
  }
  expect(matches).toEqual(original);
}

it('[V001] 无序缺号与跨阶段', async () => assertNavigation(unordered, 7, 2, 11));
it('同时显示上一场和下一场时，返回赛程链接仍然唯一', async () => {
  await assertNavigation(unordered, 7, 2, 11);
  const returnLinks = document.querySelectorAll('.match-detail-page .back-link');
  expect(returnLinks).toHaveLength(1);
  expect(returnLinks[0].getAttribute('href')).toBe('#/schedule');
});
it('[V002] 跨位数编号', async () => assertNavigation([fixture(100), fixture(9), fixture(10)], 10, 9, 100));
it('[V005] 时间逆序仍按编号', async () => assertNavigation(unordered, 7, 2, 11));
it('[V006] 完整快照独立排序逐场核对', async () => {
  expect(snapshot.length).toBeGreaterThan(1);
  const sorted = [...snapshot].sort((a, b) => a.id - b.id);
  for (const [index, match] of sorted.entries()) {
    await assertNavigation(snapshot, match.id, sorted[index - 1]?.id, sorted[index + 1]?.id);
  }
  console.info(`完整快照：${sorted.length} 场，${sorted.length * 2} 个方向，0 个不一致`);
});
it('[V009] 首场仅下一场', async () => assertNavigation(unordered, 2, undefined, 7));
it('[V010] 末场仅上一场', async () => assertNavigation(unordered, 11, 7, undefined));
it('[V011] 单场无导航容器且保留详情', async () => assertNavigation([fixture(7)], 7));
it('不存在比赛仍显示返回链接', async () => {
  getMatch.mockResolvedValue(undefined);
  document.body.innerHTML = await matchDetailView(999);
  expect(document.querySelector('a[href="#/schedule"]')).not.toBeNull();
  expect(document.querySelector('.match-detail-navigation')).toBeNull();
});

// Synthetic names exercise dictionary priority, fallback and literal display text.
const localizedMatches = [
  { ...fixture(2), home: { code: 'AAA', name: 'Ignored', nameZh: 'Ignored' }, away: { code: 'TBD', name: 'Winner <A> & B', nameZh: '\u80dc\u8005 <A> & B' } },
  fixture(7),
  { ...fixture(11), home: { code: 'PART', name: 'Gamma', nameZh: '\u4e19\u961f' }, away: { code: 'BBB', name: 'Delta', nameZh: '\u4e01\u961f' } },
];
const localTeams = { AAA: { name: { en: 'Alpha', zh: '\u7532\u961f' } }, PART: {} };
const labels = {
  zh: { 2: ['\u4e0a\u4e00\u573a', '\u7532\u961f', '\u80dc\u8005 <A> & B'], 11: ['\u4e0b\u4e00\u573a', '\u4e19\u961f', '\u4e01\u961f'] },
  en: { 2: ['Previous match', 'Alpha', 'Winner <A> & B'], 11: ['Next match', 'Gamma', 'Delta'] },
};
async function renderLocalized(id) {
  getTeams.mockResolvedValue(localTeams);
  getMatches.mockResolvedValue(localizedMatches);
  getMatch.mockResolvedValue(localizedMatches.find(m => m.id === id));
  document.body.innerHTML = await matchDetailView(id);
}
async function checkLabel(lang, id) {
  await setLang(lang);
  await renderLocalized(7);
  const [direction, home, away] = labels[lang][id];
  const anchor = document.querySelector(`nav a[href="#/match/${id}"]`);
  expect(anchor.textContent).toBe(`${direction} \u00b7 ${home} vs ${away}`);
  expect(anchor.children).toHaveLength(0);
  expect(document.querySelectorAll('[data-copy-match-field="home"], [data-copy-match-field="away"]')).toHaveLength(2);
  expect(document.querySelector('[data-match-snapshot]').textContent).toBe((lang === 'zh' ? zh : en)['match.calendar.snapshot']);
  await renderLocalized(id);
  expect([...document.querySelectorAll('[data-copy-match-field="home"], [data-copy-match-field="away"]')].map(n => n.textContent)).toEqual([home, away]);
}
it('[V012] zh previous', () => checkLabel('zh', 2));
it('[V013] zh next', () => checkLabel('zh', 11));
it('[V014] en previous', () => checkLabel('en', 2));
it('[V015] en next', () => checkLabel('en', 11));
it('[V018] zh undecided position and snapshot', () => checkLabel('zh', 2));
it('[V019] en undecided position and snapshot', () => checkLabel('en', 2));
