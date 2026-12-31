import { expect, test } from '@playwright/test';

test.use({ locale: 'zh-CN', viewport: { width: 1280, height: 800 } });
const area = page => page.locator('.team-comparison');
const source = '本届赛事使用演示快照，非实时或官方赛果';
const rule = '按各队本届有效完赛统计，含加时，不含点球大战进球。点球决胜计平局。';
const labels = ['比赛场次','胜','平','负','胜率','进球','失球','净胜球','场均进球','场均失球'];
const names = { MEX: '墨西哥', RSA: '南非', ARG: '阿根廷', BRA: 'Brazil' };

async function compare(page, left, right) {
  await page.goto('/#/team/' + left);
  await expect(page.locator('.team-header h2')).toHaveText(names[left]);
  await expect(page.getByRole('button', { name: '对比球队' })).toBeVisible({ timeout: 2000 });
  await page.getByRole('button', { name: '对比球队' }).click();
  await expect(page.getByLabel('右侧球队')).toBeFocused();
  await page.getByLabel('右侧球队').selectOption(right);
  await expect(area(page).locator('.comparison-row')).toHaveCount(10);
}
test('[V016] 墨西哥详情两步比较南非并交换打开第 1 场', async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.setItem('wc2026-theme','light');
    localStorage.setItem('wc2026-lang','zh');
  });
  await compare(page, 'MEX', 'RSA');
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await checkRows(page, ['MEX','RSA'], [
    ['5','4','0','1','80.0%','10','3','+7','2.00','0.60'],
    ['4','1','1','2','25.0%','2','4','-2','0.50','1.00'],
  ], [null,'MEX',null,'MEX','MEX','MEX','MEX','MEX','MEX','MEX'], info);
  await page.getByRole('button', { name: '交换左右' }).click();
  await expect(page.getByLabel('左侧球队')).toHaveValue('RSA');
  await openMatch(page, info, { id: 1, codes: ['MEX','RSA'], score: [2,0], date: '6月11日', stage: '小组赛' });
});

