// ===== Team Detail View =====
import { t } from '../i18n.js';
import { getTournamentSnapshot, getTeamTopScorers } from '../store.js';
import { followState } from '../features/follow-teams/state.js';
import { matchCategory } from '../features/follow-teams/matches.js';
import { isValidISODate } from '../features/schedule-date-range/date-range.js';
import { consumeRetry } from '../features/follow-teams/controller.js';
import { renderFollowNotice, renderDataError } from '../features/follow-teams/view.js';
import { formatDate, flagSVG, stageLabel, icon, translatePlayer, translateStadium } from '../utils.js';
import { escapeDisplayText as escape } from '../features/copy-match-info.js';
import { comparisonEntry, hasTeam, teamName, teamPage } from '../features/team-comparison/view.js';
import { compareTeams } from '../features/team-comparison/model.js';

export default async function teamDetailView(teamCode) {
  const page = teamPage(teamCode, renderDetail, retry => getTournamentSnapshot({ retry, allowIncompleteMatches: true }));
  return page.load(!page.active && consumeRetry(), result => {
    if (result.status !== 'ready') return renderDataError(followState.getSnapshot());
    return `<div class="loading"><p>${t('follow.teamNotFound')}</p><a href="#/teams" class="back-link">${t('common.back')}</a></div>`;
  });
}

// 原卡片需要可排序日期和有效双方。完赛沿用比较模型的比分与唯一 ID 判断。
function detailMatches(result, code) {
  const opponents = new Map();
  return result.matches.filter(m => {
    const home = m?.home?.code, away = m?.away?.code;
    if (home !== code && away !== code) return false;
    const other = home === code ? away : home;
    if (other === code || !hasTeam(result.teams, other) || !Number.isSafeInteger(m.id) || m.id < 0) return false;
    if (!matchCategory(m) || !isValidISODate(m.date)) return false;
    if (m.status !== 'finished') return [m.homeScore, m.awayScore].every(n => n == null || (Number.isSafeInteger(n) && n >= 0));
    if (!opponents.has(other)) {
      const { meetings } = compareTeams(result, code, other);
      opponents.set(other, new Set(meetings.filter(row => row.scoreAvailable).map(row => row.id)));
    }
    return opponents.get(other).has(m.id);
  });
}

