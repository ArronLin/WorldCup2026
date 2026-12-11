// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import zh from '../public/i18n/zh.json';
import en from '../public/i18n/en.json';
import { setLang } from '../src/i18n.js';
import matchDetailView from '../src/views/match-detail.js';
import { getMatch, getMatches, getTeams } from '../src/store.js';

vi.mock('../src/store.js', () => ({ getMatch: vi.fn(), getMatches: vi.fn(), getTeams: vi.fn() }));
const match = { id: 1, stage: 'group', home: { code: 'AAA', nameZh: '甲队' }, away: { code: 'BBB', nameZh: '乙队' }, date: '2026-06-12', time: '20:00', stadium: '示例球场', attendance: 123, referee: 'Referee' };
const writeText = vi.fn();
let fulfill;
async function render(overrides = {}) {
  history.replaceState(null, "", "#/match/" + (overrides.id ?? 1));
  getMatch.mockResolvedValue({ ...match, ...overrides });
  document.body.innerHTML = await matchDetailView(overrides.id ?? 1);
  const button = document.querySelector('.match-detail-page button[data-copy-match]');
  expect(button).not.toBeNull();
  expect(button.type).toBe('button');
  expect(button.textContent.trim()).toBe('复制对阵信息');
  return { button, status: document.querySelector('[data-copy-match-status]') };
}
beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn(async url => ({ ok: true, json: async () => url === 'i18n/en.json' ? en : zh })));
  await setLang('zh');
  getTeams.mockResolvedValue({});
  getMatches.mockResolvedValue([match]);
  writeText.mockReset().mockImplementation(() => new Promise(resolve => { fulfill = resolve; }));
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});
afterEach(() => { vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'clipboard'); document.body.innerHTML = ''; });

it.each(['zh', 'en'])('[V001] 复制当前部署的完整比赛链接 %s', async lang => {
  const originalUrl = location.href;
  try {
    jsdom.reconfigure({ url: 'https://example.org:8443/cup/?mock#/match/1' });
    await setLang(lang);
    getMatch.mockResolvedValue(match);
    document.body.innerHTML = await matchDetailView(1);
    const button = document.querySelector('button[data-copy-match-link]');
    const status = document.querySelector('[data-copy-match-link-status]');
    expect(button).not.toBeNull();
    expect(button.type).toBe('button');
    expect(button.textContent).toBe(lang === 'zh' ? '复制比赛链接' : 'Copy match link');
    expect(status.getAttribute('role')).toBe('status');
    button.click();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('https://example.org:8443/cup/#/match/1');
    expect(status.textContent).toBe('');
    fulfill();
    await Promise.resolve();
    expect(status.textContent).toBe(lang === 'zh' ? '已复制比赛链接' : 'Match link copied');
    expect(document.querySelector('[data-copy-match-status]').textContent).toBe('');
  } finally {
    jsdom.reconfigure({ url: originalUrl });
  }
});

it('[V029] 无效比赛保留返回入口且不提供链接操作', async () => {
  getMatch.mockResolvedValue(undefined);
  document.body.innerHTML = await matchDetailView(999);
  expect(document.querySelector('a.back-link')?.getAttribute('href')).toBe('#/schedule');
  expect(document.querySelector('[data-copy-match-link]')).toBeNull();
  expect(writeText).not.toHaveBeenCalled();
});

it('真实词典双向切换、缺译回退与分享文本', async () => {
  const bilingual = { ...match, home: { code: 'AAA', name: 'Alpha', nameZh: '甲队' }, away: { code: 'BBB', name: 'Beta' }, stadium: 'AT&T Stadium, Arlington' };
  getMatch.mockResolvedValue(bilingual);
  history.replaceState(null, '', '#/match/1');
  for (const lang of ['zh', 'en', 'zh']) {
    await setLang(lang);
    document.body.innerHTML = await matchDetailView(1);
    const button = document.querySelector('[data-copy-match]');
    const status = document.querySelector('[data-copy-match-status]');
    const chinese = lang === 'zh';
    const expected = chinese ? '甲队 vs Beta｜2026年6月12日 20:00｜AT&T体育场，阿灵顿' : 'Alpha vs Beta｜June 12, 2026 20:00｜AT&T Stadium, Arlington';
    expect(document.documentElement.lang).toBe(lang);
    expect(button.textContent.trim()).toBe(chinese ? '复制对阵信息' : 'Copy match info');
    writeText.mockResolvedValueOnce(undefined);
    button.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenLastCalledWith(expected);
    expect(status.textContent).toBe(chinese ? '已复制对阵信息' : 'Match info copied');
    writeText.mockRejectedValueOnce(Error('denied'));
    button.click();
    await Promise.resolve();
    expect(status.textContent).toBe(chinese ? '请手动复制' : 'Please copy manually');
    expect(fallback().hidden).toBe(false);
    expect(fallback().value).toBe(expected);
  }
});