async function evidence(locator, info, name, extra = {}) {
  const path = info.outputPath(name + '.png');
  const clip = await locator.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x: x + scrollX, y: y + scrollY, width, height };
  });
  await locator.page().evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
  await locator.page().screenshot({ path, animations: 'disabled', fullPage:true, clip });
  await info.attach(name, { path, contentType: 'image/png' });
  await info.attach(name + '-data', { contentType: 'application/json',
    body: JSON.stringify({ text: await locator.innerText(), ...extra }) });
}
async function checkRows(page, codes, values, winners, info, copy = { names, source, rule, labels, better:'较优' }) {
  const root = area(page);
  await expect(root.locator('.comparison-name')).toHaveText(codes.map(c => copy.names[c]));
  await expect(root.getByText(copy.source,{exact:false})).toBeVisible();
  await expect(root.locator('.comparison-note')).toContainText(copy.rule);
  for (const [i,side] of ['left','right'].entries()) {
    const code = codes[i];
    await expect(root.locator('select').nth(i).locator('option:checked')).toHaveText(copy.names[code]);
    await expect(root.locator('.comparison-identity img').nth(i)).toHaveAttribute('src','/assets/flags/' + code + '.png');
    await expect(root.locator('[data-side="' + side + '"] strong')).toHaveText(values[i]);
  }
  const geometry = await root.locator('.comparison-row').evaluateAll(rows => rows.map(row => ({
    label: row.querySelector('.comparison-label').firstChild.textContent,
    winner: row.querySelector('.is-better span')?.textContent ?? null,
    cells: Array.from(row.querySelectorAll('.comparison-value'), cell => {
      const track = cell.querySelector('.comparison-track');
      const bar = track.firstElementChild;
      const rect = track.getBoundingClientRect(), fill = bar.getBoundingClientRect();
      return { width: rect.width, height: rect.height, length: fill.width, start: fill.left - rect.left, top: rect.top,
        color: getComputedStyle(bar).backgroundColor, text: cell.innerText, hidden: track.ariaHidden };
    }),
  })));
  expect(geometry.map(row => row.label)).toEqual(copy.labels);
  expect(geometry.map(row => row.winner)).toEqual(winners);
  geometry.forEach(({cells,winner}, i) => {
    expect(cells[0].width).toBeCloseTo(cells[1].width, 1);
    const pair = values.map(side => parseFloat(side[i]));
    const max = Math.max(...pair.map(Math.abs));
    cells.forEach((cell,j) => {
      expect(cell.width).toBeGreaterThan(0);
      expect(cell.height).toBeGreaterThan(0);
      expect(cell.hidden).toBe('true');
      expect(cell.text.includes(copy.better)).toBe(winner === codes[j]);
      const length = max ? cell.width * Math.abs(pair[j]) / max / (i === 7 ? 2 : 1) : 0;
      expect(cell.length).toBeCloseTo(length,1);
      expect(cell.start).toBeCloseTo(i === 7 ? cell.width / 2 - (pair[j] < 0 ? length : 0) : 0,1);
    });
    expect(cells[0].color === cells[1].color).toBe(!winner);
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await evidence(root,info,'comparison-' + codes.join('-') + '-' + info.attachments.length,{geometry, viewport:page.viewportSize()});
  return geometry;
}

async function openMatch(page, info, {id,codes,score,date,stage,extra = false,pens}) {
  const link = area(page).locator('a[href="#/match/' + id + '"]');
  await expect(link).toHaveText('比赛详情');
  await link.click();
  await expect(page).toHaveURL(new RegExp('#/match/' + id + '$'));
  const detail = page.locator('.match-detail-page');
  await expect(detail).toHaveAttribute('data-copy-match-route','#/match/' + id);
  await expect(detail.locator('.team-code')).toHaveText(codes);
  await expect(detail.locator('.team-full')).toHaveText(codes.map(c => names[c]));
  for (const [i,side] of ['home','away'].entries()) {
    const team = detail.locator('.match-detail-team').nth(i);
    await expect(team.locator('img')).toHaveAttribute('src','/assets/flags/' + codes[i] + '.png');
    await expect(team.locator('[data-copy-match-field="' + side + '"]')).toHaveText(names[codes[i]]);
  }
  await expect(detail.locator('.match-detail-score .score-num')).toHaveText(score.map(String));
  await expect(detail.locator('[data-copy-match-field="date"]')).toHaveText('2026年' + date);
  await expect(detail.locator('.badge-stage')).toHaveText(stage);
  await expect(detail.locator('.badge-aet')).toHaveCount(Number(extra));
  if (extra) await expect(detail.locator('.badge-aet')).toHaveText('加时赛');
  await evidence(detail.locator('.match-detail-hero'),info,'match-' + id,{id});
  const hero = await detail.locator('.match-detail-hero').innerText();
  if (pens === 'unavailable') {
    expect.soft(hero).toContain('点球结果不可用');
    expect(hero).not.toMatch(/4[-:]4|undefined|\(-[-:]|[-:]-\)/);
  } else if (pens) {
    await expect(detail.locator('.badge-pen')).toHaveText('点球大战');
    await expect(detail.locator('.match-detail-score')).toContainText(/4[-:]3/);
  } else await expect(detail.locator('.badge-pen')).toHaveCount(0);
}

const sides = { ARG: {code:'ARG',nameZh:'阿根廷'}, BRA: {code:'BRA',name:'Brazil'} };
const sample = (id, day, homeScore, awayScore, reversed = false) => ({
  id, status:'finished', date:'2026-07-' + day, stage:'knockout', round:'quarterfinal',
  home: reversed ? sides.BRA : sides.ARG, away: reversed ? sides.ARG : sides.BRA, homeScore, awayScore,
});
async function install(page, matches, fallback = false) {
  const teams = {
    ARG: {code:'ARG', name:{zh:'阿根廷', en:'Argentina'}, stats:{}},
    BRA: {code:'BRA', name:fallback ? null : {en:'Brazil'}, stats:{}},
  };
  await page.route('**/data/teams.json', route => route.fulfill({ json:teams }));
  await page.route('**/data/matches.json', route => route.fulfill({ json:matches }));
}
const shootout = { ...sample(22,12,2,2,true), extraTime:true, penaltyShootout:{home:4,away:3} };
const pair = ['ARG','BRA'];
const record = [['2','1','1','0','50.0%','4','2','+2','2.00','1.00'],
  ['2','0','1','1','0.0%','2','4','-2','1.00','2.00']];
const winners = [null,'ARG',null,'ARG','ARG','ARG','ARG','ARG','ARG','ARG'];

const finalMeeting = { id:44, codes:['MEX','RSA'], score:[2,2], date:'7月12日',
  stage:'四分之一决赛', extra:true, pens:true };
const mexico = ['2','1','1','0','50.0%','3','2','+1','1.50','1.00'];
const southAfrica = ['1','0','1','0','0.0%','2','2','0','2.00','2.00'];
const brazil = ['1','0','0','1','0.0%','0','2','-2','0.00','2.00'];

const localized = {
  zh: { names:{ARG:'阿根廷',BRA:'巴西'}, source, rule, labels, better:'较优', neutral:'中性',
    title:'球队战绩对比', left:'左侧球队', right:'右侧球队', swap:'交换左右', open:'对比球队',
    meeting:'本届已完赛交手', details:'比赛详情', stage:'四分之一决赛', date:'7月11日' },
  en: { names:{ARG:'Argentina',BRA:'Brazil'}, better:'Better', neutral:'Neutral',
    source:'This tournament uses a demo snapshot, not live or official results.',
    rule:'Each team’s record covers its own completed matches with valid scores, including extra time. Shootout goals are excluded and shootout matches count as draws.',
    labels:['Matches played','Wins','Draws','Losses','Win rate','Goals scored','Goals conceded','Goal difference','Goals scored per match','Goals conceded per match'],
    title:'Team record comparison', left:'Left team', right:'Right team', swap:'Swap sides', open:'Compare teams',
    meeting:'Completed meetings this tournament', details:'Match details', stage:'Quarter-finals', date:'Jul 11' },
};
const longNames = { ARG:'Argentine Republic National Football Team', BRA:'Federative Republic of Brazil National Football Team' };
const englishLong = { ...localized.en, names:longNames };
const singleResult = [['1','1','0','0','100.0%','2','0','+2','2.00','0.00'],brazil];
const action = (page, name) => page.getByRole('button',{ name, exact:true });
async function startJourney(page, lang, theme, english = localized.en) {
  await page.addInitScript(({lang,theme}) => {
    localStorage.setItem('wc2026-lang',lang);
    localStorage.setItem('wc2026-theme',theme);
  },{lang,theme});
  const teams = Object.fromEntries(pair.map(code => [code, { code, stats:{},
    name:{zh:localized.zh.names[code], en:english.names[code]} }]));
  await page.route('**/data/teams.json', r => r.fulfill({json:teams}));
  await page.route('**/data/matches.json', r => r.fulfill({json:[sample(31,11,2,0)]}));
  await page.goto('/#/team/ARG');
  await expect(page.locator('.team-header h2')).toHaveText(teams.ARG.name[lang]);
  await expect(action(page,localized[lang].open)).toBeVisible();
}

async function checkJourney(page, info, copy, theme, swapped = false) {
  const root = area(page);
  const codes = swapped ? [...pair].reverse() : pair;
  await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
  await expect(root.locator('h2')).toHaveText(copy.title);
  for (const [i,name] of [copy.left,copy.right].entries()) {
    await expect(root.getByRole('combobox',{name,exact:true})).toHaveValue(codes[i]);
  }
  await expect(action(page,copy.swap)).toBeEnabled();
  await expect(root.locator('.comparison-meetings h3')).toHaveText(copy.meeting);
  await expect(root.locator('.comparison-label small')).toHaveText([copy.neutral,copy.neutral]);
  const meeting = root.locator('.comparison-meetings li');
  await expect(meeting.locator('span[aria-label]')).toHaveText([copy.date,copy.stage]);
  await expect(meeting.locator('strong')).toHaveText('2:0');
  await expect(meeting.locator('a')).toHaveText(copy.details);
  await expect(meeting.locator('a')).toHaveAttribute('href','#/match/31');
  await expect(root).not.toContainText('teamComparison.');
  const geometry = await checkRows(page,codes,swapped ? [...singleResult].reverse() : singleResult,winners,info,copy);
  const layout = await root.evaluate(el => {
    const visible = node => {
      const r = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth &&
        node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1 &&
        style.visibility === 'visible' && style.opacity !== '0';
    };
    const color = selector => getComputedStyle(el.querySelector(selector)).color;
    return {
      clipped:[...el.querySelectorAll('button,select,.comparison-name,.comparison-label,.comparison-value,.comparison-value strong,.comparison-value b,.comparison-note,.comparison-meetings a')]
        .filter(node => !visible(node)).map(node => node.className || node.tagName),
      wrapped:[...el.querySelectorAll('.comparison-name')].map(node => node.offsetHeight > 1.5 * parseFloat(getComputedStyle(node).lineHeight)),
      better:color('.is-better b'), neutral:color('.comparison-label small'), text:color('strong'),
      surface:getComputedStyle(el).backgroundColor,
    };
  });
  await info.attach('布局与主题',{body:JSON.stringify({layout,theme,codes}),contentType:'application/json'});
  expect(layout.clipped).toEqual([]);
  if (copy === englishLong) expect(layout.wrapped).toEqual([true,true]);
  expect(layout.better).not.toBe(layout.neutral);
  for (const ink of [layout.better, layout.neutral, layout.text]) expect(ink).not.toBe(layout.surface);
  for (const {cells} of geometry) expect(cells[0].top).toBeCloseTo(cells[1].top,1);
  return layout;
}

async function destination(page,info,copy) {
  await expect(page).toHaveURL(/#\/match\/31$/);
  const detail = page.locator('.match-detail-page');
  await expect(detail).toHaveAttribute('data-copy-match-route','#/match/31');
  await expect(detail.locator('.match-detail-team .team-code')).toHaveText(pair);
  await expect(detail.locator('.match-detail-team .team-full')).toHaveText(pair.map(c => copy.names[c]));
  await expect(detail.locator('.match-detail-score .score-num')).toHaveText(['2','0']);
  await expect(detail.locator('.badge-stage')).toHaveText(copy.stage);
  await evidence(detail.locator('.match-detail-hero'),info,'目标比赛',{id:31, codes:pair, viewport:page.viewportSize()});
}

async function tabTo(page, target) {
  for (let i=0; i<40; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate(el => document.activeElement === el)) return;
  }
  throw new Error('Tab 未到达 ' + target);
}
async function focused(target, info, name) {
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  const style = await target.evaluate(el => {
    const css = getComputedStyle(el), r = el.getBoundingClientRect();
    return { visible:el.matches(':focus-visible'), outline:css.outlineStyle, width:parseFloat(css.outlineWidth),
      color:css.outlineColor, control:el.dataset.compare || el.hash, viewport:[innerWidth,innerHeight],
      unobscured:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      order:Array.from(document.querySelectorAll('.team-comparison select'), s => s.value) };
  });
  await info.attach(name,{body:JSON.stringify(style),contentType:'application/json'});
  expect(style.visible).toBe(true);
  expect(style.unobscured).toBe(true);
  expect(style.outline).not.toBe('none');
  expect(style.width).toBeGreaterThan(0);
  expect(style.color).not.toBe('rgba(0, 0, 0, 0)');
  return style.order;
}

test.describe('窄屏触控', () => {
  test.use({ viewport:{width:320,height:740}, hasTouch:true });
  for (const [title, lang, theme] of [
    ['[V017] 中文深色、320×740 触控选队并切换主题再切回','zh','dark'],
    ['[V018] 英文浅色、320×740 触控选择长队名，切换中英文再回到英文','en','light'],
  ]) {
    test(title, async ({page},info) => {
      const copy = lang === 'zh' ? localized.zh : englishLong;
      await startJourney(page,lang,theme,englishLong);
      await action(page,copy.open).tap();
      const right = page.getByRole('combobox',{name:copy.right});
      await right.tap();
      await right.selectOption('BRA');
      const before = await checkJourney(page,info,copy,theme);
      const toggle = page.locator(lang === 'zh' ? '#themeToggle' : '#langToggle');
      await toggle.tap();
      const after = await checkJourney(page,info,localized.zh,'light');
      if (lang === 'zh') expect(after.surface).not.toBe(before.surface);
      await toggle.tap();
      await checkJourney(page,info,copy,theme);
      await action(page,copy.swap).tap();
      await checkJourney(page,info,copy,theme,true);
      await area(page).getByRole('link',{name:copy.details}).tap();
      await destination(page,info,copy);
    });
  }
});

test('[V019] 英文深色、1280×800 桌面，仅用键盘进入比较、选择球队、交换并打开交手详情', async ({page},info) => {
  const copy = localized.en;
  await startJourney(page,'en','dark');
  const open = action(page,copy.open);
  await tabTo(page,open);
  await focused(open,info,'入口');
  await page.keyboard.press('Enter');
  const right = page.getByRole('combobox',{name:copy.right});
  await focused(right,info,'待选');
  await page.keyboard.press('Shift+Tab');
  await focused(page.getByRole('combobox',{name:copy.left}),info,'左队');
  await page.keyboard.press('Shift+Tab');
  await focused(action(page,'Back to team details'),info,'返回');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await focused(right,info,'右队');
  await page.keyboard.press('ArrowDown');
  expect(await focused(right,info,'选齐')).toEqual(pair);
  await page.keyboard.press('Tab');
  const swap = action(page,copy.swap);
  await focused(swap,info,'交换前');
  await checkJourney(page,info,copy,'dark');
  await page.keyboard.press('Space');
  expect(await focused(swap,info,'交换后')).toEqual(['BRA','ARG']);
  await checkJourney(page,info,copy,'dark',true);
  await page.keyboard.press('Tab');
  await focused(area(page).getByRole('link',{name:copy.details}),info,'交手链接');
  await page.keyboard.press('Enter');
  await destination(page,info,copy);
});

test('[V018] 延迟中文词典返回后保留交换按钮的可见焦点，Enter 只交换一次', async ({page},info) => {
  await startJourney(page,'en','light');
  await action(page,'Compare teams').click();
  await page.getByLabel('Right team').selectOption('BRA');
  const order = () => area(page).locator('select').evaluateAll(nodes => nodes.map(n => n.value));
  expect(await order()).toEqual(pair);
  const arrived = Promise.withResolvers(), release = Promise.withResolvers();
  await page.route('**/i18n/zh.json', async route => {
    arrived.resolve();
    await release.promise;
    await route.continue();
  });
  await page.evaluate(() => {
    window.languageReady = new Promise(resolve => document.addEventListener('langchange',e => resolve(e.detail.lang),{once:true}));
  });
  await page.locator('#langToggle').click();
  await arrived.promise;
  const swap = action(page,'Swap sides');
  try {
    await tabTo(page,swap);
    expect(await focused(swap,info,'响应前')).toEqual(pair);
    await evidence(area(page),info,'英文焦点',{order:await order()});
  } finally {
    release.resolve();
  }
  expect(await page.evaluate(() => window.languageReady)).toBe('zh');
  await expect(area(page).locator('h2')).toHaveText('球队战绩对比');
  const translated = action(page,'交换左右');
  expect(await focused(translated,info,'响应后')).toEqual(pair);
  await evidence(area(page),info,'中文焦点',{order:await order()});
  await page.evaluate(() => {
    window.orders = [];
    window.watchSwap = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        const selects = node.querySelectorAll?.('select[data-compare]');
        if (selects?.length === 2) window.orders.push([...selects].map(s => s.value));
      }
    });
    window.watchSwap.observe(document.getElementById('app'),{childList:true, subtree:true});
  });
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('左侧球队')).toHaveValue('BRA');
  await expect(area(page).locator('.comparison-name')).toHaveText(['巴西','阿根廷']);
  const changes = await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    window.watchSwap.disconnect();
    return window.orders;
  });
  expect(changes).toEqual([['BRA','ARG']]);
  expect(await focused(translated,info,'单次交换后')).toEqual(['BRA','ARG']);
  await evidence(area(page),info,'交换结果',{changes,order:await order()});
});

