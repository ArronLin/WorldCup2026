function record(code) {
  return { code, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0n, goalsAgainst: 0n, excluded: 0 };
}

function addScore(team, scored, conceded) {
  team.played++;
  team.goalsFor += BigInt(scored);
  team.goalsAgainst += BigInt(conceded);
  if (scored > conceded) team.won++;
  else if (scored < conceded) team.lost++;
  else team.drawn++;
}

// 每行依次指定指标、较优方向（取大、取小或中性）、显示小数位。
const metrics = [
  ['played', 0], ['won', 1], ['drawn', 0], ['lost', -1], ['winRate', 1, 1],
  ['goalsFor', 1], ['goalsAgainst', -1], ['goalDifference', 1], ['avgFor', 1, 2], ['avgAgainst', -1, 2],
];

// 单场是安全整数，累计与放大后的分子仍可能超过安全范围。
function rounded(numerator, denominator) {
  return numerator / denominator + BigInt((numerator % denominator) * 2n >= denominator);
}

function quantize(team) {
  const count = BigInt(team.played);
  return {
    ...team,
    goalDifference: team.goalsFor - team.goalsAgainst,
    winRate: count ? rounded(BigInt(team.won) * 1000n, count) : null,
    avgFor: count ? rounded(team.goalsFor * 100n, count) : null,
    avgAgainst: count ? rounded(team.goalsAgainst * 100n, count) : null,
  };
}

function format(key, units, digits) {
  if (units === null) return { value: null, display: '—' };
  let text = String(units);
  if (digits) {
    const padded = text.padStart(digits + 1, '0');
    text = padded.slice(0, -digits) + '.' + padded.slice(-digits);
  }
  // 通常返回数值。仅当转换丢失显示精度时保留精确十进制文本。
  const number = Number(text);
  const value = number.toFixed(digits) === text ? number : text;
  if (key === 'winRate') text += '%';
  if (key === 'goalDifference' && units > 0) text = '+' + text;
  return { value, display: text };
}

// 起点和长度均为整条轨道的比例，净胜球使用中线作为零点。
function cell(key, units, digits, limit) {
  const signed = key === 'goalDifference';
  const ratio = limit && units !== null ? Math.abs(Number(units)) / limit : 0;
  const length = signed ? ratio / 2 : ratio;
  const start = signed ? 0.5 - (units < 0 ? length : 0) : 0;
  return { ...format(key, units, digits), start, length };
}

function metricRows(left, right) {
  const comparable = left.played && right.played && !left.excluded && !right.excluded;
  return metrics.map(([key, direction, digits = 0]) => {
    const a = left[key];
    const b = right[key];
    const limit = Math.max(Math.abs(Number(a)), Math.abs(Number(b)));
    let betterCode = null;
    if (comparable && direction && a !== b) {
      const leftBetter = direction > 0 ? a > b : a < b;
      betterCode = leftBetter ? left.code : right.code;
    }
    return { key, left: cell(key, a, digits, limit), right: cell(key, b, digits, limit), betterCode };
  });
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function knownTeam(teams, code) {
  return typeof code === 'string' && /^[A-Z]{3}$/.test(code)
    && Object.hasOwn(teams, code) && teams[code]?.code === code;
}

function validNumber(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function hasScore({ homeScore, awayScore, penaltyShootout }) {
  if (!validNumber(homeScore) || !validNumber(awayScore)) return false;
  if (penaltyShootout == null) return true;
  return homeScore === awayScore && isObject(penaltyShootout)
    && !Object.hasOwn(penaltyShootout, 'homeScore') && !Object.hasOwn(penaltyShootout, 'awayScore');
}

// 在整个快照内核对 ID 唯一性，避免先计分再撤销，也避免链接到同 ID 的其他比赛。
function candidates(matches, selected) {
  const seen = new Set();
  const duplicate = new Set();
  const related = [];
  for (const match of matches) {
    if (validNumber(match?.id)) {
      if (seen.has(match.id)) duplicate.add(match.id);
      seen.add(match.id);
    }
    if (match?.status !== 'finished') continue;
    const home = selected.get(match.home?.code);
    const away = selected.get(match.away?.code);
    if (home || away) related.push({ match, home, away });
  }
  return { related, duplicate };
}

function exclude(team, id, duplicates, excludedIds) {
  if (duplicates.has(id)) {
    const key = team.code + ':' + id;
    if (excludedIds.has(key)) return;
    excludedIds.add(key);
  }
  team.excluded++;
}

function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

function meeting(match, scoreAvailable) {
  const { id, date, stage, round, group, home, away, penaltyShootout: pens } = match;
  const decided = scoreAvailable && pens != null && validNumber(pens.home)
    && validNumber(pens.away) && pens.home !== pens.away;
  return {
    id, date: calendarDate(date), stage, round, group,
    home: { code: home.code }, away: { code: away.code },
    scoreAvailable,
    homeScore: scoreAvailable ? match.homeScore : null,
    awayScore: scoreAvailable ? match.awayScore : null,
    extraTime: match.extraTime === true,
    penaltyShootout: decided ? { home: pens.home, away: pens.away } : null,
    penaltyUnavailable: pens != null && !decided,
  };
}

/** 未就绪或球队组合无效时返回 null，空赛程仍返回完整比较。 */
export function compareTeams(snapshot, leftCode, rightCode) {
  if (snapshot?.status !== 'ready' || !Array.isArray(snapshot.matches) || !isObject(snapshot.teams)) return null;
  const { teams, matches } = snapshot;
  if (leftCode === rightCode || !knownTeam(teams, leftCode) || !knownTeam(teams, rightCode)) return null;

  const left = record(leftCode);
  const right = record(rightCode);
  const selected = new Map([[leftCode, left], [rightCode, right]]);
  const { related, duplicate } = candidates(matches, selected);
  const meetings = [];
  const excludedIds = new Set();
  for (const { match, home, away } of related) {
    const homeCode = match.home?.code;
    const awayCode = match.away?.code;
    const identified = validNumber(match.id) && !duplicate.has(match.id)
      && homeCode !== awayCode && knownTeam(teams, homeCode) && knownTeam(teams, awayCode);
    const scoreAvailable = identified && hasScore(match);
    if (identified && home && away) meetings.push(meeting(match, scoreAvailable));
    if (!scoreAvailable) {
      if (home) exclude(home, match.id, duplicate, excludedIds);
      if (away && away !== home) exclude(away, match.id, duplicate, excludedIds);
      continue;
    }
    if (home) addScore(home, match.homeScore, match.awayScore);
    if (away) addScore(away, match.awayScore, match.homeScore);
  }
  meetings.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const rows = metricRows(quantize(left), quantize(right));
  for (const row of rows) {
    left[row.key] = row.left.value;
    right[row.key] = row.right.value;
  }
  return { left, right, rows, meetings };
}
