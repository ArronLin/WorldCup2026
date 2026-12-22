import { expect, test } from '@playwright/test';

const teams = Object.fromEntries([
  ['ARG', 'Argentina', '阿根廷'], ['BRA', 'Brazil', '巴西'],
  ['ESP', 'Spain', '西班牙'], ['JPN', 'Japan', '日本'],
].map(([code, en, zh]) => [code, { code, name: { en, zh }, group: 'A', stats: {} }]));
const side = code => ({ code, name: teams[code]?.name.en });
const match = (id, home, away, homeScore, awayScore) => ({
  id, date: '2026-06-11', stage: 'group', group: 'A', status: 'finished',
  home: side(home), away: side(away), homeScore, awayScore,
});
const completed = [
  { ...match(10, 'ARG', 'BRA', 3, 2), goals: [
    { team: 'ARG', player: 'Synthetic Home Scorer', minute: 10 },
    { team: 'BRA', player: 'Synthetic Away Scorer', minute: 30 },
  ] },
  match(20, 'BRA', 'ARG', 4, 0),
  match(30, 'ARG', 'BRA', 1, 0),
];
const excluded = match(11, 'ESP', 'JPN', 1, 0);
const snapshot = '赛事数据快照，非实时赛果';
const incomplete = '部分比赛数据不完整，未计入排名';
const empty = '暂无已结束比赛数据';
const unavailable = '排行榜暂时无法加载';
const labels = ['进球最多的比赛', '比分差距最大的比赛', '进球最多的球队', '失球最少的球队'];

async function install(page, matches, failure, teamData = teams) {
  await page.route('**/data/matches.json', route => {
    if (failure?.dataset === 'matches') return failure.respond(route);
    const body = JSON.stringify(matches).replaceAll('"overflow"', '1e309');
    return route.fulfill({ contentType: 'application/json', body });
  });
  await page.route('**/data/teams.json', route => failure?.dataset === 'teams'
    ? failure.respond(route) : route.fulfill({ json: teamData }));
}

async function enter(page, direct = false) {
  await page.goto(direct ? '/#/exciting-matches' : '/#/history');
  if (!direct) await page.locator('#navLinks').getByRole('link', { name: '精彩比赛' }).click({ timeout: 3000 });
  await expect(page.getByRole('heading', { name: '精彩比赛' })).toBeVisible({ timeout: 3000 });
  await expect(page.getByText(snapshot, { exact: true })).toBeVisible();
}

const panel = page => page.getByRole('tabpanel');
const rankRows = page => panel(page).getByRole('listitem');
const select = (page, index) => page.getByRole('tab', { name: labels[index] }).click();

async function attach(page, info, name, context, screenshot = false) {
  await info.attach(name, { body: JSON.stringify(context), contentType: 'application/json' });
  if (screenshot) {
    const path = info.outputPath(name + '.png');
    await page.locator('.exciting-matches-page').screenshot({ path, animations: 'disabled' });
    await info.attach(name + ' 界面', { path, contentType: 'image/png' });
  }
}

test.use({ locale: 'zh-CN' });
test.describe.configure({ mode: 'parallel' });

test('随包赛事快照通过导航填充四张排行榜', async ({ page }) => {
  const matchesResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/data/matches.json');
  const teamsResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/data/teams.json');
  await enter(page);
  await expect(page.getByRole('tab', { selected: true })).toHaveText(labels[0]);
  await expect(rankRows(page).first()).toBeVisible();

  const [matches, teams] = await Promise.all([matchesResponse, teamsResponse]);
  expect(matches.ok()).toBe(true);
  expect(teams.ok()).toBe(true);
  const matchesData = await matches.json();
  const teamsData = await teams.json();
  expect(matchesData.map(match => match.status)).toEqual(Array(104).fill('finished'));
  expect(teamsData[matchesData[0].home.code]).toBeTruthy();

  for (const [index, label] of labels.entries()) {
    await select(page, index);
    await expect(page.getByRole('tab', { selected: true })).toHaveText(label);
    await expect(rankRows(page).first()).toBeVisible();
    await expect(page.getByText(incomplete, { exact: true })).toHaveCount(0);
    await expect(page.getByText(empty, { exact: true })).toHaveCount(0);
  }
});