async function renderDetail(result, teamCode) {
  followState.initialize(result.teams);
  const team = result.teams[teamCode];
  const matches = detailMatches(result, teamCode);
  const scorerMatches = matches.map(m => ({
    goals: Array.isArray(m.goals) ? m.goals.filter(g => g?.team === teamCode
      && typeof g.player === 'string' && g.player.trim() && !Object.hasOwn(Object.prototype, g.player)) : [],
  }));
  const topScorers = await getTeamTopScorers(team.code, scorerMatches);
  const snapshot = followState.getSnapshot();
  const followed = snapshot.teamCodes.includes(team.code);
  const lang = window.__lang || 'zh';

  // Sort matches by date
  matches.sort((a, b) => a.date.localeCompare(b.date));

  const stats = team.stats || {};

  let html = `<div class="team-detail-page">`;
  html += `<a href="#/teams" class="back-link">${icon('back')} ${t('common.back')}</a>`;

  // Header
  html += `<div class="team-header">
    ${flagSVG(team.code, 'lg')}
    <div class="team-header-info">
      <h2>${teamName(result, teamCode)}</h2>
      <p>${escape(team.confederation || '')} · ${t('common.group')} ${escape(team.group || '')}${team.ranking != null ? ' · ' + (lang === 'zh' ? '排名' : 'Ranking') + ' #' + escape(team.ranking) : ''}</p>
    </div>
    ${comparisonEntry()}
  </div>`;

  html += '<div class="follow-controls"><button type="button" class="filter-btn" data-follow-action="toggle" data-team="' + team.code + '" data-follow-focus="follow-team" aria-pressed="' + followed + '">' + t(followed ? 'follow.unfollow' : 'follow.follow') + '</button></div>';
  html += renderFollowNotice(snapshot);
  html += '<p class="follow-demo">' + t('follow.demo') + '</p>';

  // Stats table
  html += `<h2 class="section-title">${t('team.stats')}</h2>`;
  const gdVal = stats.goalDifference ?? 0;
  html += `<div class="table-wrap"><table class="standings-table"><thead><tr>
    <th>${t('standings.played')}</th>
    <th>${t('standings.win')}</th>
    <th>${t('standings.draw')}</th>
    <th>${t('standings.loss')}</th>
    <th>${t('standings.gf')}</th>
    <th>${t('standings.ga')}</th>
    <th>${t('standings.gd')}</th>
    <th>${t('standings.pts')}</th>
  </tr></thead><tbody><tr>
    <td>${stats.played ?? 0}</td>
    <td style="color:var(--win)">${stats.won ?? 0}</td>
    <td style="color:var(--draw)">${stats.drawn ?? 0}</td>
    <td style="color:var(--loss)">${stats.lost ?? 0}</td>
    <td>${stats.goalsFor ?? 0}</td>
    <td>${stats.goalsAgainst ?? 0}</td>
    <td>${gdVal > 0 ? '+' : ''}${gdVal}</td>
    <td class="pts">${stats.points ?? 0}</td>
  </tr></tbody></table></div>`;

  // Top scorers
  if (topScorers.length) {
    html += `<h2 class="section-title">${t('team.topScorers')}</h2>`;
    html += `<div class="top-scorers">`;
    topScorers.forEach((s, i) => {
      html += `<div class="scorer-row">
        <span><strong>${i + 1}.</strong> ${escape(translatePlayer(s.player))} ${s.penalties > 0 ? `<span style="color:var(--text-muted);font-size:0.78rem">(${s.penalties} ${t('team.pen')})</span>` : ''}</span>
        <span class="pts" style="color:var(--accent);font-weight:800">${s.goals}</span>
      </div>`;
    });
    html += `</div>`;
  }

  // Matches
  html += `<h2 class="section-title">${t('team.matches')}</h2>`;
  html += `<div class="match-grid">`;
  for (const m of matches) {
    const isHome = m.home.code === team.code;
    const oppCode = isHome ? m.away.code : m.home.code;
    const myScore = isHome ? m.homeScore : m.awayScore;
    const oppScore = isHome ? m.awayScore : m.homeScore;
    // Score display: left score = left team, right score = right team
    const leftScore = isHome ? myScore : oppScore;
    const rightScore = isHome ? oppScore : myScore;
    const score = leftScore != null && rightScore != null
      ? `<span class="score-num">${leftScore}</span><span class="sep">-</span><span class="score-num">${rightScore}</span>`
      : `<span class="vs">${t('common.vs')}</span>`;
    const resultColor = (myScore != null && oppScore != null)
      ? (myScore > oppScore ? 'var(--win)' : myScore < oppScore ? 'var(--loss)' : 'var(--draw)')
      : '';

    html += `<div class="match-card" data-route="/match/${m.id}" role="link" tabindex="0">
      <div class="match-card-header">
        <span class="match-card-date">${formatDate(m.date)}</span>
        <span class="match-card-stage">${escape(stageLabel(m))}</span>
      </div>
      <div class="match-card-body">
        <div class="match-team home">
          <span class="match-team-name">${teamName(result, m.home.code, m.home)}</span>
          ${flagSVG(isHome ? team.code : oppCode)}
        </div>
        <div class="match-score" style="${resultColor ? `color:${resultColor}` : ''}">${score}</div>
        <div class="match-team away">
          ${flagSVG(isHome ? oppCode : team.code)}
          <span class="match-team-name">${teamName(result, m.away.code, m.away)}</span>
        </div>
      </div>
      <div class="match-card-footer">
        <span class="venue">${escape(translateStadium(m.stadium) || '')}</span>
        <span>${isHome ? t('team.home') : t('team.away')}</span>
      </div>
    </div>`;
  }
  html += `</div>`;

  html += `</div>`;
  return html;
}
