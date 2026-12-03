import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatchCalendarFile, downloadMatchCalendarFile } from '../src/features/match-calendar/export.js';
import { resolveMatchKickoff } from '../src/features/match-calendar/kickoff.js';

const [firstMatch, secondMatch] = JSON.parse(readFileSync(new URL('../public/data/matches.json', import.meta.url), 'utf8'));
const english = {
  venueTbd: 'Venue TBD',
  snapshotDescription: 'Demo schedule snapshot. Times may change.',
};
const chinese = {
  venueTbd: '场馆待定',
  snapshotDescription: '演示赛程快照，时间可能调整。',
};

function exportInput(match = firstMatch) {
  return {
    matchId: match.id,
    kickoffUtc: resolveMatchKickoff(match).utc,
    homeName: match.home.name,
    awayName: match.away.name,
    venue: match.stadium,
    ...english,
  };
}

async function readCalendar(blob) {
  const bytes = Buffer.from(await blob.arrayBuffer());
  // Latin-1 preserves byte boundaries while splitting on the ASCII line endings.
  const physical = bytes.toString('latin1').split('\r\n');
  expect(physical.pop()).toBe('');
  const logical = [];
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (const line of physical) {
    expect(line).not.toMatch(/[\r\n]/);
    expect(line.length).toBeGreaterThan(0);
    expect(line.length).toBeLessThanOrEqual(75);
    const decoded = decoder.decode(Buffer.from(line, 'latin1'));
    if (decoded.startsWith(' ')) {
      expect(logical.length).toBeGreaterThan(0);
      logical[logical.length - 1] += decoded.slice(1);
    } else {
      logical.push(decoded);
    }
  }

  expect(logical.shift()).toBe('BEGIN:VCALENDAR');
  expect(logical.pop()).toBe('END:VCALENDAR');
  expect(logical.pop()).toBe('END:VEVENT');
  const eventStart = logical.indexOf('BEGIN:VEVENT');
  expect(eventStart).toBeGreaterThan(-1);
  const properties = lines => {
    const result = {};
    for (const line of lines) {
      const colon = line.indexOf(':');
      expect(colon).toBeGreaterThan(0);
      const key = line.slice(0, colon);
      expect(result).not.toHaveProperty(key);
      result[key] = line.slice(colon + 1);
    }
    return result;
  };
  return {
    bytes,
    physical,
    calendar: properties(logical.slice(0, eventStart)),
    event: properties(logical.slice(eventStart + 1)),
  };
}

const readText = value => value.replace(/\\([nN,;\\])/g, (_, escaped) => /n/i.test(escaped) ? '\n' : escaped);

