import { describe, expect, it } from 'vitest';
import matches from '../public/data/matches.json';
import { resolveMatchKickoff } from '../src/features/match-calendar/kickoff.js';

const firstMatch = matches.find(({ id }) => id === 1);
const confirmedKickoff = { date: '2026-06-12', time: '14:00', timeZone: 'UTC−6' };
const newYork = 'America/New_York';

describe('单场比赛开球时间判定', () => {
  it.each([
    ['旧赛程', firstMatch],
    ['明确已排定', { ...firstMatch, scheduleStatus: 'scheduled' }],
    ['同记录时区字段', { ...firstMatch, time: '13:00', timeZone: 'UTC−6' }],
    ['两个等价偏移', { ...firstMatch, timeZone: 'UTC-06:00' }],
  ])('%s使用第 1 场的开球时间', (_, match) => {
    expect(resolveMatchKickoff(match)).toEqual({ status: 'ready', utc: '20260611T190000Z' });
  });

  it('取消优先于原开球时间及新时间', () => {
    expect(resolveMatchKickoff({ ...firstMatch, scheduleStatus: 'cancelled', confirmedKickoff }))
      .toEqual({ status: 'cancelled' });
  });

  it.each([{}, { confirmedKickoff: null }])('未确认新时间时保留延期状态', (fields) => {
    expect(resolveMatchKickoff({ ...firstMatch, scheduleStatus: 'postponed', ...fields }))
      .toEqual({ status: 'postponed_unconfirmed' });
  });

  it('确认改期后采用新开球时间', () => {
    const match = Object.freeze({ ...firstMatch, scheduleStatus: 'postponed', confirmedKickoff });
    expect(resolveMatchKickoff(match)).toEqual({ status: 'ready', utc: '20260612T200000Z' });
  });

  it.each([
    { time: '14:00 UTC−6' },
    { date: '2026-06-12', timeZone: 'UTC−6' },
    { date: '2026-06-12', time: '14:00' },
    { ...confirmedKickoff, date: '2026-02-29' },
    { ...confirmedKickoff, time: '24:00' },
    { ...confirmedKickoff, time: '14:00 UTC−5' },
    '',
  ])('已提供但无法确定的新时间不回退到原赛程（%j）', (kickoff) => {
    const match = { ...firstMatch, scheduleStatus: 'postponed', timeZone: 'UTC−6', confirmedKickoff: kickoff };
    expect(resolveMatchKickoff(match)).toEqual({ status: 'invalid_kickoff' });
  });

  it.each([
    { date: undefined }, { date: '2026-06-31' }, { time: undefined },
    { time: '13:00' }, { time: '13:60 UTC−6' }, { time: '0:00 p.m. UTC−6' },
    { time: '13:00 p.m. UTC−6' }, { time: '13:00 UTC+24' },
    { time: '13:00 UTC−6:60' }, { time: '13:00 UTC−6x' },
    { timeZone: 'UTC−5' }, { timeZone: '' }, { timeZone: null },
    { timeZone: undefined }, { scheduleStatus: undefined }, { scheduleStatus: null },
    { scheduleStatus: 'rescheduled' },
  ])('普通赛程字段缺失、无效或冲突时阻止导出（%j）', (fields) => {
    expect(resolveMatchKickoff({ ...firstMatch, ...fields })).toEqual({ status: 'invalid_kickoff' });
  });

  it.each([
    ['2026-01-01', '12:00 a.m. UTC+5:30', '20251231T183000Z'],
    ['2026-01-31', '11:45 p.m. UTC−03:30', '20260201T031500Z'],
    ['2028-02-29', '12:00 p.m. UTC', '20280229T120000Z'],
    ['0001-01-01', '00:00 UTC', '00010101T000000Z'],
  ])('%s %s 按固定偏移换算', (date, time, utc) => {
    expect(resolveMatchKickoff({ date, time })).toEqual({ status: 'ready', utc });
  });

  it.each([
    null,
    { date: '0001-01-01', time: '00:00 UTC+1' },
    { date: '9999-12-31', time: '23:00 UTC−1' },
  ])('无法表示的开球时刻阻止导出（%j）', (match) => {
    expect(resolveMatchKickoff(match)).toEqual({ status: 'invalid_kickoff' });
  });
});

