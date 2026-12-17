// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import zh from '../public/i18n/zh.json';
import en from '../public/i18n/en.json';
import snapshot from '../public/data/standings.json';
import { setLang, t } from '../src/i18n.js';
import { getStandings } from '../src/store.js';
import standingsView from '../src/views/group-standings.js';

vi.mock('../src/store.js', async (importOriginal) => ({
  ...await importOriginal(),
  getStandings: vi.fn(),
}));

const columns = [
  { key: 'points', index: 9, label: 'standings.pts', direction: 'descending', first: ['BRA', 'JPN', 'CAN', 'ARG'], second: ['ARG', 'JPN', 'CAN', 'BRA'] },
  { key: 'goalsFor', index: 6, label: 'standings.gf', direction: 'descending', first: ['JPN', 'BRA', 'CAN', 'ARG'], second: ['ARG', 'BRA', 'CAN', 'JPN'] },
  { key: 'goalsAgainst', index: 7, label: 'standings.ga', direction: 'ascending', first: ['BRA', 'JPN', 'CAN', 'ARG'], second: ['ARG', 'JPN', 'CAN', 'BRA'] },
  { key: 'goalDifference', index: 8, label: 'standings.gd', direction: 'descending', first: ['BRA', 'CAN', 'ARG', 'JPN'], second: ['JPN', 'ARG', 'CAN', 'BRA'] },
];

function team(code, position, points, goalsFor, goalsAgainst, goalDifference) {
  return Object.freeze({ code, name: code, position, played: 3, won: 1, drawn: 1, lost: 1, points, goalsFor, goalsAgainst, goalDifference });
}

const records = Object.freeze([
  team('ARG', 1, 2, 2, 10, -1),
  team('BRA', 2, 10, 9, 2, 2),
  team('JPN', 3, 9, 10, 9, -3),
  team('CAN', 4, 9, 9, 9, 0),
]);