const advantages = [null,'MEX',null,null,'MEX','MEX',null,'MEX','RSA','MEX'];

test('[V025] 更换左队后返回原详情并通过全局搜索打开另一支球队', async ({page},info) => {
  await installSwitches(page);
  await page.goto('/#/team/ARG');
  const detail = page.locator('.team-detail-page');
  const follow = detail.locator('[data-follow-action="toggle"]');
  await expect(follow).toHaveAttribute('aria-pressed','false');
  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed','true');
  const readDetail = () => detail.evaluate(root => {
    const button = root.querySelector('[data-follow-action="toggle"]');
    const texts = (selector,parent = root) => [...parent.querySelectorAll(selector)].map(n => n.innerText);
    return {
      heading:root.querySelector('.team-header').innerText, flag:root.querySelector('.team-header img').alt,
      follow:[button.dataset.team,button.ariaPressed,button.innerText],
      stats:texts('.standings-table td'), scorers:texts('.scorer-row'),
      cards:[...root.querySelectorAll('.match-card')].map(card => [
        card.dataset.route,...texts('.match-team-name',card),...texts('.score-num',card),
      ]),
    };
  });
  const before = await readDetail();
  expect(before).toMatchObject({
    heading:expect.stringContaining('阿根廷'), flag:'ARG', follow:['ARG','true',expect.any(String)],
    stats:['2','1','0','1','2','1','+1','3'], scorers:[expect.stringMatching(/Test Scorer.*2/s)],
    cards:[['/match/41','阿根廷','Brazil','2','0'],['/match/43','墨西哥','阿根廷','1','0']],
  });
  const entry = page.getByRole('button',{name:'对比球队'});
  await entry.click();
  await page.getByLabel('右侧球队').selectOption('BRA');
  await page.getByLabel('左侧球队').selectOption('MEX');
  await expect(area(page).locator('.comparison-name')).toHaveText(['墨西哥','Brazil']);
  await page.getByRole('button',{name:'返回球队详情'}).click();
  await expect(page).toHaveURL(/#\/team\/ARG$/);
  await expect(entry).toBeFocused();
  await expect(area(page)).toHaveCount(0);
  expect(await readDetail()).toEqual(before);
  await evidence(detail,info,'restored-team',{before});
  await page.locator('#searchInput').fill('RSA');
  const result = page.locator('#searchResults a[href="#/team/RSA"]');
  await expect(result.locator('.search-name')).toHaveText('南非');
  await result.click();
  await expect(page).toHaveURL(/#\/team\/RSA$/);
  await expect(detail.locator('.team-header h2')).toHaveText('南非');
  await expect(detail.locator('.team-header img')).toHaveAttribute('src','/assets/flags/RSA.png');
  expect((await readDetail()).cards).toEqual([['/match/44','墨西哥','南非','2','2']]);
  await expect(follow).toHaveAttribute('aria-pressed','false');
  await expect(area(page)).toHaveCount(0);
  await entry.click();
  await expect(page.getByLabel('左侧球队')).toHaveValue('RSA');
  await expect(page.getByLabel('右侧球队')).toHaveValue('');
  await page.locator('#navLinks a[href="#/teams"]').click();
  await expect(page).toHaveURL(/#\/teams$/);
  await expect(page.locator('.teams-page [data-team-code="ARG"] .teams-follow-dot')).toBeVisible();
  await expect(page.locator('.teams-page [data-team-code="RSA"]')).toContainText('南非');
  await expect(page.locator('.team-comparison, .team-detail-page')).toHaveCount(0);
});

const proxyPath = '/.netlify/functions/chat';
function requestKind(url, origin) {
  if (url.pathname === proxyPath) return 'proxy';
  if (/\/chat\/completions|\/responses$|\/messages$/.test(url.pathname)) return 'direct';
  if (url.origin === origin) return 'site';
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return 'fonts';
  return 'external';
}

async function intercept(context, origin, failure) {
  await context.route('**/*',route => {
    const kind = requestKind(new URL(route.request().url()),origin);
    if (kind === 'proxy' || kind === 'direct') {
      return route.fulfill({status:failure ? 503 : 404,contentType:'text/plain',body:'Unavailable'});
    }
    return kind === 'site' ? route.continue() : route.abort();
  });
}

async function probeFailure(browser, origin) {
  const probe = await browser.newContext({serviceWorkers:'block'});
  try {
    await intercept(probe,origin,true);
    const page = await probe.newPage();
    // 两个地址均指向回环接口，使用与浏览过程相同的本地拦截规则。
    const statuses = [];
    for (const path of [proxyPath,'/v1/chat/completions']) {
      statuses.push((await page.goto(origin + path)).status());
    }
    expect(statuses).toEqual([503,503]);
    return statuses;
  } finally {
    await probe.close();
  }
}

for (const [title,failure] of [['[V023] AI 未配置且未登录',false],['[V024] AI 服务处于 503 故障且未登录',true]]) {
  test(title,async ({browser,baseURL},info) => {
    const origin = new URL(baseURL).origin;
    const probe = failure ? await probeFailure(browser,origin) : [];
    const context = await browser.newContext({baseURL,locale:'zh-CN',serviceWorkers:'block'});
    const counts = {site:0,fonts:0,proxy:0,direct:0,external:0,sockets:0,unsafe:0,teams:0,matches:0};
    const inspections = [];
    try {
      expect(await context.storageState()).toEqual({cookies:[],origins:[]});
      await intercept(context,origin,failure);
      await context.routeWebSocket('**/*',ws => { counts.sockets++; return ws.close(); });
      context.on('request',request => {
        const url = new URL(request.url());
        const kind = requestKind(url,origin);
        counts[kind]++;
        if (url.pathname === '/data/teams.json') counts.teams++;
        if (url.pathname === '/data/matches.json') counts.matches++;
        inspections.push(request.allHeaders().then(headers => {
          if (request.method() !== 'GET' || request.postDataBuffer() || url.username || url.password
            || Object.keys(headers).some(key => /authorization|api-key|cookie|token|session/i.test(key))
            || (kind === 'site' && (url.search || !/^\/(?:$|assets\/|data\/|i18n\/|favicon\.ico$)/.test(url.pathname)))) {
            counts.unsafe++;
          }
        }));
      });
      const page = await context.newPage();
      await installSwitches(page);
      await compare(page,...pair);
      await page.getByLabel('左侧球队').selectOption('MEX');
      await expect(area(page).locator('.comparison-name')).toHaveText(['墨西哥','Brazil']);
      await page.getByLabel('右侧球队').selectOption('RSA');
      await expect(area(page).locator('.comparison-name')).toHaveText(['墨西哥','南非']);
      await page.getByRole('button',{name:'交换左右'}).click();
      await expect(area(page).locator('.comparison-name')).toHaveText(['南非','墨西哥']);
      await openMatch(page,info,finalMeeting);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => resolve()))));
      const result = page.locator('.match-detail-page[data-copy-match-route="#/match/44"]');
      await expect(result.locator('.team-code')).toHaveText(['MEX','RSA']);
      await expect(result.locator('.team-full')).toHaveText(['墨西哥','南非']);
      await expect(result.locator('.match-detail-score .score-num')).toHaveText(['2','2']);
      await expect(result.locator('.match-detail-score')).toContainText('(4-3)');
      await expect(result.locator('.badge-aet')).toHaveText('加时赛');
      await expect(result.locator('.badge-pen')).toHaveText('点球大战');
      expect(await page.evaluate(() => !location.search && !localStorage.getItem('wc2026-chat-config')
        && !sessionStorage.getItem('wc2026-chat-config') && !document.cookie)).toBe(true);
      await Promise.all(inspections);
      expect(counts.site).toBeGreaterThan(2);
      expect(counts).toMatchObject({proxy:0,direct:0,external:0,sockets:0,unsafe:0,teams:1,matches:1});
    } finally {
      await context.close();
      console.log('请求摘要',JSON.stringify({probe,counts}));
      await info.attach('requests',{body:JSON.stringify({probe,counts}),contentType:'application/json'});
    }
  });
}