describe('按赛程地区时区确定开球时刻', () => {
  it('第 1 场在 UTC 和北京时间显示同一场开球', () => {
    const { utc } = resolveMatchKickoff(firstMatch);
    expect(utc).toBe('20260611T190000Z');
    const iso = utc.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z');
    const instant = new Date(iso);
    const display = (timeZone) => new Intl.DateTimeFormat('sv-SE', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(instant);
    expect(display('UTC')).toBe('2026-06-11 19:00');
    expect(display('Asia/Shanghai')).toBe('2026-06-12 03:00');
  });

  it.each([
    ['纽约冬季', '2026-01-15', '12:00', newYork, '20260115T170000Z'],
    ['纽约夏季', '2026-06-15', '12:00 America/New_York', undefined, '20260615T160000Z'],
    ['午夜跨年', '2026-01-01', '12:00 a.m.', 'Asia/Kolkata', '20251231T183000Z'],
    ['跨月', '2026-01-31', '11:45 p.m.', 'America/St_Johns', '20260201T031500Z'],
    ['春季跳时前', '2026-03-08', '01:59', newYork, '20260308T065900Z'],
    ['春季跳时后', '2026-03-08', '03:00', newYork, '20260308T070000Z'],
    ['秋季第一次出现', '2026-11-01', '01:30 UTC−4', newYork, '20261101T053000Z'],
    ['秋季第二次出现', '2026-11-01', '01:30 America/New_York', 'UTC−5', '20261101T063000Z'],
    ['两处地区一致', '2026-06-15', '12:00 America/New_York', 'america/new_york', '20260615T160000Z'],
    ['偏移仅回拨半小时', '2026-04-05', '01:45 UTC+10:30', 'Australia/Lord_Howe', '20260404T151500Z'],
    ['地区时区使用整天跳过后的偏移', '2011-12-31', '00:30', 'Pacific/Apia', '20111230T103000Z'],
    ['历史偏移精确到秒', '1900-01-01', '12:00', 'Europe/Paris', '19000101T115039Z'],
  ])('%s得到固定 UTC', (_, date, time, timeZone, utc) => {
    const record = timeZone === undefined ? { date, time } : { date, time, timeZone };
    expect(resolveMatchKickoff(record)).toEqual({ status: 'ready', utc });
  });

  it.each([
    ['纽约跳时', '2026-03-08', '02:30', newYork],
    ['跳时且给出偏移', '2026-03-08', '02:30 UTC−5', newYork],
    ['纽约回拨未消歧', '2026-11-01', '01:30', newYork],
    ['纽约回拨偏移不匹配', '2026-11-01', '01:30 UTC−6', newYork],
    ['偏移不适用于比赛日', '2026-06-15', '12:00 UTC−5', newYork],
    ['不同地区恰好同偏移', '2026-01-15', '12:00 America/Toronto', newYork],
    ['非法地区', '2026-06-15', '12:00 UTC−4', 'America/Unknown'],
    ['地区字段为空', '2026-06-15', '12:00 America/New_York', ''],
    ['裸偏移不属于支持的格式', '2026-06-15', '12:00', '+01:00'],
    ['当地日期被跳过', '2011-12-30', '12:00', 'Pacific/Apia'],
    ['缺少时区时场馆不能提供替代依据', '2026-06-15', '12:00', undefined],
  ])('%s时阻止导出', (_, date, time, timeZone) => {
    const record = { date, time, stadium: 'New York, USA' };
    if (timeZone !== undefined) record.timeZone = timeZone;
    expect(resolveMatchKickoff(record)).toEqual({ status: 'invalid_kickoff' });
  });

  it('确认改期只使用新记录的地区时区和偏移', () => {
    const match = {
      ...firstMatch,
      timeZone: 'America/Mexico_City',
      scheduleStatus: 'postponed',
      confirmedKickoff: { date: '2026-11-01', time: '01:30 UTC−5', timeZone: newYork },
    };
    expect(resolveMatchKickoff(match)).toEqual({ status: 'ready', utc: '20261101T063000Z' });
    expect(resolveMatchKickoff({
      ...match,
      confirmedKickoff: { date: '2026-11-01', time: '01:30', timeZone: newYork },
    })).toEqual({ status: 'invalid_kickoff' });
  });
});
