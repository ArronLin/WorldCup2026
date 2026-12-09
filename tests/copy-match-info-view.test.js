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
  return { button, status: document.querySelector('.match-detail-page [role=status]') };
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
it.each(['match', 'language', 'leave', 'repeat'].flatMap(kind => ['resolve', 'reject'].flatMap(outcome => (kind === 'repeat' ? ['success', 'fallback'] : ['none', 'success', 'fallback']).map(next => [kind, outcome, next]))))('隔离旧回调 %s %s %s', async (kind, outcome, next) => {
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
    expect(writeText).toHaveBeenLastCalledWith(kind === 'repeat' ? expected : expected.replace('示例球场', '新球场'));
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