it.each(['zh', 'en'])('详情快照说明可见 %s', async lang => {
  await setLang(lang);
  getMatch.mockResolvedValue(match);
  document.body.innerHTML = await matchDetailView(1);
  const notice = document.querySelector('[data-match-snapshot]');
  expect(notice?.textContent.trim()).toBe(lang === 'zh' ? '演示赛程快照，时间可能调整。' : 'Demo schedule snapshot. Times may change.');
  expect(notice.hidden).toBe(false);
  expect(getComputedStyle(notice).display).not.toBe('none');
  expect(getComputedStyle(notice).visibility).not.toBe('hidden');
});

describe('真实比赛详情复制入口（合成赛事数据）', () => {
  it('同步发起唯一写入，在兑现后才显示成功', async () => {
    const { button, status } = await render();
    button.click();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('甲队 vs 乙队｜2026年6月12日 20:00｜示例球场');
    expect(status.textContent.trim()).toBe('');
    fulfill();
    await Promise.resolve();
    expect(status.textContent.trim()).toBe('已复制对阵信息');
    document.querySelector('[data-copy-match-field=stadium]').textContent = '新球场';
    button.click();
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenLastCalledWith('甲队 vs 乙队｜2026年6月12日 20:00｜新球场');
    expect(status.textContent.trim()).toBe('');
    fulfill();
    await Promise.resolve();
    expect(status.textContent.trim()).toBe('已复制对阵信息');
  });
  it('只有队名时也能复制，切换详情后使用另一场内容', async () => {
    const { button, status } = await render({ date: undefined, time: undefined, stadium: undefined });
    button.click();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('甲队 vs 乙队');
    fulfill();
    await Promise.resolve();
    expect(status.textContent.trim()).toBe('已复制对阵信息');
    const next = await render({ id: 2, home: { code: 'CCC', nameZh: '丙队' } });
    next.button.click();
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenLastCalledWith('丙队 vs 乙队｜2026年6月12日 20:00｜示例球场');
    fulfill();
    await Promise.resolve();
    expect(next.status.textContent.trim()).toBe('已复制对阵信息');
  });
});

const expected = '甲队 vs 乙队｜2026年6月12日 20:00｜示例球场';

it.each(['01', '01/'])('[V032] 前导零入口 #/match/%s 独立复制规范链接及摘要', async path => {
  const originalUrl = location.href;
  try {
    jsdom.reconfigure({ url: `https://example.org:8443/cup/?mock#/match/${path}` });
    getMatch.mockResolvedValue(match);
    document.body.innerHTML = await matchDetailView('01');
    const link = document.querySelector('[data-copy-match-link]');
    const info = document.querySelector('[data-copy-match]');
    const linkStatus = document.querySelector('[data-copy-match-link-status]');
    const infoStatus = document.querySelector('[data-copy-match-status]');
    link.click();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenLastCalledWith('https://example.org:8443/cup/#/match/1');
    expect(linkStatus.textContent).toBe('');
    expect(infoStatus.textContent).toBe('');
    expect(link.disabled).toBe(true);
    expect(info.disabled).toBe(false);
    fulfill();
    await Promise.resolve();
    expect(linkStatus.textContent).toBe('已复制比赛链接');
    expect(infoStatus.textContent).toBe('');
    expect(link.disabled).toBe(false);
    info.click();
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenLastCalledWith(expected);
    expect(infoStatus.textContent).toBe('');
    expect(linkStatus.textContent).toBe('已复制比赛链接');
    expect(info.disabled).toBe(true);
    fulfill();
    await Promise.resolve();
    expect(infoStatus.textContent).toBe('已复制对阵信息');
    expect(linkStatus.textContent).toBe('已复制比赛链接');
    expect(info.disabled).toBe(false);
  } finally {
    jsdom.reconfigure({ url: originalUrl });
  }
});