test('[V015] 真实导航、直达及默认标签', async ({ page }, info) => {
  await install(page, completed);
  await enter(page);
  await expect(page.getByRole('tablist', { name: '排行榜' }).getByRole('tab')).toHaveText(labels);
  await expect(page.getByRole('tab', { selected: true })).toHaveText(labels[0]);
  await expect(page.getByText(incomplete, { exact: true })).toHaveCount(0);
  await page.locator('#navLinks a[href="#/schedule"]').click();
  await expect(page).toHaveURL(/#\/schedule$/);
  await enter(page, true);
  await expect(page.getByRole('tab', { selected: true })).toHaveText(labels[0]);
  await attach(page, info, '真实导航', { labels }, true);
});

test('[V016] 比赛条目含完整统计、队旗和三个独立入口', async ({ page }, info) => {
  await install(page, [{ ...completed[0], date: '2026-06-12' }, ...completed.slice(1)]);
  await enter(page);
  const matchLinks = rankRows(page).getByRole('link', { name: '比赛详情', exact: true });
  await expect(rankRows(page).locator('[data-rank]')).toHaveText(['第 1 名', '第 2 名', '第 3 名']);
  await expect(rankRows(page).locator('.exciting-entry-meta')).toHaveText([/总进球 5$/, /总进球 4$/, /总进球 1$/]);
  expect(await matchLinks.evaluateAll(links => links.map(link => link.hash)))
    .toEqual(['#/match/10', '#/match/20', '#/match/30']);
  const row = rankRows(page).first();
  await expect(row).toContainText('第 1 名');
  await expect(row).toContainText('3–2');
  await expect(row).toContainText('2026年6月12日');
  await expect(row).toContainText('小组赛');
  await expect(row).toContainText('总进球 5');
  await expect(row.locator('img.flag')).toHaveCount(2);
  await expect(row.getByRole('link')).toHaveCount(3);
  expect(await row.getByRole('link').evaluateAll(links =>
    links.every(link => link.parentElement === links[0].parentElement))).toBe(true);
  await expect(row.getByRole('link', { name: '阿根廷', exact: true })).toHaveAttribute('href', '#/team/ARG');
  await expect(row.getByRole('link', { name: '巴西', exact: true })).toHaveAttribute('href', '#/team/BRA');
  await select(page, 1);
  await expect(rankRows(page).locator('[data-rank]')).toHaveText(['第 1 名', '第 2 名', '第 2 名']);
  await expect(rankRows(page).locator('.exciting-entry-meta')).toHaveText([/比分差 4$/, /比分差 1$/, /比分差 1$/]);
  expect(await matchLinks.evaluateAll(links => links.map(link => link.hash)))
    .toEqual(['#/match/20', '#/match/30', '#/match/10']);
  await attach(page, info, '比分差榜', { values: [4, 1, 1] }, true);
});

test('[V017] 混合快照下三个入口打开各自详情并保留真实比赛和射手', async ({ page }, info) => {
  const fixture = [
    { ...excluded, id: 9, home: undefined },
    ...completed,
    { ...excluded, away: undefined },
  ];
  await install(page, fixture);
  await page.route('**/assets/flags/ARG.png', route => route.abort());
  await enter(page);
  await expect(page.getByText(incomplete, { exact: true })).toBeVisible();
  const row = rankRows(page).first();
  await expect(row.locator('img[alt="ARG"]')).toBeHidden();
  await expect(row.getByRole('link', { name: '阿根廷', exact: true })).toBeVisible();
  await attach(page, info, '混合数据榜单', { fixture, expectedMatch: 10 }, true);
  await row.getByRole('link', { name: '比赛详情' }).click();
  await expect(page).toHaveURL(/#\/match\/10$/);
  await expect(page.locator('.match-detail-team .team-full')).toHaveText(['阿根廷', '巴西']);
  await expect(page.locator('.match-detail-score .score-num')).toHaveText(['3', '2']);
  await expect(page.locator('.adjacent-match-link')).toHaveAttribute('href', '#/match/20');

  for (const [code, name, scorer] of [
    ['ARG', '阿根廷', 'Synthetic Home Scorer'], ['BRA', '巴西', 'Synthetic Away Scorer'],
  ]) {
    await page.locator('#navLinks a[href="#/exciting-matches"]').click();
    await row.getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp('#/team/' + code + '$'));
    await expect(page.locator('.team-header h2')).toHaveText(name);
    await expect(page.locator('.team-detail-page [data-route^="/match/"]')).toHaveCount(3);
    await expect(page.locator('.team-detail-page [data-route="/match/10"]')).toBeVisible();
    await expect(page.locator('.scorer-row')).toContainText(scorer);
    await expect(page.locator('.scorer-row .pts')).toHaveText('1');
    await expect(page.getByRole('button', { name: '关注球队' })).toBeVisible();
  }
});

const invalidCases = [
  ['[V001] 缺少独立完赛依据', { status: undefined }],
  ['[V005] 仅点球大战比分', { homeScore: undefined, awayScore: undefined, penaltyShootout: { home: 5, away: 4 } }],
  ['[V006] 缺主队比分', { homeScore: undefined }],
  ['[V006] 缺客队比分', { awayScore: undefined }],
  ...[null, -1, 0.5, '', '2', 'overflow'].flatMap(value => [
    ['[V007] 主队比分 ' + JSON.stringify(value), { homeScore: value }],
    ['[V007] 客队比分 ' + JSON.stringify(value), { awayScore: value }],
  ]),
  ['[V008] 缺主队', { home: undefined }],
  ['[V008] 缺客队', { away: undefined }],
  ['[V008] 未知主队', { home: side('ZZZ') }],
  ['[V008] 未知客队', { away: side('ZZZ') }],
];
const expectedRows = [
  [/第 1 名.*总进球 5/s, /第 2 名.*总进球 4/s, /第 3 名.*总进球 1/s],
  [/第 1 名.*比分差 4/s, /第 2 名.*比分差 1/s, /第 2 名.*比分差 1/s],
  [/第 1 名.*巴西.*累计进球 6.*完赛 3 场/s, /第 2 名.*阿根廷.*累计进球 4.*完赛 3 场/s],
  [/第 1 名.*巴西.*累计失球 4.*完赛 3 场/s, /第 2 名.*阿根廷.*累计失球 6.*完赛 3 场/s],
];

for (const [name, changes] of invalidCases) {
  test(name + ' 在混合和全部排除快照的四榜均保持一致', async ({ browser, baseURL }, info) => {
    const invalid = { ...excluded, ...changes };
    for (const mixed of [true, false]) {
      const page = await browser.newPage({ baseURL, locale: 'zh-CN' });
      try {
        await install(page, mixed ? [...completed, invalid] : [invalid]);
        await enter(page, true);
        await expect(page.getByText(incomplete, { exact: true })).toBeVisible();
        for (const [index, expected] of expectedRows.entries()) {
          await select(page, index);
          if (mixed) {
            await expect(rankRows(page)).toHaveText(expected);
            await expect(panel(page).getByText(/西班牙|日本/)).toHaveCount(0);
          } else {
            await expect(panel(page).getByText(empty, { exact: true })).toBeVisible();
            await expect(rankRows(page)).toHaveCount(0);
            await expect(panel(page).locator('[data-medal]')).toHaveCount(0);
          }
          await expect(page.getByRole('button', { name: '展开全部' })).toHaveCount(0);
          await expect(page.getByText(unavailable, { exact: true })).toHaveCount(0);
        }
        await attach(page, info, mixed ? '部分排除' : '全部排除', { title: name, invalid, mixed });
      } finally {
        await page.close();
      }
    }
  });
}

for (const [marker, title, data, hasExclusions] of [
  ['[V020]', '全部候选排除', [excluded, { ...excluded, id: 12, homeScore: -1 }].map(m => ({ ...m, status: undefined })), true],
  ['[V024]', '读取成功但没有比赛', [], false],
  ['', '只有未开赛和进行中', [{ ...excluded, status: 'scheduled' }, { ...excluded, id: 12, status: 'in_progress' }], false],
]) {
  test([marker, title].filter(Boolean).join(' '), async ({ page }, info) => {
    await install(page, data);
    await enter(page);
    await expect(panel(page).getByText(empty, { exact: true })).toBeVisible();
    await expect(page.getByText(incomplete, { exact: true })).toHaveCount(Number(hasExclusions));
    await expect(page.getByText(unavailable, { exact: true })).toHaveCount(0);
    await expect(rankRows(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: '展开全部' })).toHaveCount(0);
    await attach(page, info, title, { data, hasExclusions }, true);
    await page.locator('#navLinks a[href="#/history"]').click();
    await expect(page).toHaveURL(/#\/history$/);
    await expect(page.locator('.history-page')).toBeVisible();
  });
}

for (const [dataset, marker] of [['matches', '[V021]'], ['teams', '[V022]']]) {
  for (const [kind, respond] of [
    ['网络拒绝', route => route.abort()],
    ['HTTP 503', route => route.fulfill({ status: 503, body: '' })],
    ['错误顶层结构', route => route.fulfill({ json: { invalid: true } })],
  ]) {
    test(marker + ' ' + dataset + ' ' + kind, async ({ page }, info) => {
      await install(page, completed, { dataset, respond });
      await enter(page);
      await expect(page.getByText(unavailable, { exact: true })).toBeVisible();
      await expect(page.getByText(empty, { exact: true })).toHaveCount(0);
      await expect(page.getByText(incomplete, { exact: true })).toHaveCount(0);
      await expect(rankRows(page)).toHaveCount(0);
      await expect(page.getByRole('link', { name: '比赛详情' })).toHaveCount(0);
      await attach(page, info, '读取失败', { dataset, kind });
      await page.locator('#navLinks a[href="#/history"]').click();
      await expect(page).toHaveURL(/#\/history$/);
      await expect(page.locator('.history-page')).toBeVisible();
      await expect(page.locator('.exciting-matches-page')).toHaveCount(0);
    });
  }
}

for (const [marker, tied, ranks] of [
  ['[V012]', 2, [1, 1, 3]], ['[V013]', 3, [1, 1, 1, 4]],
]) {
  test(marker + ' 按实际并列名次展示奖牌', async ({ page }, info) => {
    const data = Array.from({ length: tied + 1 }, (_, index) =>
      match(index + 1, 'ARG', 'BRA', index === tied ? 1 : 2, 0));
    await install(page, data);
    await enter(page);
    await expect(rankRows(page).locator('[data-rank]')).toHaveText(ranks.map(rank => '第 ' + rank + ' 名'));
    await expect(rankRows(page).locator('[data-medal]')).toHaveText(tied === 2 ? ['🥇', '🥇', '🥉'] : ['🥇', '🥇', '🥇']);
    await attach(page, info, '并列奖牌', { ranks });
  });
}

test('退出榜单后才返回的比赛快照不会覆盖下一页', async ({ page }, info) => {
  let release;
  let received;
  const requested = new Promise(resolve => { received = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/data/matches.json', async route => {
    received();
    await gate;
    await route.fulfill({ json: completed });
  });
  await page.route('**/data/teams.json', route => route.fulfill({ json: teams }));
  await page.goto('/#/exciting-matches');
  await requested;
  try {
    await page.locator('#navLinks a[href="#/history"]').click();
    await expect(page).toHaveURL(/#\/history$/);
    await expect(page.locator('#loadingText')).toHaveCount(0);
  } finally {
    release();
  }
  await page.waitForFunction(() => performance.getEntriesByName(new URL('/data/matches.json', location.href).href).length > 0);
  await expect(page.locator('.exciting-matches-page')).toHaveCount(0);
  await attach(page, info, '过期响应', { route: '#/history' });
});

const teamMatches = [match(101, 'ARG', 'BRA', 2, 1), match(102, 'ARG', 'BRA', 1, 0)];

test('[V010] 两个球队榜按全量累计排序并截取前十名', async ({ page }, info) => {
  const teamData = Object.fromEntries([
    'ARG', 'BRA', 'CAN', 'MEX', 'ESP', 'JPN', 'USA', 'KOR', 'FRA', 'GER', 'POR', 'NED', 'URU', 'SUI',
  ].map(code => [code, teams[code] ?? { code, name: { zh: code, en: code }, group: 'A', stats: {} }]));
  const data = [
    ...teamMatches,
    match(103, 'CAN', 'MEX', 0, 0), match(104, 'ESP', 'JPN', 4, 0),
    match(105, 'USA', 'KOR', 3, 0), match(106, 'FRA', 'GER', 2, 0),
    match(107, 'POR', 'NED', 1, 0), match(108, 'CAN', 'MEX', 0, 0),
    match(109, 'CAN', 'MEX', 0, 0), match(110, 'CAN', 'MEX', 0, 0),
    match(111, 'ESP', 'JPN', 1, 0), match(112, 'USA', 'KOR', 0, 0),
    { ...match(113, 'URU', 'ARG', 7, 0), status: undefined },
    { ...match(114, 'SUI', 'ARG', 0, 0), status: 'scheduled' },
  ];
  const byGoals = [
    ['ESP', 1, 5, 2], ['ARG', 2, 3, 2], ['USA', 2, 3, 2], ['FRA', 4, 2, 1],
    ['BRA', 5, 1, 2], ['POR', 5, 1, 1], ['CAN', 7, 0, 4], ['MEX', 7, 0, 4],
    ['JPN', 7, 0, 2], ['KOR', 7, 0, 2],
  ];
  const byConceded = [
    ['CAN', 1, 0, 4], ['MEX', 1, 0, 4], ['ESP', 1, 0, 2], ['USA', 1, 0, 2],
    ['FRA', 1, 0, 1], ['POR', 1, 0, 1], ['ARG', 7, 1, 2], ['NED', 7, 1, 1],
    ['GER', 9, 2, 1], ['BRA', 10, 3, 2],
  ];

  await install(page, data, undefined, teamData);
  await enter(page, true);
  await expect(rankRows(page)).toHaveCount(10);
  await expect(page.getByText(incomplete, { exact: true })).toBeVisible();
  for (const [tab, unit, expected] of [[2, '累计进球', byGoals], [3, '累计失球', byConceded]]) {
    await select(page, tab);
    await expect(rankRows(page)).toHaveCount(10);
    for (const [index, [code, rank, value, played]] of expected.entries()) {
      const row = rankRows(page).nth(index);
      await expect(row.locator('[data-rank]')).toHaveText(`第 ${rank} 名`);
      await expect(row.getByRole('link', { name: teamData[code].name.zh, exact: true })).toHaveAttribute('href', `#/team/${code}`);
      await expect(row.locator('p')).toHaveText(`${unit} ${value} · 完赛 ${played} 场`);
    }
    await expect(panel(page).locator('a[href="#/team/URU"], a[href="#/team/SUI"]')).toHaveCount(0);
    await attach(page, info, unit + '球队榜', { data, expected }, true);
  }
});

async function expectArgentinaSchedule(page) {
  await expect(page).toHaveURL(/#\/team\/ARG$/);
  await expect(page.locator('.team-header h2')).toHaveText('阿根廷');
  for (const { id } of teamMatches) {
    const matchCard = page.locator(`.team-detail-page [data-route="/match/${id}"]`);
    await expect(matchCard).toBeVisible();
    await expect(matchCard).toContainText('巴西');
  }
}

test('[V018] 两个球队榜显示身份和统计，进入同队的真实详情', async ({ page }, info) => {
  await install(page, [...teamMatches, { ...excluded, status: undefined }]);
  for (const [tab, stat] of [[2, '累计进球 3'], [3, '累计失球 1']]) {
    await enter(page, true);
    await select(page, tab);
    const row = rankRows(page).first();
    const team = row.getByRole('link', { name: '阿根廷', exact: true });
    await expect(row.locator('[data-rank]')).toHaveText('第 1 名');
    await expect(row.locator('p')).toHaveText(`${stat} · 完赛 2 场`);
    const flag = row.locator('img[alt="ARG"]');
    await expect(flag).toBeVisible();
    await expect.poll(() => flag.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await attach(page, info, stat, { team: 'ARG', stat, played: 2 }, true);
    await team.click();
    await expectArgentinaSchedule(page);
  }
});

for (const [title, response] of [
  ['资源缺失', { status: 404, body: '' }],
  ['图像解码失败', { status: 200, contentType: 'image/png', body: 'invalid image' }],
]) {
  test(`[V019] ${title}时比赛条目和球队榜均保留可用入口`, async ({ page }, info) => {
    await install(page, teamMatches);
    await page.route('**/assets/flags/ARG.png', route => route.fulfill(response));
    for (const tab of [0, 2, 3]) {
      await enter(page, true);
      await select(page, tab);
      const row = rankRows(page).first();
      const team = row.getByRole('link', { name: '阿根廷', exact: true });
      await expect(row.locator('img[alt="ARG"]')).toBeHidden();
      await expect(row.locator('.flag-fallback').filter({ hasText: 'ARG' })).toBeVisible();
      await expect(team).toBeVisible();
      await attach(page, info, title + '-' + tab, { team: 'ARG', board: labels[tab], status: response.status }, true);
      await team.click();
      await expectArgentinaSchedule(page);
    }
  });
}

const browseCodes = ['ARG', 'BRA', 'CAN', 'MEX', 'ESP', 'JPN', 'USA', 'KOR', 'FRA', 'GER', 'POR', 'NED'];
const browseTeams = Object.fromEntries(browseCodes.map(code => [
  code, { code, group: 'A', stats: {}, name: code === 'ARG'
    ? { zh: '阿根廷合成测试球队超长名称用于验证窄屏自动换行', en: 'Argentina Synthetic Tournament Team With an Extra Long Name' }
    : teams[code]?.name ?? { zh: code, en: code } },
]));
const browseMatches = Array.from({ length: 12 }, (_, index) => {
  const home = browseCodes[(index % 6) * 2];
  const away = browseCodes[(index % 6) * 2 + 1];
  return {
    ...match(201 + index, home, away, 1, 1), date: index % 3 === 0 ? '2026-06-12' : '2026-06-11',
    home: { code: home, name: browseTeams[home].name }, away: { code: away, name: browseTeams[away].name },
  };
});
const matchOrder = [202, 203, 205, 206, 208, 209, 211, 212, 201, 204, 207, 210];
const browseIds = [
  ...Array.from({ length: 2 }, () => matchOrder.map(id => '#/match/' + id)),
  ...Array.from({ length: 2 }, () => browseCodes.map(code => '#/team/' + code)),
];
const browseCopy = {
  zh: {
    title: '精彩比赛', tabs: labels, group: '排行榜', stage: '小组赛', rank: '第 1 名', details: '比赛详情',
    expand: '展开全部', collapse: '收起', snapshot, incomplete, empty, unavailable,
    units: ['总进球 2', '比分差 0', '累计进球 2 · 完赛 2 场', '累计失球 2 · 完赛 2 场'],
    count: shown => `已显示 ${shown} / 12 条`,
  },
  en: {
    title: 'Exciting Matches', tabs: ['Highest-scoring matches', 'Largest winning margins',
      'Teams with the most goals', 'Teams with the fewest goals conceded'],
    group: 'Rankings', stage: 'Group Stage', rank: 'Rank 1', details: 'Match details',
    expand: 'Show all', collapse: 'Collapse', snapshot: 'Tournament snapshot, not live results',
    incomplete: 'Some matches have incomplete data and were excluded from the rankings',
    empty: 'No completed match data available', unavailable: 'Rankings are temporarily unavailable',
    units: ['Total goals: 2', 'Goal difference: 0', 'Goals scored: 2 · Completed matches: 2',
      'Goals conceded: 2 · Completed matches: 2'],
    count: shown => `Showing ${shown} of 12`,
  },
};

const browseRoute = '/#/exciting-matches';
const browseFixture = [...browseMatches, { ...excluded, status: undefined }];
const browseTab = (page, copy, index) => page.getByRole('tab', { name: copy.tabs[index], exact: true });
const browseToggle = (page, name) => panel(page).getByRole('button', { name, exact: true });
const entry = (row, board) => board < 2 ? row.locator('a[href^="#/match/"]') : row.getByRole('link');

async function expectBoard(page, language, board, shown) {
  const copy = browseCopy[language];
  const tab = browseTab(page, copy, board);
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(tab).toHaveAttribute('tabindex', '0');
  await expect(page.getByRole('tab', { selected: true })).toHaveCount(1);
  await expect(panel(page)).toHaveAttribute('id', await tab.getAttribute('aria-controls'));
  await expect(panel(page)).toHaveAttribute('aria-labelledby', await tab.getAttribute('id'));
  await expect(panel(page).getByText(copy.count(shown), { exact: true })).toBeVisible();
  await expect(rankRows(page)).toHaveCount(shown);
  expect(await entry(rankRows(page), board).evaluateAll(links => links.map(link => link.hash)))
    .toEqual(browseIds[board].slice(0, shown));
  await expect(rankRows(page).locator('[data-rank]')).toHaveText(Array(shown).fill(copy.rank));
  await expect(rankRows(page).first().getByText(copy.units[board], { exact: board >= 2 })).toBeVisible();
  const record = browseMatches.find(m => '#/match/' + m.id === browseIds[board][0]);
  const row = rankRows(page).first();
  if (board < 2) {
    await expect(row.getByText(copy.stage, { exact: false })).toBeVisible();
    await expect(row.getByText('1–1', { exact: true })).toBeVisible();
    await expect(row.getByRole('link', { name: copy.details })).toBeVisible();
    for (const side of [record.home, record.away]) {
      await expect(row.getByRole('link', { name: browseTeams[side.code].name[language], exact: true })).toBeVisible();
    }
  } else {
    await expect(entry(row, board)).toHaveAccessibleName(browseTeams.ARG.name[language]);
  }
}

async function expectDetails(page, hash, language) {
  await expect.poll(() => new URL(page.url()).hash).toBe(hash);
  if (hash.startsWith('#/match/')) {
    const match = browseMatches.find(m => '#/match/' + m.id === hash);
    await expect(page.locator('.match-detail-team .team-full')).toHaveText(
      [match.home, match.away].map(team => browseTeams[team.code].name[language]));
    await expect(page.locator('.match-detail-score .score-num')).toHaveText(['1', '1']);
  } else {
    const code = hash.split('/').at(-1);
    await expect(page.locator('.team-header h2')).toHaveText(browseTeams[code].name[language]);
    const match = browseMatches.find(m => m.home.code === code || m.away.code === code);
    await expect(page.locator(`.team-detail-page [data-route="/match/${match.id}"]`)).toBeVisible();
  }
}

async function tabUntil(page, target) {
  for (let index = 0; index < 35; index++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate(el => el === document.activeElement)) return;
  }
  await expect(target).toBeFocused();
}

async function expectVisibleFocus(control) {
  await expect(control).toBeFocused();
  expect(await control.evaluate(el => {
    const style = getComputedStyle(el);
    return el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
  })).toBe(true);
}

async function expectLayout(page, width) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(await page.locator('.exciting-matches-page').evaluate(page => page.scrollWidth <= page.clientWidth + 1)).toBe(true);
  const tabs = page.getByRole('tab');
  for (const control of [...await tabs.all(), ...await rankRows(page).first().getByRole('link').all()]) {
    await control.click({ trial: true });
    expect(await control.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
    })).toBe(true);
  }
  const boxes = await tabs.evaluateAll(nodes => nodes.map(el => Math.round(el.getBoundingClientRect().top)));
  if (width === 320) expect(new Set(boxes).size).toBeGreaterThan(1);
  const medal = rankRows(page).first().locator('[data-medal]');
  await expect(medal).toHaveText('🥇');
  await expect(medal).toBeVisible();
}

for (const [languageIndex, language] of ['zh', 'en'].entries()) {
  const copy = browseCopy[language];
  for (const [themeIndex, theme] of ['light', 'dark'].entries()) {
    for (const [widthIndex, width] of [320, 768, 1280].entries()) {
      const marker = 'V' + String(34 + languageIndex * 6 + themeIndex * 3 + widthIndex).padStart(3, '0');
      test(`[${marker}] ${language} ${theme} ${width} 四榜键盘与指针操作`, async ({ page }, info) => {
        test.setTimeout(90_000);
        await page.setViewportSize({ width, height: 900 });
        await page.addInitScript(({ language, theme }) => {
          localStorage.setItem('wc2026-lang', language);
          localStorage.setItem('wc2026-theme', theme);
        }, { language, theme });
        await install(page, browseFixture, undefined, browseTeams);
        for (let board = 0; board < 4; board++) {
          await page.goto(browseRoute);
          await expect(page.getByRole('heading', { name: copy.title })).toBeVisible();
          await expect(page.getByText(copy.snapshot, { exact: true })).toBeVisible();
          await expect(page.getByText(copy.incomplete, { exact: true })).toBeVisible();
          await expect(page.getByRole('tablist', { name: copy.group })).toBeVisible();
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await tabUntil(page, browseTab(page, copy, 0));
          for (let step = 0; step <= board; step++) {
            const next = (step + 1) % 4;
            await page.keyboard.press('ArrowRight');
            const selected = browseTab(page, copy, next);
            await expect(selected).toHaveAttribute('aria-selected', 'true');
            await expectVisibleFocus(selected);
          }
          await page.keyboard.press('ArrowLeft');
          const selected = browseTab(page, copy, board);
          await expect(selected).toHaveAttribute('aria-selected', 'true');
          await expectVisibleFocus(selected);
          await expectBoard(page, language, board, 10);
          await page.keyboard.press('Tab');
          await expectVisibleFocus(browseToggle(page, copy.expand));
          await page.keyboard.press('Enter');
          await expectVisibleFocus(browseToggle(page, copy.collapse));
          await expectBoard(page, language, board, 12);
          if (board === 0) await attach(page, info, '键盘展开后焦点', { marker, theme, language, width, board }, true);
          await page.keyboard.press('Space');
          await expectVisibleFocus(browseToggle(page, copy.expand));
          await expectBoard(page, language, board, 10);
          const link = entry(rankRows(page).first(), board);
          for (let step = 0; step < (board < 2 ? 3 : 1); step++) await page.keyboard.press('Tab');
          await expectVisibleFocus(link);
          await page.keyboard.press('Enter');
          await expectDetails(page, browseIds[board][0], language);

          await page.goto(browseRoute);
          await browseTab(page, copy, board).click();
          await expectLayout(page, width);
          await browseToggle(page, copy.expand).click();
          await expectBoard(page, language, board, 12);
          await browseToggle(page, copy.collapse).click();
          await expectBoard(page, language, board, 10);
          await browseToggle(page, copy.expand).click();
          await entry(rankRows(page).last(), board).click();
          await expectDetails(page, browseIds[board][11], language);
        }
        const states = [
          [[], undefined, [copy.empty]],
          [[browseFixture.at(-1)], undefined, [copy.incomplete, copy.empty]],
          [browseMatches, { dataset: 'matches', respond: route => route.fulfill({ status: 503 }) }, [copy.unavailable]],
          [browseMatches, { dataset: 'teams', respond: route => route.fulfill({ status: 503 }) }, [copy.unavailable]],
        ];
        for (const [index, [data, failure, expected]] of states.entries()) {
          await page.unroute('**/data/matches.json');
          await page.unroute('**/data/teams.json');
          await install(page, data, failure, browseTeams);
          // A new document starts with an empty snapshot cache for each data response.
          await page.goto('/?ranking-state=' + index + '#/exciting-matches');
          await expect(page.getByRole('heading', { name: copy.title })).toBeVisible();
          for (const message of [copy.empty, copy.incomplete, copy.unavailable]) {
            await expect(page.getByText(message, { exact: true }).filter({ visible: true }))
              .toHaveCount(Number(expected.includes(message)));
          }
          await expect(rankRows(page)).toHaveCount(0);
          await expect(browseToggle(page, copy.expand)).toHaveCount(0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
      });
    }
  }
}

test('[V014] 同值比赛按日期与原序排列，球队按原序排列，切换语言主题不改排名', async ({ page }) => {
  await install(page, browseFixture, undefined, browseTeams);
  await enter(page, true);
  for (let board = 0; board < 4; board++) {
    await browseTab(page, browseCopy.zh, board).click();
    await expectBoard(page, 'zh', board, 10);
    await browseToggle(page, browseCopy.zh.expand).click();
    await expectBoard(page, 'zh', board, 12);
  }
  await page.locator('#langToggle').click();
  await expect(browseTab(page, browseCopy.en, 3)).toHaveAttribute('aria-selected', 'true');
  await page.locator('#themeToggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  for (let board = 0; board < 4; board++) {
    await browseTab(page, browseCopy.en, board).click();
    await expectBoard(page, 'en', board, 12);
  }
});

test('[V030] 第十和十一条并列时四榜仍只显示十条', async ({ page }) => {
  await install(page, browseFixture, undefined, browseTeams);
  await enter(page, true);
  for (let board = 0; board < 4; board++) {
    await browseTab(page, browseCopy.zh, board).click();
    await expectBoard(page, 'zh', board, 10);
    const tenthRank = await rankRows(page).nth(9).locator('[data-rank]').textContent();
    await browseToggle(page, browseCopy.zh.expand).click();
    await expectBoard(page, 'zh', board, 12);
    await expect(rankRows(page).nth(10).locator('[data-rank]')).toHaveText(tenthRank);
  }
});

test('[V032] 非默认榜切换语言和主题后保留展开状态与操作位置', async ({ page }) => {
  await install(page, browseFixture, undefined, browseTeams);
  await enter(page, true);
  await select(page, 2);
  await browseToggle(page, browseCopy.zh.expand).click();
  const language = page.locator('#langToggle');
  await language.click();
  await expectBoard(page, 'en', 2, 12);
  await expect(language).toBeFocused();
  const theme = page.locator('#themeToggle');
  await theme.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(theme).toBeFocused();
  await expectBoard(page, 'en', 2, 12);
  await browseToggle(page, browseCopy.en.collapse).click();
  await expectBoard(page, 'en', 2, 10);
});

test('[V033] 经真实导航离开并返回，恢复默认榜和各榜前十条', async ({ page }) => {
  await install(page, browseFixture, undefined, browseTeams);
  await enter(page, true);
  for (let board = 0; board < 4; board++) {
    await select(page, board);
    await browseToggle(page, browseCopy.zh.expand).click();
  }
  await page.locator('#navLinks a[href="#/history"]').click();
  await expect(page.locator('.exciting-matches-page')).toHaveCount(0);
  await page.locator('#navLinks a[href="#/exciting-matches"]').click();
  await expectBoard(page, 'zh', 0, 10);
  for (let board = 1; board < 4; board++) {
    await select(page, board);
    await expectBoard(page, 'zh', board, 10);
  }
});

test('[V023] 从默认榜最多一次切换、一次展开即可打开每个有效条目的对应详情', async ({ page }) => {
  test.setTimeout(120_000);
  await install(page, browseFixture, undefined, browseTeams);
  await enter(page, true);
  const nav = page.locator('#navLinks a[href="#/exciting-matches"]');
  for (const [board, ids] of browseIds.entries()) {
    for (const [index, id] of ids.entries()) {
      await expect(browseTab(page, browseCopy.zh, 0)).toHaveAttribute('aria-selected', 'true');
      if (board) await select(page, board);
      if (index >= 10) await browseToggle(page, browseCopy.zh.expand).click();
      const link = entry(rankRows(page).nth(index), board);
      await expect(link).toHaveAttribute('href', id);
      await link.click();
      await expectDetails(page, id, 'zh');
      await nav.click();
    }
  }
});

for (const [marker, faulty] of [['V046', false], ['V047', true]]) {
  test(`[${marker}] ${faulty ? 'AI 服务故障' : 'AI 未配置'}时完整浏览，零 AI 请求及凭据访问`, async ({ page, context }, info) => {
    const ai = url => /\/(?:\.netlify\/functions\/chat|chat\/completions)\/?$/.test(new URL(url).pathname);
    const requests = [];
    context.on('request', request => { if (ai(request.url())) requests.push(new URL(request.url()).pathname); });
    if (faulty) await context.route(url => ai(url.href), route => route.fulfill({ status: 503 }));
    await context.addInitScript(() => {
      window.rankingStorageAccess = [];
      window.rankingSnapshots = [];
      const parseJSON = Response.prototype.json;
      Response.prototype.json = async function () {
        const value = await parseJSON.call(this);
        if (/\/data\/(matches|teams)\.json$/.test(this.url)) {
          window.rankingSnapshots.push({ path: new URL(this.url).pathname, value, before: JSON.stringify(value) });
        }
        return value;
      };
      for (const method of ['getItem', 'setItem', 'removeItem']) {
        const original = Storage.prototype[method];
        Storage.prototype[method] = function (key, ...args) {
          window.rankingStorageAccess.push([method, String(key)]);
          return original.call(this, key, ...args);
        };
      }
    });
    const preparationRequests = [...requests];
    expect(preparationRequests).toEqual([]);
    await install(page, browseFixture, undefined, browseTeams);
    await enter(page, true);
    for (let board = 0; board < 4; board++) {
      await select(page, board);
      await browseToggle(page, browseCopy.zh.expand).click();
      await expectBoard(page, 'zh', board, 12);
      await browseToggle(page, browseCopy.zh.collapse).click();
      await expectBoard(page, 'zh', board, 10);
    }
    await page.locator('#themeToggle').click();
    await page.locator('#langToggle').click();
    await expectBoard(page, 'en', 3, 10);
    await entry(rankRows(page).first(), 3).click();
    await expectDetails(page, browseIds[3][0], 'en');
    await page.locator('#navLinks a[href="#/exciting-matches"]').click();
    await entry(rankRows(page).first(), 0).click();
    await expectDetails(page, browseIds[0][0], 'en');
    await expect(page.locator('input[type=password]')).toHaveCount(0);
    const storage = await page.evaluate(() => window.rankingStorageAccess);
    expect(storage.filter(([method, key]) => method !== 'getItem' && !/^wc2026-(lang|theme)$/.test(key))).toEqual([]);
    expect(storage.filter(([, key]) => /chat-config|api.?key|credential/i.test(key))).toEqual([]);
    expect(requests).toEqual([]);
    const snapshots = await page.evaluate(() => window.rankingSnapshots.map(({ path, value, before }) =>
      ({ path, unchanged: JSON.stringify(value) === before })));
    expect(snapshots.map(item => item.path).sort()).toEqual(['/data/matches.json', '/data/teams.json']);
    expect(snapshots.every(item => item.unchanged)).toBe(true);
    await attach(page, info, '请求、浏览器存储与快照记录', { preparationRequests, requests, storage, snapshots, faulty });
  });
}