beforeEach(async () => {
  // Supply the dictionaries at the network boundary and exercise real translation.
  vi.stubGlobal('fetch', async (url) => {
    const dict = {
      'i18n/zh.json': zh,
      'i18n/en.json': en,
    }[String(url)];
    return { ok: Boolean(dict), json: async () => dict };
  });
  await setLang('zh');
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function mount(groups = { A: records }) {
  vi.mocked(getStandings).mockResolvedValue(groups);
  document.body.innerHTML = await standingsView();
  return document.querySelector('.standings-table');
}

const rows = (table) => [...table.querySelectorAll('tbody tr')];
const codes = (table) => rows(table).map(row => row.dataset.route.split('/').at(-1));
const header = (table, column) => table.tHead.rows[0].cells[column.index];
const activeHeaders = (table) => [...table.querySelectorAll('th[aria-sort="ascending"], th[aria-sort="descending"]')];

describe('当前晋级名额', () => {
  const expectedThird = ['ALG', 'BIH', 'COD', 'ECU', 'GHA', 'PAR', 'SEN', 'SWE'];
  const label = {
    topTwo: '当前晋级名额 · 小组前二',
    bestThird: '当前晋级名额 · 最佳第三',
    pending: '当前数据不足，最佳第三名的晋级名额待定。',
  };

  function markedTeams(standing, text) {
    const marked = [...document.querySelectorAll(`tbody tr[data-standing-status="${standing}"] .standings-qualification`)];
    for (const mark of marked) {
      const row = mark.closest('tr');
      expect(mark.parentElement).toBe(row.cells[0]);
      expect(mark.getAttribute('aria-hidden')).toBe('true');
      expect(mark.textContent).toBe('');
      expect(row.cells[1].querySelector('.visually-hidden')?.textContent).toBe(text);
    }
    return marked.map(mark => mark.closest('tr').dataset.route.split('/').at(-1)).sort();
  }

  function expectTopTwo() {
    for (const [position, standing] of [[1, 'first'], [2, 'second']]) {
      expect(markedTeams(standing, label.topTwo)).toEqual(Object.values(snapshot).map(group =>
        group.find(row => row.position === position).code).sort());
    }
    expect(markedTeams('fourth', '')).toEqual([]);
  }

  function withThird(code, patch) {
    return Object.fromEntries(Object.entries(snapshot).map(([group, groupRows]) =>
      [group, groupRows.map(row => row.code === code ? { ...row, ...patch } : row)]));
  }

  it('在完整快照中标明 24 支组内前二和 8 支第三名，前八内部并列不影响集合', async () => {
    await mount(snapshot);
    expectTopTwo();
    expect(markedTeams('third', label.bestThird)).toEqual(expectedThird);
    expect(document.body.textContent).not.toContain(label.pending);
  });

  it.each([
    ['zh', ['小组前二', '最佳第三名'], [label.topTwo, label.bestThird]],
    ['en', ['Group top two', 'Best third-place teams'], ['Current slot · Group top two', 'Current slot · Best third place']],
  ])('%s：名次图形与标题图例对应，球队行保留完整辅助说明', async (lang, legendLabels, rowLabels) => {
    await setLang(lang);
    await mount(snapshot);
    const legend = document.querySelector('.standings-page > .standings-qualification-legend');
    expect(legend).not.toBeNull();
    expect([...legend.querySelectorAll('li')].map(item => item.textContent.trim())).toEqual(legendLabels);
    for (const [index, [code, kind]] of [['MEX', 'top-two'], ['BIH', 'best-third']].entries()) {
      const row = document.querySelector(`tr[data-route="/team/${code}"]`);
      expect(row.querySelectorAll('.standings-qualification')).toHaveLength(1);
      expect(row.cells[0].querySelector('.standings-qualification')?.dataset.qualification).toBe(kind);
      expect(legend.querySelectorAll(`[data-qualification="${kind}"][aria-hidden="true"]`)).toHaveLength(1);
      expect(row.cells[1].querySelector('.visually-hidden')?.textContent).toBe(rowLabels[index]);
    }
    expect(document.querySelector('tr[data-route="/team/KOR"] .standings-qualification')).toBeNull();
  });

  it('第 8／9 名积分和净胜球相同时用进球数裁决', async () => {
    const sen = Object.values(snapshot).flat().find(row => row.code === 'SEN');
    await mount(withThird('IRN', { goalDifference: sen.goalDifference, goalsFor: sen.goalsFor + 1 }));
    expect(markedTeams('third', label.bestThird)).toEqual(expectedThird.map(code => code === 'SEN' ? 'IRN' : code).sort());
  });

  it.each([
    ['边界并列', () => {
      const sen = Object.values(snapshot).flat().find(row => row.code === 'SEN');
      return withThird('IRN', { goalDifference: sen.goalDifference, goalsFor: sen.goalsFor });
    }],
    ['缺少第三名', () => withThird('IRN', { position: null })],
    ['边界缺少比较字段', () => withThird('IRN', { goalDifference: null })],
    ['同组第三名不唯一', () => ({ ...snapshot, A: [...snapshot.A, { ...snapshot.A[2], code: 'XXX' }] })],
  ])('%s时暂缓全部第三名标识，数据恢复后重新标注', async (_case, incomplete) => {
    await mount(incomplete());
    expect(markedTeams('third', label.bestThird)).toEqual([]);
    expectTopTwo();
    expect(document.body.textContent).toContain(label.pending);

    await mount(snapshot);
    expect(markedTeams('third', label.bestThird)).toEqual(expectedThird);
    expect(document.body.textContent).not.toContain(label.pending);
  });
});

it.each([['zh', zh], ['en', en]])('每张有球队的卡片在表格外显示完整图例（%s）', async (lang, dictionary) => {
  await setLang(lang);
  await mount({ A: records, B: [], C: [records[2]] });

  const cards = [...document.querySelectorAll('standings-group')];
  expect(cards).toHaveLength(2);
  expect(cards.map(card => card.querySelector('h3').textContent)).toEqual([
    `${dictionary['common.group']} A`, `${dictionary['common.group']} C`,
  ]);
  for (const card of cards) {
    const legends = card.querySelectorAll('.standings-legend');
    expect(legends).toHaveLength(1);
    const legend = legends[0];
    expect(card.querySelector(':scope > .table-wrap').nextElementSibling).toBe(legend);
    expect([...legend.querySelectorAll('li')].map(item => item.textContent.trim())).toEqual([
      'standings.statusFirst', 'standings.statusSecond', 'standings.statusThird', 'standings.statusFourth',
    ].map(key => dictionary[key]));
    expect([...legend.querySelectorAll('[aria-hidden="true"]')].map(swatch => swatch.dataset.standingStatus))
      .toEqual(['first', 'second', 'third', 'fourth']);
    expect(legend.querySelector('p').textContent.trim()).toBe(dictionary['standings.statusDisclaimer']);
  }
});

function button(table, column) {
  const element = header(table, column).querySelector('button[type="button"]');
  expect(element, `${column.key} 表头应提供原生排序按钮`).not.toBeNull();
  return element;
}

function activate(table, column, direction, expected, originalRows) {
  const control = button(table, column);
  control.focus();
  control.click();
  expect(codes(table)).toEqual(expected);
  expect(activeHeaders(table)).toEqual([header(table, column)]);
  expect(table.querySelectorAll('th[aria-sort]')).toHaveLength(1);
  expect(header(table, column).getAttribute('aria-sort')).toBe(direction);
  const arrow = direction === 'ascending' ? '↑' : '↓';
  expect(header(table, column).textContent).toContain(arrow);
  expect(header(table, column).textContent).not.toContain(arrow === '↑' ? '↓' : '↑');
  expect(document.activeElement).toBe(control);
  expect(button(table, column)).toBe(control);
  for (const [index, row] of rows(table).entries()) {
    const original = originalRows.get(expected[index]);
    expect(row).toBe(original.node);
    expect(row.outerHTML).toBe(original.html);
  }
}

function captureRows(table) {
  return new Map(rows(table).map(row => [row.dataset.route.split('/').at(-1), { node: row, html: row.outerHTML }]));
}

const rankStatuses = ['first', 'second', 'third', 'fourth'];

function expectRank(table, code, label, status) {
  const row = table.querySelector(`tr[data-route="/team/${code}"]`);
  expect(row, code).not.toBeNull();
  expect(row.cells[0].textContent.trim(), code).toBe(label);
  expect(row.getAttribute('data-standing-status'), code).toBe(status);
  return row;
}

function expectRankedRecords(table, input = records) {
  for (const record of input) {
    const { code, position, played, won, drawn, lost, goalsFor, goalsAgainst, goalDifference, points } = record;
    const row = expectRank(table, code, String(position), rankStatuses[position - 1]);
    expect(row.cells[1].textContent).toContain(code);
    expect([...row.cells].slice(2).map(cell => cell.textContent.trim())).toEqual([
      played, won, drawn, lost, goalsFor, goalsAgainst,
      goalDifference > 0 ? `+${goalDifference}` : goalDifference, points,
    ].map(String));
  }
}

describe('球队赛事名次归属', () => {
  it('[V011] 同分球队仍各自显示数据给出的赛事名次和类别', async () => {
    expectRankedRecords(await mount());
  });

  it.each([
    ['[V012]', 'zh', '排名待定'],
    ['[V013]', 'en', 'Ranking pending'],
  ])('%s %s：同分未定、缺失和非法名次显示待定且无类别', async (_marker, lang, pending) => {
    await setLang(lang);
    const missing = { ...team('KOR', 4, 9, 4, 3, 1) };
    delete missing.position;
    const table = await mount({ A: [
      team('ARG', 1, 9, 2, 1, 1),
      missing,
      team('JPN', null, 9, 3, 2, 1),
      team('BRA', '3', 9, 5, 4, 1),
      team('CAN', 5, 9, 6, 5, 1),
      team('MEX', '', 9, 7, 6, 1),
      team('CZE', NaN, 9, 8, 7, 1),
      team('RSA', '<strong>3</strong>', 9, 9, 8, 1),
    ] });
    expectRank(table, 'ARG', '1', 'first');
    for (const code of ['KOR', 'JPN', 'BRA', 'CAN', 'MEX', 'CZE', 'RSA']) {
      const row = expectRank(table, code, pending, null);
      expect(row.cells[0].children).toHaveLength(0);
      expect(row.cells[9].textContent).toBe('9');
      expect(row.className).toBe('');
    }
  });

  it.each([
    ['[V002]', 0, false], ['[V003]', 0, true],
    ['[V004]', 1, false], ['[V005]', 1, true],
    ['[V006]', 2, false], ['[V007]', 2, true],
    ['[V008]', 3, false], ['[V009]', 3, true],
  ])('%s 第 %i 项指标切换方向时保留逐队记录（反向：%s）', async (_marker, index, reverse) => {
    const a = await mount({ A: records, B: records });
    const b = document.querySelectorAll('.standings-table')[1];
    const column = columns[index];
    const original = captureRows(a);
    const other = b.outerHTML;
    if (reverse) button(a, column).click();
    const opposite = column.direction === 'ascending' ? 'descending' : 'ascending';
    activate(a, column, reverse ? opposite : column.direction, reverse ? column.second : column.first, original);
    expectRankedRecords(a);
    expect(b.outerHTML).toBe(other);
  });

  it('[V010] 重绘后同一排序条件使用球队的新名次及统计', async () => {
    const column = columns[0];
    const previous = [records[0], records[1], { ...records[2], position: null }, records[3]];
    const a = await mount({ A: previous });
    activate(a, column, column.direction, column.first, captureRows(a));
    expectRank(a, 'BRA', '2', 'second');
    expectRank(a, 'JPN', '排名待定', null);

    const updated = [records[0], { ...records[1], position: 3, points: 8 }, { ...records[2], position: 2 }, records[3]];
    const b = await mount({ A: updated });
    expect(b).not.toBe(a);
    activate(b, column, column.direction, ['JPN', 'CAN', 'BRA', 'ARG'], captureRows(b));
    expectRankedRecords(b, updated);
  });

  it('[V027] 空组不生成积分榜卡片或球队行', async () => {
    await mount({ A: [], B: records, C: [] });
    const groups = document.querySelectorAll('standings-group');
    expect(groups).toHaveLength(1);
    expect(groups[0].querySelector('h3').textContent).toBe(`${t('common.group')} B`);
    expect(codes(groups[0].querySelector('table'))).toEqual(['ARG', 'BRA', 'JPN', 'CAN']);
  });

  it.each([
    ['zh', zh, '排名待定'],
    ['en', en, 'Ranking pending'],
  ])('%s：独立交付视图时，当前发布词典也可显示待定文案', async (lang, dict, pending) => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => dict }));
    await setLang(lang);
    expectRank(await mount({ A: [team('CAN', null, 9, 2, 1, 1)] }), 'CAN', pending, null);
  });
});