it.each(['resolve', 'reject'])('[V033] 前导零入口下一场隔离旧链接回调 %s', async outcome => {
  const next = { ...match, id: 2, home: { code: 'CCC', nameZh: '丙队' } };
  getMatches.mockResolvedValue([match, next]);
  getMatch.mockResolvedValue(match);
  history.replaceState(null, '', '#/match/01/');
  document.body.innerHTML = await matchDetailView('01');
  let resolveOld, rejectOld;
  writeText.mockImplementationOnce(() => new Promise((resolve, reject) => { resolveOld = resolve; rejectOld = reject; }));
  document.querySelector('[data-copy-match-link]').click();
  expect(writeText).toHaveBeenCalledTimes(1);
  expect(writeText).toHaveBeenLastCalledWith(`${location.origin}${location.pathname}#/match/1`);
  const old = document.querySelector('.match-detail-page');
  const nextLink = old.querySelector('.match-detail-navigation a[href="#/match/2"]');
  expect(nextLink).not.toBeNull();
  history.replaceState(null, '', nextLink.getAttribute('href'));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  getMatch.mockResolvedValue(next);
  document.body.innerHTML = await matchDetailView(2);
  const current = document.querySelector('.match-detail-page');
  if (outcome === 'resolve') resolveOld(); else rejectOld(Error('old failure'));
  await Promise.resolve();
  for (const root of [old, current]) {
    for (const prefix of ['data-copy-match', 'data-copy-match-link']) {
      expect(root.querySelector(`[${prefix}-status]`).textContent).toBe('');
      expect(root.querySelector(`[${prefix}-fallback]`).value).toBe('');
      expect(root.querySelector(`[${prefix}-fallback]`).hidden).toBe(true);
    }
  }
  const link = current.querySelector('[data-copy-match-link]');
  expect(link.disabled).toBe(false);
  link.click();
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(writeText).toHaveBeenLastCalledWith(`${location.origin}${location.pathname}#/match/2`);
  fulfill();
  await Promise.resolve();
  expect(current.querySelector('[data-copy-match-link-status]').textContent).toBe('已复制比赛链接');
  expect(current.querySelector('[data-copy-match-status]').textContent).toBe('');
});

