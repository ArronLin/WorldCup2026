import { isValidISODate } from '../schedule-date-range/date-range.js';
import { L } from '../../utils.js';

export function teamName(side, teams) {
  // 与详情页保持相同的名称顺序，仅已登记的球队可单凭代码识别。
  const team = Object.hasOwn(teams, side.code) ? teams[side.code] : null;
  const names = [L(team?.name), L({ en: side.name, zh: side.nameZh })];
  return names.find(value => typeof value === 'string' && value.trim()) ?? team?.code;
}

function identifiable(side, teams) {
  if (typeof side?.code !== 'string' || !/^[A-Z]{3}$/.test(side.code)) return false;
  const name = teamName(side, teams);
  return typeof name === 'string' && name.trim() && !/^(null|undefined)$/i.test(name.trim());
}

function usableEvents(events) {
  return events == null || (Array.isArray(events) && events.every(event => event && typeof event === 'object'));
}

// 详情路由只接受十进制数字，getMatch 按数值找到首条。重复编号不能唯一指向对阵。
export function accessibleMatches({ matches, teams }) {
  const byId = new Map();
  for (const match of matches) {
    if (!Number.isSafeInteger(match?.id) || match.id < 0) continue;
    byId.set(match.id, byId.has(match.id) ? null : match);
  }
  return [...byId.values()].filter(match => match
    && identifiable(match.home, teams) && identifiable(match.away, teams)
    && match.home.code !== match.away.code
    && (match.date == null || match.date === '' || isValidISODate(match.date))
    && [match.stage, match.round].every(value => value == null || (typeof value === 'string' && !/[<>]/.test(value)))
    && usableEvents(match.goals) && usableEvents(match.cards));
}

function byTime(a, b) {
  const time = (b.savedAt ?? -1) - (a.savedAt ?? -1);
  if (time) return time;
  if (a.matchId === b.matchId) return a.index - b.index;
  if (a.matchId === null) return 1;
  if (b.matchId === null) return -1;
  return a.matchId < b.matchId ? -1 : 1;
}

function byDate(a, b) {
  const left = a.match.date || '';
  const right = b.match.date || '';
  return left === right ? byTime(a, b) : left > right ? -1 : 1;
}

export function projectFavorites(entries, matches, sort = 'time') {
  if (!entries || !matches || entries.some(entry => entry.valid === null)) return null;
  const byId = new Map(matches.map(match => [String(match.id), match]));
  const available = [];
  const unavailable = [];
  for (const entry of entries) {
    const match = entry.valid && byId.get(entry.matchId);
    if (match) available.push({ ...entry, match });
    else unavailable.push(entry);
  }
  available.sort(sort === 'date' ? byDate : byTime);
  unavailable.sort(byTime);
  return {
    rows: available.concat(unavailable),
    validCount: available.length,
    unavailableCount: unavailable.length,
  };
}