describe('单场比赛日历文件', () => {
  let dom, createUrl, revokeUrl, click;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T02:03:04.567Z'));
    dom = new JSDOM('<body><main></main></body>');
    vi.stubGlobal('document', dom.window.document);
    createUrl = vi.spyOn(URL, 'createObjectURL');
    revokeUrl = vi.spyOn(URL, 'revokeObjectURL');
    click = vi.spyOn(dom.window.HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      expect(this.isConnected).toBe(true);
    });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    dom.window.close();
  });

  async function download(input = exportInput()) {
    const previousClicks = click.mock.calls.length;
    const previousUrls = createUrl.mock.calls.length;
    const file = createMatchCalendarFile(input);
    downloadMatchCalendarFile(file);
    expect(click).toHaveBeenCalledTimes(previousClicks + 1);
    expect(createUrl).toHaveBeenCalledTimes(previousUrls + 1);
    const anchor = click.mock.instances.at(-1);
    const blob = createUrl.mock.calls.at(-1)[0];
    expect(anchor.download).toBe(`worldcup-2026-match-${input.matchId}.ics`);
    expect(anchor.href).toBe(createUrl.mock.results.at(-1).value);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('text/calendar;charset=utf-8');
    return { blob, ...await readCalendar(blob) };
  }

  it('下载第 1 场并读回唯一容器、事件和全部必需属性', async () => {
    const { calendar, event } = await download();
    expect(calendar).toEqual({ VERSION: '2.0', PRODID: '-//WorldCup2026//Match Calendar//EN', CALSCALE: 'GREGORIAN' });
    expect(event).toEqual({
      UID: expect.stringMatching(/^\S+$/),
      DTSTAMP: '20261201T020304Z',
      DTSTART: '20260611T190000Z',
      SUMMARY: 'Mexico vs South Africa',
      LOCATION: 'Estadio Azteca\\, Mexico City',
      DESCRIPTION: english.snapshotDescription,
    });
    expect(document.body.innerHTML).toBe('<main></main>');
    expect(revokeUrl).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
    expect(revokeUrl).toHaveBeenCalledExactlyOnceWith(createUrl.mock.results[0].value);
  });

  it('按 UTF-8 字节折行并原样读回多语言、标点和组件形状的文本', async () => {
    const homeName = `${'A'.repeat(66)}⚽é${'墨'.repeat(40)},;\\\nBEGIN:VEVENT`;
    const awayName = 'Équipe 雪';
    const venue = 'Aréna, 北区; B\\C\r\nEND:VEVENT\rBEGIN:VCALENDAR';
    const { physical, event } = await download({ ...exportInput(), ...chinese, homeName, awayName, venue });
    expect(physical.some(line => line.startsWith(' '))).toBe(true);
    expect(physical.find(line => line.startsWith('SUMMARY:'))).toHaveLength(74);
    expect(readText(event.SUMMARY)).toBe(`${homeName} vs ${awayName}`);
    expect(readText(event.LOCATION)).toBe(venue.replace(/\r\n?/g, '\n'));
    expect(readText(event.DESCRIPTION)).toBe(chinese.snapshotDescription);
    expect(Object.keys(event).sort()).toEqual(['DESCRIPTION', 'DTSTAMP', 'DTSTART', 'LOCATION', 'SUMMARY', 'UID']);
  });

  it('沿用占位队名，并把对应语言的待定场馆和快照说明写入文件', async () => {
    const zh = await download({ ...exportInput(), ...chinese, venue: '  ', homeName: '附加赛胜者', awayName: '待定球队' });
    const en = await download({ ...exportInput(), venue: undefined, homeName: 'Play-off winner', awayName: 'Team TBD' });
    expect(zh.event.SUMMARY).toBe('附加赛胜者 vs 待定球队');
    expect(zh.event.LOCATION).toBe('场馆待定');
    expect(zh.event.DESCRIPTION).toBe(chinese.snapshotDescription);
    expect(en.event.SUMMARY).toBe('Play-off winner vs Team TBD');
    expect(en.event.LOCATION).toBe('Venue TBD');
    expect(en.event.DESCRIPTION).toBe(english.snapshotDescription);
  });

  it('重复、切换语言和确认改期保持 UID，切换比赛取得不同 UID 和事件', async () => {
    const original = await download();
    const repeated = await download();
    vi.setSystemTime(new Date('2026-12-02T02:03:04Z'));
    const localized = await download({ ...exportInput(), ...chinese, homeName: '墨西哥', awayName: '南非' });
    const moved = await download(exportInput({
      ...firstMatch,
      scheduleStatus: 'postponed',
      confirmedKickoff: { date: '2026-06-12', time: '14:00', timeZone: 'UTC−6' },
    }));
    const other = await download(exportInput(secondMatch));
    expect(repeated.bytes).toEqual(original.bytes);
    expect(localized.event.DTSTAMP).toBe('20261202T020304Z');
    expect(localized.event.UID).toBe(original.event.UID);
    expect(moved.event.UID).toBe(original.event.UID);
    expect(moved.event.DTSTART).toBe('20260612T200000Z');
    const oldFile = await readCalendar(original.blob);
    expect(oldFile.bytes).toEqual(original.bytes);
    expect(oldFile.event.DTSTART).toBe('20260611T190000Z');
    expect(other.event.UID).not.toBe(original.event.UID);
    expect(other.event.SUMMARY).toBe(`${secondMatch.home.name} vs ${secondMatch.away.name}`);
    expect(other.event.DTSTART).not.toBe(original.event.DTSTART);
    vi.runOnlyPendingTimers();
    expect(revokeUrl.mock.calls).toEqual(createUrl.mock.results.map(({ value }) => [value]));
  });

  it.each([
    [{ matchId: '1\r\nBEGIN:VEVENT' }, 'Invalid match ID'],
    [{ matchId: 0 }, 'Invalid match ID'],
    [{ kickoffUtc: undefined }, 'Invalid kickoff UTC'],
    [{ kickoffUtc: '20260611T190000Z\nBEGIN:VEVENT' }, 'Invalid kickoff UTC'],
  ])('文件生成失败时不创建浏览器下载资源 %#', (changes, message) => {
    expect(() => createMatchCalendarFile({ ...exportInput(), ...changes })).toThrow(message);
    expect(createUrl).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
    expect(document.body.innerHTML).toBe('<main></main>');
  });

  it('点击抛错时清理节点和 URL，随后仍可重新下载', async () => {
    const error = new Error('click failed');
    click.mockImplementationOnce(() => { throw error; });
    expect(() => downloadMatchCalendarFile(createMatchCalendarFile(exportInput()))).toThrow(error);
    expect(document.body.innerHTML).toBe('<main></main>');
    expect(revokeUrl).toHaveBeenCalledExactlyOnceWith(createUrl.mock.results[0].value);
    expect((await download()).event.DTSTART).toBe('20260611T190000Z');
  });

  it('创建链接抛错时也释放已经创建的 URL', () => {
    const error = new Error('createElement failed');
    vi.spyOn(document, 'createElement').mockImplementationOnce(() => { throw error; });
    expect(() => downloadMatchCalendarFile(createMatchCalendarFile(exportInput()))).toThrow(error);
    expect(revokeUrl).toHaveBeenCalledExactlyOnceWith(createUrl.mock.results[0].value);
    expect(document.body.innerHTML).toBe('<main></main>');
  });

  it('创建 URL 抛错时不创建临时节点或尝试回收不存在的 URL', () => {
    const error = new Error('createObjectURL failed');
    createUrl.mockImplementationOnce(() => { throw error; });
    const createElement = vi.spyOn(document, 'createElement');
    expect(() => downloadMatchCalendarFile(createMatchCalendarFile(exportInput()))).toThrow(error);
    expect(createElement).not.toHaveBeenCalled();
    expect(revokeUrl).not.toHaveBeenCalled();
  });
});