function fallback() { return document.querySelector('[data-copy-match-fallback]'); }
function assertFallback(status, value) {
  expect(status.textContent).toBe('请手动复制');
  const field = fallback();
  expect(field.hidden).toBe(false);
  expect(field.readOnly).toBe(true);
  expect(field.value).toBe(value);
  field.focus();
  field.select();
  expect(document.activeElement).toBe(field);
  expect(field.selectionEnd - field.selectionStart).toBe(value.length);
}
it.each(['missing', 'sync', 'denied', 'other'])('失败回退 %s', async kind => {
  const { button, status } = await render();
  button.click();
  fulfill();
  await Promise.resolve();
  expect(status.textContent).toBe('已复制对阵信息');
  if (kind === 'missing') Reflect.deleteProperty(navigator, 'clipboard');
  else if (kind === 'sync') writeText.mockImplementation(() => { throw Error('sync'); });
  else writeText.mockRejectedValue(new DOMException('failed', kind === 'denied' ? 'NotAllowedError' : 'UnknownError'));
  button.click();
  await Promise.resolve();
  assertFallback(status, expected);
});
it('等待中字段改变仍回退原始纯文本', async () => {
  let reject;
  writeText.mockImplementation(() => new Promise((_, r) => { reject = r; }));
  const { button, status } = await render({ stadium: '<球场 &>' });
  button.click();
  const original = writeText.mock.calls[0][0];
  expect(original).toContain('<球场 &>');
  document.querySelector('[data-copy-match-field=stadium]').textContent = '改变';
  reject(Error('failed'));
  await Promise.resolve();
  assertFallback(status, original);
});
it.each(['match', 'language', 'leave'])('切换 %s 即时清除并阻止旧节点写入', async kind => {
  const { button, status } = await render();
  writeText.mockRejectedValue(Error('fail'));
  button.click();
  await Promise.resolve();
  assertFallback(status, expected);
  const field = fallback();
  if (kind === 'language') await setLang('en');
  else {
    history.replaceState(null, '', kind === 'match' ? '#/match/2' : '#/schedule');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  expect(status.textContent).toBe('');
  expect(field.value).toBe('');
  expect(field.hidden).toBe(true);
  button.click();
  expect(writeText).toHaveBeenCalledTimes(1);
});
it.each(['match', 'language', 'leave'].flatMap(kind => ['resolve', 'reject'].flatMap(outcome => ['none', 'success', 'fallback'].map(next => [kind, outcome, next]))))('隔离旧回调 %s %s %s', async (kind, outcome, next) => {
  let resolveOld, rejectOld;
  writeText.mockImplementationOnce(() => new Promise((resolve, reject) => { resolveOld = resolve; rejectOld = reject; }));
  const old = await render();
  old.button.click();
  if (kind === 'language') await setLang('en');
  else if (kind !== 'repeat') {
    history.replaceState(null, '', kind === 'match' ? '#/match/2' : '#/schedule');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  expect(old.status.textContent).toBe('');
  let current = old;
  if (kind !== 'repeat') {
    if (kind === 'language') await setLang('zh');
    current = await render({ id: kind === 'match' ? 2 : 1, stadium: '新球场' });
  }
  if (next !== 'none') {
    if (next === 'success') writeText.mockResolvedValue(undefined);
    else writeText.mockRejectedValue(Error('new failure'));
    current.button.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenLastCalledWith(expected.replace('示例球场', '新球场'));
  }
  if (outcome === 'resolve') resolveOld(); else rejectOld(Error('old failure'));
  await Promise.resolve();
  expect(current.status.textContent).toBe(next === 'success' ? '已复制对阵信息' : next === 'fallback' ? '请手动复制' : '');
  if (next === 'fallback') assertFallback(current.status, writeText.mock.calls[1][0]);
  else expect(fallback().hidden).toBe(true);
  if (kind !== 'repeat') expect(old.status.textContent).toBe('');
});

it.each(['match', 'language', 'leave'])('成功反馈切换 %s 即时清除', async kind => {
  const { button, status } = await render();
  button.click();
  fulfill();
  await Promise.resolve();
  expect(status.textContent).toBe('已复制对阵信息');
  if (kind === 'language') await setLang('en');
  else {
    history.replaceState(null, '', kind === 'match' ? '#/match/2' : '#/schedule');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  expect(status.textContent).toBe('');
  expect(fallback().value).toBe('');
  button.click();
  expect(writeText).toHaveBeenCalledTimes(1);
});
it.each(['match', 'language'].flatMap(kind => ['resolve', 'reject'].map(outcome => [kind, outcome])))('重绘前旧回调 %s %s 不复活', async (kind, outcome) => {
  let resolveOld, rejectOld;
  writeText.mockImplementationOnce(() => new Promise((resolve, reject) => { resolveOld = resolve; rejectOld = reject; }));
  const { button, status } = await render();
  button.click();
  if (kind === 'language') {
    await setLang('en');
    await setLang('zh');
  } else {
    history.replaceState(null, '', '#/match/2');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    history.replaceState(null, '', '#/match/1');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  if (outcome === 'resolve') resolveOld(); else rejectOld(Error('old failure'));
  await Promise.resolve();
  expect(status.textContent).toBe('');
  expect(fallback().hidden).toBe(true);
  expect(fallback().value).toBe('');
  button.click();
  expect(writeText).toHaveBeenCalledTimes(1);
  const current = await render({ stadium: '新球场' });
  current.button.click();
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(writeText).toHaveBeenLastCalledWith(expected.replace('示例球场', '新球场'));
});


async function sharing() {
  await render();
  let clipboard;
  const requests = [];
  writeText.mockImplementation(text => new Promise((resolve, reject) => {
    requests.push({ text, write: () => { clipboard = text; }, resolve, reject });
  }));
  const controls = Object.fromEntries(['info', 'link'].map(kind => {
    const prefix = kind === 'info' ? 'data-copy-match' : 'data-copy-match-link';
    return [kind, {
      button: document.querySelector(`button[${prefix}]`),
      status: document.querySelector(`[${prefix}-status]`),
      fallback: document.querySelector(`[${prefix}-fallback]`),
      value: kind === 'info' ? expected : `${location.origin}${location.pathname}#/match/1`,
      success: kind === 'info' ? zh['match.copyInfo.success'] : zh['match.copyLink.success'],
      failure: kind === 'info' ? zh['match.copyInfo.fallback'] : zh['match.copyLink.fallback'],
    }];
  }));
  function start(kind) {
    const c = controls[kind];
    c.button.click();
    const request = requests.at(-1);
    expect(request.text).toBe(c.value);
    expect(c.button.disabled).toBe(true);
    expect(c.status.textContent).toBe('');
    expect(c.fallback.hidden).toBe(true);
    expect(c.fallback.value).toBe('');
    return request;
  }
  async function finish(kind, request, success = true, actualWrite = true) {
    if (success) {
      if (actualWrite) request.write();
      request.resolve();
    } else request.reject(Error('denied'));
    await Promise.resolve();
    const c = controls[kind];
    expect(c.button.disabled).toBe(false);
    expect(c.status.textContent).toBe(success ? c.success : c.failure);
    expect(c.fallback.hidden).toBe(success);
    expect(c.fallback.value).toBe(success ? '' : c.value);
  }
  return { controls, start, finish, requests, clipboard: () => clipboard };
}

it.each([['[V005]', 'info', 'link'], ['[V006]', 'link', 'info']])('%s sequential %s then %s', async (_, first, second) => {
  const s = await sharing();
  await s.finish(first, s.start(first));
  expect(s.clipboard()).toBe(s.controls[first].value);
  await s.finish(second, s.start(second));
  expect(s.clipboard()).toBe(s.controls[second].value);
  expect(s.controls[first].status.textContent).toBe(s.controls[first].success);
  expect(writeText).toHaveBeenCalledTimes(2);
});
it.each([['[V007]', 'info', 'link'], ['[V008]', 'link', 'info']])('%s independent success %s failure %s', async (_, first, second) => {
  const s = await sharing();
  await s.finish(first, s.start(first));
  await s.finish(second, s.start(second), false);
  expect(s.controls[first].status.textContent).toBe(s.controls[first].success);
  expect(s.controls[first].fallback.hidden).toBe(true);
  expect(s.clipboard()).toBe(s.controls[first].value);
  expect(writeText).toHaveBeenCalledTimes(2);
});
it.each([['[V009]', 'info', 'link'], ['[V010]', 'link', 'info']])('%s repeat guard %s', async (_, first, second) => {
  const s = await sharing();
  const pending = s.start(first);
  expect(writeText).toHaveBeenCalledTimes(1);
  const button = s.controls[first].button;
  const observed = vi.fn();
  document.addEventListener('click', observed);
  try {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(observed).toHaveBeenCalledTimes(1);
    expect(observed.mock.calls[0][0].target).toBe(button);
  } finally { document.removeEventListener('click', observed); }
  expect(writeText).toHaveBeenCalledTimes(1);
  expect(s.controls[second].button.disabled).toBe(false);
  const other = s.start(second);
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(writeText).toHaveBeenLastCalledWith(s.controls[second].value);
  await s.finish(second, other);
  expect(button.disabled).toBe(true);
  await s.finish(first, pending);
  expect(s.controls[second].status.textContent).toBe(s.controls[second].success);
});
it.each([['[V011]', 'info', true], ['[V012]', 'info', false], ['[V013]', 'link', true], ['[V014]', 'link', false]])('%s retry %s after success=%s', async (_, kind, success) => {
  const s = await sharing();
  await s.finish(kind, s.start(kind), success);
  await s.finish(kind, s.start(kind), !success);
  expect(writeText).toHaveBeenCalledTimes(2);
});
it.each([['[V015]', 'info', 'link', false], ['[V015]', 'info', 'link', true], ['[V016]', 'link', 'info', false]])('%s interleaved %s then %s separated writes=%s', async (_, first, second, separated) => {
  const s = await sharing();
  const a = s.start(first), b = s.start(second);
  if (separated) { a.write(); b.write(); }
  await s.finish(second, b, true, !separated);
  expect(s.controls[first].button.disabled).toBe(true);
  await s.finish(first, a, true, !separated);
  expect(s.controls[second].status.textContent).toBe(s.controls[second].success);
  expect(s.clipboard()).toBe(s.controls[separated ? second : first].value);
  expect(writeText).toHaveBeenCalledTimes(2);
});

it.each([['[V017]', 'zh'], ['[V018]', 'en']])('%s localized buttons and success %s', async (_, lang) => {
  await setLang(lang);
  history.replaceState(null, '', '#/match/1');
  getMatch.mockResolvedValue(match);
  document.body.innerHTML = await matchDetailView(1);
  const dict = lang === 'zh' ? zh : en;
  expect(document.querySelector('[data-copy-match]').textContent.trim()).toBe(dict['match.copyInfo.button']);
  const button = document.querySelector('[data-copy-match-link]');
  expect(button.textContent.trim()).toBe(dict['match.copyLink.button']);
  button.click(); fulfill(); await Promise.resolve();
  expect(document.querySelector('[data-copy-match-link-status]').textContent).toBe(dict['match.copyLink.success']);
  expect(document.querySelector('[data-copy-match-status]').textContent).toBe('');
});

it.each([['[V019]', 'zh', 'denied'], ['[V020]', 'zh', 'missing'], ['[V021]', 'en', 'denied'], ['[V022]', 'en', 'missing'], ['sync', 'zh', 'sync']])('%s localized fallback %s %s', async (_, lang, mode) => {
  await setLang(lang);
  history.replaceState(null, '', '#/match/1');
  getMatch.mockResolvedValue(match);
  document.body.innerHTML = await matchDetailView(1);
  if (mode === 'missing') Reflect.deleteProperty(navigator, 'clipboard');
  else if (mode === 'sync') writeText.mockImplementation(() => { throw Error('sync'); });
  else writeText.mockRejectedValue(Error('denied'));
  document.querySelector('[data-copy-match-link]').click();
  await Promise.resolve();
  const field = document.querySelector('[data-copy-match-link-fallback]');
  expect(document.querySelector('[data-copy-match-link-status]').textContent).toBe(lang === 'zh' ? '未能复制比赛链接，请手动复制下方网址' : 'Could not copy the match link. Please copy the URL below.');
  expect(field.hidden).toBe(false);
  expect(field.readOnly).toBe(true);
  expect(field.getAttribute('aria-label')).toBe(lang === 'zh' ? '复制比赛链接' : 'Copy match link');
  field.focus(); field.select();
  expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe(`${location.origin}${location.pathname}#/match/1`);
});

it('[V023] switch clears both feedback fields', async () => {
  const s = await sharing();
  await s.finish('info', s.start('info'));
  await s.finish('link', s.start('link'), false);
  history.replaceState(null, '', '#/match/2');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  for (const c of Object.values(s.controls)) {
    expect(c.status.textContent).toBe(''); expect(c.fallback.hidden).toBe(true); expect(c.fallback.value).toBe('');
  }
  await render({ id: 2 });
  document.querySelector('[data-copy-match-link]').click();
  expect(writeText).toHaveBeenLastCalledWith(`${location.origin}${location.pathname}#/match/2`);
});

it.each([['[V024]', 'info', true], ['[V025]', 'info', false], ['[V026]', 'link', true], ['[V027]', 'link', false]])('%s stale %s success=%s cannot unlock replacement', async (_, kind, success) => {
  const s = await sharing();
  const old = s.start(kind);
  history.replaceState(null, '', '#/match/2');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await render({ id: 2 });
  const prefix = kind === 'info' ? 'data-copy-match' : 'data-copy-match-link';
  const button = document.querySelector(`button[${prefix}]`);
  button.click();
  const current = s.requests.at(-1);
  if (success) old.resolve(); else old.reject(Error('old failure'));
  await Promise.resolve();
  expect(button.disabled).toBe(true);
  expect(document.querySelector(`[${prefix}-status]`).textContent).toBe('');
  expect(document.querySelector(`[${prefix}-fallback]`).value).toBe('');
  current.resolve(); await Promise.resolve();
  expect(button.disabled).toBe(false);
  expect(document.querySelector(`[${prefix}-status]`).textContent).toBe(s.controls[kind].success);
});

it('[V028] link language round trip', async () => {
  history.replaceState(null, '', '#/match/1');
  getMatch.mockResolvedValue(match);
  for (const lang of ['zh', 'en', 'zh']) {
    await setLang(lang);
    document.body.innerHTML = await matchDetailView(1);
    const dict = lang === 'zh' ? zh : en;
    const button = document.querySelector('[data-copy-match-link]');
    const status = document.querySelector('[data-copy-match-link-status]');
    expect(button.textContent.trim()).toBe(dict['match.copyLink.button']);
    expect(document.querySelector('[data-copy-match]').textContent.trim()).toBe(dict['match.copyInfo.button']);
    writeText.mockResolvedValueOnce(undefined); button.click(); await Promise.resolve();
    expect(status.textContent).toBe(dict['match.copyLink.success']);
    writeText.mockRejectedValueOnce(Error('denied')); button.click(); await Promise.resolve();
    expect(status.textContent).toBe(dict['match.copyLink.fallback']);
    expect(document.querySelector('[data-copy-match-link-fallback]').value).toBe(`${location.origin}${location.pathname}#/match/1`);
  }
});
