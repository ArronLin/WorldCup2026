// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import zhDictionary from '../public/i18n/zh.json';
import enDictionary from '../public/i18n/en.json';
import { getLang, setLang, t } from '../src/i18n.js';

const copy = [
  ["nav.excitingMatches", "精彩比赛", "Exciting Matches"],
  ["excitingMatches.title", "精彩比赛", "Exciting Matches"],
  ["excitingMatches.tabs", "排行榜", "Rankings"],
  ["excitingMatches.matchGoals", "进球最多的比赛", "Highest-scoring matches"],
  ["excitingMatches.matchMargin", "比分差距最大的比赛", "Largest winning margins"],
  ["excitingMatches.teamGoals", "进球最多的球队", "Teams with the most goals"],
  ["excitingMatches.teamConceded", "失球最少的球队", "Teams with the fewest goals conceded"],
  ["excitingMatches.snapshot", "赛事数据快照，非实时赛果", "Tournament snapshot, not live results"],
  ["excitingMatches.empty", "暂无已结束比赛数据", "No completed match data available"],
  ["excitingMatches.incomplete", "部分比赛数据不完整，未计入排名", "Some matches have incomplete data and were excluded from the rankings"],
  ["excitingMatches.loadError", "排行榜暂时无法加载", "Rankings are temporarily unavailable"],
  ["excitingMatches.matchDetails", "比赛详情", "Match details"],
  ["excitingMatches.expandAll", "展开全部", "Show all"],
  ["excitingMatches.collapse", "收起", "Collapse"],
];

const formattedCopy = [
  {
    key: 'excitingMatches.rank',
    templates: ["第 {rank} 名", "Rank {rank}"],
    examples: [
      [{ rank: 1 }, "第 1 名", "Rank 1"],
      [{ rank: 2 }, "第 2 名", "Rank 2"],
      [{ rank: 10 }, "第 10 名", "Rank 10"],
      [{ rank: 12 }, "第 12 名", "Rank 12"],
    ],
  },
  {
    key: 'excitingMatches.totalGoals',
    templates: ["总进球 {value}", "Total goals: {value}"],
    examples: [
      [{ value: 1 }, "总进球 1", "Total goals: 1"],
      [{ value: 2 }, "总进球 2", "Total goals: 2"],
      [{ value: 10 }, "总进球 10", "Total goals: 10"],
      [{ value: 12 }, "总进球 12", "Total goals: 12"],
    ],
  },
  {
    key: 'excitingMatches.winningMargin',
    templates: ["比分差 {value}", "Goal difference: {value}"],
    examples: [
      [{ value: 1 }, "比分差 1", "Goal difference: 1"],
      [{ value: 2 }, "比分差 2", "Goal difference: 2"],
      [{ value: 10 }, "比分差 10", "Goal difference: 10"],
      [{ value: 12 }, "比分差 12", "Goal difference: 12"],
    ],
  },
  {
    key: 'excitingMatches.goalsScored',
    templates: ["累计进球 {value}", "Goals scored: {value}"],
    examples: [
      [{ value: 1 }, "累计进球 1", "Goals scored: 1"],
      [{ value: 2 }, "累计进球 2", "Goals scored: 2"],
      [{ value: 10 }, "累计进球 10", "Goals scored: 10"],
      [{ value: 12 }, "累计进球 12", "Goals scored: 12"],
    ],
  },
  {
    key: 'excitingMatches.goalsConceded',
    templates: ["累计失球 {value}", "Goals conceded: {value}"],
    examples: [
      [{ value: 1 }, "累计失球 1", "Goals conceded: 1"],
      [{ value: 2 }, "累计失球 2", "Goals conceded: 2"],
      [{ value: 10 }, "累计失球 10", "Goals conceded: 10"],
      [{ value: 12 }, "累计失球 12", "Goals conceded: 12"],
    ],
  },
  {
    key: 'excitingMatches.completedMatches',
    templates: ["完赛 {count} 场", "Completed matches: {count}"],
    examples: [
      [{ count: 1 }, "完赛 1 场", "Completed matches: 1"],
      [{ count: 2 }, "完赛 2 场", "Completed matches: 2"],
      [{ count: 10 }, "完赛 10 场", "Completed matches: 10"],
      [{ count: 12 }, "完赛 12 场", "Completed matches: 12"],
    ],
  },
  {
    key: 'excitingMatches.shownCount',
    templates: ["已显示 {shown} / {total} 条", "Showing {shown} of {total}"],
    examples: [
      [{ shown: 1, total: 2 }, "已显示 1 / 2 条", "Showing 1 of 2"],
      [{ shown: 2, total: 10 }, "已显示 2 / 10 条", "Showing 2 of 10"],
      [{ shown: 10, total: 12 }, "已显示 10 / 12 条", "Showing 10 of 12"],
      [{ shown: 12, total: 12 }, "已显示 12 / 12 条", "Showing 12 of 12"],
    ],
  },
];

describe.each(['zh', 'en'])('精彩比赛词典 %s', (lang) => {
  const languageColumn = lang === 'zh' ? 0 : 1;
  const dictionary = lang === 'zh' ? zhDictionary : enDictionary;

  beforeEach(async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => ({
      ok: url === `i18n/${lang}.json`,
      json: async () => dictionary,
    })));
    await setLang(lang);
    expect(getLang()).toBe(lang);
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each(copy)('%s 与约定文案一致', (key, zh, en) => {
    const expected = [zh, en][languageColumn];
    expect(dictionary[key]).toBe(expected);
    expect(t(key)).toBe(expected);
  });

  it.each(formattedCopy)('$key 的模板、占位符及四组插值正确', ({ key, templates, examples }) => {
    expect(dictionary[key]).toBe(templates[languageColumn]);
    for (const [vars, zh, en] of examples) {
      expect(t(key, vars)).toBe([zh, en][languageColumn]);
    }
  });
});