describe('单组积分榜排序', () => {
  it.each([
    ['zh', ['#', '球队', '场次', '胜场', '平场', '负场', '进球', '失球', '净胜球', '积分']],
    ['en', ['#', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts']],
  ])('%s：表头按统计列顺序显示', async (lang, labels) => {
    await setLang(lang);
    const table = await mount();
    expect([...table.tHead.rows[0].cells].map(cell => cell.textContent.trim())).toEqual(labels);
  });

  it.each(['zh', 'en'])('%s：初始顺序、四个本地化按钮及未选择状态', async (lang) => {
    await setLang(lang);
    const table = await mount();
    expect(codes(table)).toEqual(['ARG', 'BRA', 'JPN', 'CAN']);
    expect(rows(table)[1].cells[8].textContent.trim()).toBe('+2');
    expect(activeHeaders(table)).toEqual([]);
    expect(table.querySelectorAll('thead button')).toHaveLength(4);
    for (const column of columns) {
      expect(button(table, column).textContent.trim()).toContain(t(column.label));
      expect(header(table, column).textContent).not.toMatch(/[↑↓]/);
    }
  });

  it.each(columns)('$key：首次选择、翻转、切换与切回保留完整行和焦点', async (column) => {
    const table = await mount();
    const original = captureRows(table);
    const other = columns.find(item => item !== column);
    const reverse = column.direction === 'ascending' ? 'descending' : 'ascending';
    activate(table, column, column.direction, column.first, original);
    activate(table, column, reverse, column.second, original);
    activate(table, other, other.direction, other.first, original);
    activate(table, column, column.direction, column.first, original);
    expect(records.map(row => row.code)).toEqual(['ARG', 'BRA', 'JPN', 'CAN']);
  });

  it.each(['zh', 'en'])('%s：无效统计显示缺失说明而非零', async (lang) => {
    await setLang(lang);
    const table = await mount({ A: [
      team('ARG', 1, null, undefined, '2', Infinity),
      team('BRA', 2, NaN, -Infinity, null, undefined),
      team('CAN', 3, 0, 0, 0, 0),
    ] });
    for (const column of columns) {
      for (const row of rows(table).slice(0, 2)) {
        const cell = row.cells[column.index];
        expect(cell.textContent.trim()).toBe('—');
        const explanation = [cell, ...cell.querySelectorAll('*')].flatMap(node => [node.title, node.getAttribute('aria-label')]).filter(Boolean).join(' ');
        expect(explanation).toMatch(lang === 'zh' ? /缺失|暂无|未知|无效|无数据|不可用/ : /missing|unavailable|unknown|invalid|no data/i);
      }
      expect(rows(table)[2].cells[column.index].textContent.trim()).toBe('0');
    }
  });

  it.each(columns)('$key：两个无效值始终置后且零为有效值', async (column) => {
    const table = await mount({ A: [
      team('ARG', 1, null, undefined, '2', Infinity),
      team('CAN', 2, 0, 0, 0, 0),
      team('BRA', 3, NaN, -Infinity, null, undefined),
      team('JPN', 4, 10, 10, 10, 10),
    ] });
    const original = captureRows(table);
    const descending = ['JPN', 'CAN', 'ARG', 'BRA'];
    const ascending = ['CAN', 'JPN', 'ARG', 'BRA'];
    const asc = column.direction === 'ascending';
    activate(table, column, column.direction, asc ? ascending : descending, original);
    activate(table, column, asc ? 'descending' : 'ascending', asc ? descending : ascending, original);
  });

  it('空组省略，单队仍可选中和翻转四个指标', async () => {
    const table = await mount({ A: [], B: [records[0]] });
    expect(document.querySelectorAll('.group-card')).toHaveLength(1);
    expect(codes(table)).toEqual(['ARG']);
    const original = captureRows(table);
    for (const column of columns) {
      activate(table, column, column.direction, ['ARG'], original);
      activate(table, column, column.direction === 'ascending' ? 'descending' : 'ascending', ['ARG'], original);
    }
  });

  it('全同值保留初始顺序，但仍更新所选方向', async () => {
    const table = await mount({ A: [team('JPN', 1, 0, 0, 0, 0), team('ARG', 2, 0, 0, 0, 0), team('BRA', 3, 0, 0, 0, 0)] });
    const original = captureRows(table);
    for (const column of columns) {
      activate(table, column, column.direction, ['JPN', 'ARG', 'BRA'], original);
      activate(table, column, column.direction === 'ascending' ? 'descending' : 'ascending', ['JPN', 'ARG', 'BRA'], original);
    }
  });
});
describe('双组隔离与重挂载', () => {
  const groupB = Object.freeze([
    team('USA', 1, 2, 3, 9, -6),
    team('MEX', 2, 9, 8, 1, 7),
    team('KOR', 3, 5, 6, 4, 2),
  ]);

  function snapshot(table) {
    return {
      rows: rows(table).map(node => ({ node, html: node.outerHTML })),
      headers: columns.map(column => ({
        sort: header(table, column).getAttribute('aria-sort'),
        arrow: button(table, column).querySelector('.standings-sort-arrow').textContent,
      })),
    };
  }

  function expectUnchanged(table, saved) {
    expect(snapshot(table)).toEqual(saved);
    rows(table).forEach((node, index) => {
      expect(node).toBe(saved.rows[index].node);
      expect(node.closest('table')).toBe(table);
    });
  }

  it('两组仅改变自己的行序和排序提示，保留各自球队及统计', async () => {
    const a = await mount({ A: records, B: groupB });
    const b = document.querySelectorAll('.standings-table')[1];
    const originalA = captureRows(a);
    const originalB = captureRows(b);
    const untouchedB = snapshot(b);
    expect(codes(b)).toEqual(['USA', 'MEX', 'KOR']);
    activate(a, columns[0], 'descending', columns[0].first, originalA);
    expectUnchanged(b, untouchedB);
    const sortedA = snapshot(a);
    activate(b, columns[2], 'ascending', ['MEX', 'KOR', 'USA'], originalB);
    expectUnchanged(a, sortedA);
    const sortedB = snapshot(b);
    activate(a, columns[3], 'descending', columns[3].first, originalA);
    expectUnchanged(b, sortedB);
    activate(a, columns[3], 'ascending', columns[3].second, originalA);
    expectUnchanged(b, sortedB);
    for (const { node } of originalA.values()) expect(node.closest('table')).toBe(a);
    for (const { node } of originalB.values()) expect(node.closest('table')).toBe(b);
  });

  it('重复断开与连接时保留本卡片状态，断开时无监听，连接后每次激活只排序一次', async () => {
    const table = await mount();
    const card = table.closest('standings-group');
    const parent = card.parentNode;
    const original = captureRows(table);
    const points = columns[0];
    activate(table, points, 'descending', points.first, original);
    for (let cycle = 0; cycle < 2; cycle++) {
      const saved = snapshot(table);
      card.remove();
      button(table, points).click();
      expectUnchanged(table, saved);
      parent.append(card);
      expectUnchanged(table, saved);
      const observer = new MutationObserver(() => {});
      observer.observe(table.tHead, { attributes: true, subtree: true, attributeFilter: ['aria-sort'] });
      try {
        const descending = cycle === 1;
        activate(table, points, descending ? 'descending' : 'ascending', descending ? points.first : points.second, original);
        expect(observer.takeRecords().filter(record => record.target === header(table, points))).toHaveLength(1);
      } finally {
        observer.disconnect();
      }
    }
  });

  it('重新进入页面创建新卡片，恢复两组输入顺序及未选择状态', async () => {
    const a = await mount({ A: records, B: groupB });
    const b = document.querySelectorAll('.standings-table')[1];
    const registered = customElements.get('standings-group');
    expect(registered).toBeDefined();
    activate(a, columns[0], 'descending', columns[0].first, captureRows(a));
    activate(b, columns[2], 'ascending', ['MEX', 'KOR', 'USA'], captureRows(b));
    const freshA = await mount({ A: records, B: groupB });
    const freshB = document.querySelectorAll('.standings-table')[1];
    expect(customElements.get('standings-group')).toBe(registered);
    expect(freshA.closest('standings-group')).not.toBe(a.closest('standings-group'));
    expect(freshB.closest('standings-group')).not.toBe(b.closest('standings-group'));
    expect(codes(freshA)).toEqual(['ARG', 'BRA', 'JPN', 'CAN']);
    expect(codes(freshB)).toEqual(['USA', 'MEX', 'KOR']);
    for (const table of [freshA, freshB]) {
      expect(table.querySelectorAll('th[aria-sort]')).toHaveLength(0);
      for (const column of columns) expect(header(table, column).textContent).not.toMatch(/[↑↓]/);
    }
  });
});