async function installSwitches(page) {
  const teams = Object.fromEntries(Object.entries(names).map(([code,zh]) =>
    [code,{code,name:{zh,en:code},group:'A',stats:{}}]));
  teams.ARG.stats = { played:2, won:1, lost:1, goalsFor:2, goalsAgainst:1, goalDifference:1, points:3 };
  const home = { code:'MEX', nameZh:names.MEX };
  const away = { code:'RSA', nameZh:names.RSA };
  const matches = [
    { ...sample(41,10,2,0), goals:[10,20].map(minute => ({ minute, team:'ARG', player:'Test Scorer' })) },
    sample(42,11,null,1),
    { ...sample(43,11,1,0), home, away:sides.ARG },
    { ...shootout, id:44, home, away },
    { ...sample(45,13,null,null), home, status:'scheduled' },
    { ...sample(46,14,1,0), home, status:'in_progress' },
  ];
  await page.route('**/data/teams.json', route => route.fulfill({json:teams}));
  await page.route('**/data/matches.json', route => route.fulfill({json:matches}));
}

// 从原生 change 捕获阶段开始，只有同一帧满足全部条件才结束计时。
async function timedSwitch(page, info, side, codes, values, better, incomplete) {
  const select = area(page).locator('select').nth(side);
  await select.evaluate((el,{codes,values,better,incomplete,names,source,rule,labels}) => {
    window.switchFrame = new Promise(resolve => {
      el.addEventListener('change', () => {
        const start = performance.now();
        function frame() {
          const root = document.querySelector('.team-comparison');
          const list = (selector, parent = root) => [...parent.querySelectorAll(selector)];
          const visible = node => node?.checkVisibility({visibilityProperty:true,opacityProperty:true})
            && node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0;
          const rows = list('.comparison-row');
          const pickers = list('.comparison-picker');
          const identities = pickers.length === 2 && codes.every((code,j) => {
            const picker = pickers[j], select = picker.querySelector('select');
            const flag = picker.querySelector('img'), name = picker.querySelector('.comparison-name');
            return visible(select) && select.value === code && select.selectedOptions[0].text === names[code]
              && [...select.options].map(o => o.value).join() === Object.keys(names).filter(c => c !== codes[1-j]).join()
              && visible(flag) && flag.naturalWidth > 0 && flag.alt === code
              && flag.getAttribute('src') === '/assets/flags/' + code + '.png'
              && visible(name) && name.innerText === names[code];
          });
          const metrics = rows.length === 10 && rows.every((row,i) => {
            const cells = list('.comparison-value',row);
            const numbers = values.map(v => parseFloat(v[i]));
            const max = Math.max(...numbers.map(Math.abs));
            const label = row.querySelector('.comparison-label');
            if (!visible(label) || label.firstChild.textContent !== labels[i] || cells.length !== 2
              || (label.querySelector('small')?.innerText ?? '') !== (better[i] ? '' : '中性')) return false;
            return cells.every((cell,j) => {
              const track = cell.querySelector('.comparison-track'), bar = track.querySelector('i');
              const box = track.getBoundingClientRect(), fill = bar.getBoundingClientRect();
              const length = max ? box.width * Math.abs(numbers[j]) / max / (i === 7 ? 2 : 1) : 0;
              const offset = i === 7 ? box.width / 2 - (numbers[j] < 0 ? length : 0) : 0;
              const win = better[i] === codes[j];
              return cell.querySelector('span').innerText === codes[j] && visible(cell.querySelector('strong'))
                && cell.querySelector('strong').innerText === values[j][i]
                && cell.classList.contains('is-better') === win
                && (win ? visible(cell.querySelector('b')) && cell.querySelector('b').innerText === '较优' : !cell.querySelector('b'))
                && visible(track) && (!length || visible(bar)) && Math.abs(fill.width - length) < .05
                && Math.abs(fill.left - box.left - offset) < .05;
            });
          });
          const excluded = list('.comparison-excluded');
          const notes = root.querySelector('.comparison-note');
          const messages = visible(notes) && notes.innerText.includes(source) && notes.innerText.includes(rule)
            && !root.querySelector('.comparison-empty') && root.innerText.includes('数据不完整，暂不判断较优') === incomplete
            && excluded.length === (incomplete ? 2 : 0)
            && excluded.every((p,j) => visible(p) && p.innerText === '未计入 ' + j + ' 场已完赛比赛');
          const meetings = root.querySelector('.comparison-meetings');
          const links = list('a', meetings), items = list('li', meetings);
          const history = visible(meetings) && (incomplete
            ? !links.length && !items.length && meetings.innerText.includes('本届赛事暂无已完赛交手记录')
            : links.length === 1 && visible(links[0]) && links[0].hash === '#/match/44' && items.length === 1
              && !meetings.querySelector('p') && /7月12日.*四分之一决赛.*墨西哥.*2:2.*南非.*加时赛.*点球大战 4:3.*比赛详情/s.test(items[0].innerText));
          const elapsed = performance.now() - start;
          const checks = {identities,metrics,messages,history};
          if (Object.values(checks).every(Boolean) || elapsed > 1000) resolve({codes,checks,elapsed});
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }, {capture:true,once:true});
    });
  },{codes,values,better,incomplete,names,source,rule,labels});
  await select.selectOption(codes[side]);
  const timing = await page.evaluate(() => window.switchFrame);
  await info.attach('change-' + side,{body:JSON.stringify(timing),contentType:'application/json'});
  console.log('换队',JSON.stringify(timing));
  expect(timing.checks).toEqual({identities:true,metrics:true,messages:true,history:true});
  expect(timing.elapsed).toBeLessThanOrEqual(1000);
  await expect(select).toBeFocused();
  await checkRows(page,codes,values,better,info);
}

test('[V020] 依次切换左队和右队', async ({page},info) => {
  await installSwitches(page);
  await compare(page,...pair);
  await expect(area(page).locator('a')).toHaveAttribute('href','#/match/41');
  await timedSwitch(page,info,0,['MEX','BRA'],[mexico,brazil],Array(10).fill(null),true);
  await timedSwitch(page,info,1,['MEX','RSA'],[mexico,southAfrica],advantages,false);
  await page.getByRole('button',{name:'交换左右'}).click();
  await checkRows(page,['RSA','MEX'],[southAfrica,mexico],advantages,info);
  await openMatch(page,info,finalMeeting);
});

test('[V021] 连续交换两次逐帧核对双方身份、横条、优势与交手', async ({ page },info) => {
  await install(page,[sample(21,10,2,0),shootout]);
  await compare(page,...pair);
  await checkRows(page,pair,record,winners,info);
  for (const n of [1,2]) {
    const codes = n === 1 ? [...pair].reverse() : pair;
    const values = n === 1 ? [...record].reverse() : record;
    await page.evaluate(({codes,values,winners,names,source,rule,labels}) => {
      const root = () => document.querySelector('.team-comparison');
      const texts = s => Array.from(root().querySelectorAll(s), el => el.innerText);
      const visible = el => el?.checkVisibility({visibilityProperty:true,opacityProperty:true})
        && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
      const bars = Array.from(root().querySelectorAll('.comparison-row'), row =>
        Array.from(row.querySelectorAll('.comparison-track i'), el => el.style.cssText).reverse());
      function completeRow(row,i) {
        const cells = [...row.querySelectorAll('.comparison-value')];
        const label = row.querySelector('.comparison-label');
        if (!visible(row) || !visible(label) || label.firstChild?.textContent !== labels[i]
          || cells.length !== 2 || row.querySelectorAll('strong').length !== 2
          || row.querySelectorAll('.comparison-track i').length !== 2
          || (row.querySelector('.is-better span')?.innerText ?? null) !== winners[i]) return false;
        const numbers = values.map(side => parseFloat(side[i]));
        const max = Math.max(...numbers.map(Math.abs));
        return cells.every((cell,j) => {
          const code = cell.querySelector('span'), value = cell.querySelector('strong');
          const track = cell.querySelector('.comparison-track'), bar = track?.querySelector('i');
          const better = cell.querySelector('b'), win = winners[i] === codes[j];
          if (!visible(track) || !bar || bar.style.cssText !== bars[i][j]) return false;
          const box = track.getBoundingClientRect(), fill = bar.getBoundingClientRect();
          const length = max ? box.width * Math.abs(numbers[j]) / max / (i === 7 ? 2 : 1) : 0;
          const offset = i === 7 ? box.width / 2 - (numbers[j] < 0 ? length : 0) : 0;
          return cell.dataset.side === ['left','right'][j] && visible(code) && code.innerText === codes[j]
            && visible(value) && value.innerText === values[j][i]
            && cell.classList.contains('is-better') === win
            && (win ? visible(better) && better.innerText === '较优' : !better)
            && (!length || visible(bar)) && Math.abs(fill.width - length) < .05
            && Math.abs(fill.left - box.left - offset) < .05;
        });
      }
      window.swapTime = new Promise(resolve => {
        document.addEventListener('click', () => {
          const start = performance.now();
          function frame() {
            const pickers = [...root().querySelectorAll('.comparison-picker')];
            const rows = Array.from(root().querySelectorAll('.comparison-row'));
            const meetings = texts('.comparison-meetings li');
            const links = [...root().querySelectorAll('a')];
            const note = root().querySelector('.comparison-note');
            const ready = pickers.length === 2 && codes.every((c,i) => {
              const select = pickers[i].querySelector('select'), flag = pickers[i].querySelector('.comparison-identity img');
              const name = pickers[i].querySelector('.comparison-name');
              return visible(select) && select.value === c && select.selectedOptions[0]?.text === names[c]
                && visible(name) && name.innerText === names[c] && visible(flag) && flag.naturalWidth > 0
                && flag.alt === c && flag.getAttribute('src') === '/assets/flags/' + c + '.png';
            })
              && rows.length === 10 && rows.every(completeRow)
              && visible(note) && note.innerText.includes(source) && note.innerText.includes(rule)
              && meetings.length === 2 && /Brazil.*2:2.*阿根廷.*4:3/s.test(meetings[0])
              && /阿根廷.*2:0.*Brazil/s.test(meetings[1])
              && [...root().querySelectorAll('.comparison-meetings li')].every(visible)
              && links.every(visible) && links.map(a => a.hash).join() === '#/match/22,#/match/21';
            const elapsed = performance.now() - start;
            if (ready || elapsed > 1000) resolve({ready,elapsed});
            else requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        }, {once:true,capture:true});
      });
    },{codes,values,winners,names,source,rule,labels});
    await page.getByRole('button',{name:'交换左右'}).click();
    const timing = await page.evaluate(() => window.swapTime);
    await info.attach('swap-' + n,{body:JSON.stringify(timing),contentType:'application/json'});
    expect(timing.ready).toBe(true);
    expect(timing.elapsed).toBeLessThanOrEqual(1000);
    await checkRows(page,codes,values,winners,info);
  }
});

test('[V022] 混合交手逐一进入有效详情并保留缺译名回退和反向主客', async ({page},info) => {
  await install(page,[sample(21,10,2,0),sample(23,11,null,1),shootout],true);
  for (const id of [22,21]) {
    await compare(page,...pair);
    await expect(area(page).locator('select').nth(1).locator('option:checked')).toHaveText('Brazil');
    await expect(area(page).locator('.comparison-name')).toHaveText(['阿根廷','Brazil']);
    const list = area(page).locator('.comparison-meetings');
    await expect(list.locator('li')).toHaveText([/7月12日.*四分之一决赛.*Brazil.*2:2.*阿根廷.*加时赛.*点球大战 4:3/s,
      /7月11日.*四分之一决赛.*阿根廷.*比分暂不可用.*Brazil/s,/7月10日.*四分之一决赛.*阿根廷.*2:0.*Brazil/s]);
    expect(await list.locator('a').evaluateAll(links => links.map(a => a.hash))).toEqual(['#/match/22','#/match/21']);
    await openMatch(page,info,{id,codes:id === 22 ? ['BRA','ARG'] : pair,
      score:id === 22 ? [2,2] : [2,0], date:id === 22 ? '7月12日' : '7月10日',
      stage:'四分之一决赛',extra:id === 22,pens:id === 22});
  }
});
for (const [id,title,penaltyShootout] of [[31,'缺主队值',{away:3}],[32,'缺客队值',{home:4}],
  [33,'双方同为 4',{home:4,away:4}],[34,'有效 4:3',{home:4,away:3}]]) {
  test('[V022] 加时平局点球跨页 ' + title, async ({page},info) => {
    await install(page,[{ ...sample(id,12,2,2), extraTime:true, penaltyShootout }]);
    await compare(page,...pair);
    const root = area(page);
    const draw = ['1','0','1','0','0.0%','2','2','0','2.00','2.00'];
    await checkRows(page,pair,[draw,draw],Array(10).fill(null),info);
    await expect(root).not.toContainText(/未计入|数据不完整|undefined|4[-:]4/);
    await expect(root.locator('.comparison-meetings li')).toHaveText(/7月12日.*四分之一决赛.*阿根廷.*2:2.*Brazil.*加时赛/s);
    await expect(root.locator('.comparison-meetings')).toContainText(id === 34 ? '点球大战 4:3' : '点球结果不可用');
    await openMatch(page,info,{id,codes:pair,score:[2,2],date:'7月12日',stage:'四分之一决赛',
      extra:true,pens:id === 34 ? true : 'unavailable'});
  });
}
