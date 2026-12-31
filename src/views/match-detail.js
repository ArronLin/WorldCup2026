// ===== Match Detail View =====
import { t } from '../i18n.js';
import { getMatch, getMatches, getTeams } from '../store.js';
import { L, formatDateFull, flagSVG, stageLabel, sortEvents, icon, translatePlayer, translateStadium } from '../utils.js';
import { escapeDisplayText, initCopyMatchInfo } from '../features/copy-match-info.js';
import { matchTeamName, renderFavoriteButton, renderFavoriteStatus } from '../features/match-favorites/button.js';
import { isValidISODate } from '../features/schedule-date-range/date-range.js';

function adjacentMatches(matches, id) {
  let previous, next;
  for (const candidate of matches) {
    if (!candidate?.home || !candidate.away || !Number.isSafeInteger(candidate.id) || candidate.id < 0) continue;
    if (candidate.id < id && (!previous || candidate.id > previous.id)) previous = candidate;
    if (candidate.id > id && (!next || candidate.id < next.id)) next = candidate;
  }
  return { previous, next };
}

function navigationLink(match, label, teams) {
  const name = side => matchTeamName(side, teams);
  return `<a class="adjacent-match-link" href="#/match/${match.id}">${label} · ${name(match.home)} vs ${name(match.away)}</a>`;
}

export default async function matchDetailView(matchId) {
  const match = await getMatch(matchId);
  if (!match?.home || !match.away) {
    const lang = window.__lang || 'zh';
    return `<div class="loading"><p>${lang === 'zh' ? '比赛未找到' : 'Match not found'}</p><a href="#/schedule" class="back-link">${t('common.back')}</a></div>`;
  }

  const teams = await getTeams();
  const homeCode = match.home.code;
  const awayCode = match.away.code;
  const lang = window.__lang || 'zh';

  initCopyMatchInfo();
  let html = `<div class="match-detail-page" data-copy-match-route="#/match/${match.id}" data-copy-match-lang="${lang}">`;

  // Back link
  html += `<a href="#/schedule" class="back-link">${icon('back')} ${t('common.back')}</a>`;

  // Hero section
  const badges = [];
  if (match.extraTime === true) badges.push(`<span class="badge badge-aet">${t('match.extraTime')}</span>`);
  let penScore = '';
  if (match.penaltyShootout != null) {
    const { home, away } = match.penaltyShootout;
    const decided = Number.isSafeInteger(home) && home >= 0
      && Number.isSafeInteger(away) && away >= 0 && home !== away;
    const label = decided ? t('match.penalties') : t('teamComparison.unavailablePens');
    badges.push(`<span class="badge badge-pen">${label}</span>`);
    if (decided) penScore = `<span style="font-size:1.2rem;color:var(--text-muted)">(${home}-${away})</span>`;
  }

  html += `
    <div class="match-detail-hero">
      <div class="match-detail-stage">
        <span class="badge badge-stage">${escapeDisplayText(stageLabel(match))}</span>
        ${badges.join('')}
      </div>
      <div class="match-detail-teams">
        <div class="match-detail-team">
          ${flagSVG(homeCode, 'lg')}
          <span class="team-code">${homeCode}</span>
          <span class="team-full" data-copy-match-field="home">${matchTeamName(match.home, teams)}</span>
        </div>
        <div class="match-detail-score">
          <span class="score-num">${match.homeScore ?? '-'}</span>
          <span class="sep">-</span>
          <span class="score-num">${match.awayScore ?? '-'}</span>
          ${penScore}
        </div>
        <div class="match-detail-team">
          ${flagSVG(awayCode, 'lg')}
          <span class="team-code">${awayCode}</span>
          <span class="team-full" data-copy-match-field="away">${matchTeamName(match.away, teams)}</span>
        </div>
      </div>
      <div class="match-detail-meta">
        ${isValidISODate(match.date) ? `<span>${icon('calendar')} <span data-copy-match-field="date">${formatDateFull(match.date)}</span></span>` : ''}
        ${match.time ? `<span>${icon('clock')} <span data-copy-match-field="time">${escapeDisplayText(match.time)}</span></span>` : ''}
        ${match.stadium ? `<span>${icon('location')} <span data-copy-match-field="stadium">${escapeDisplayText(translateStadium(match.stadium))}</span></span>` : ''}
        ${match.attendance ? `<span>${t('match.attendance')}: ${match.attendance}</span>` : ''}
        ${match.referee ? `<span>${icon('whistle')} ${match.referee}</span>` : ''}
      </div>
      <div>
        ${renderFavoriteButton(match, teams)}
        <button class="filter-btn" type="button" data-copy-match>${t('match.copyInfo.button')}</button>
        <span role="status" data-copy-match-status></span>
        <input type="text" data-copy-match-fallback readonly hidden aria-label="${t('match.copyInfo.button')}" />
        <button class="filter-btn" type="button" data-copy-match-link>${t('match.copyLink.button')}</button>
        <span role="status" data-copy-match-link-status></span>
        <input type="text" data-copy-match-link-fallback readonly hidden aria-label="${t('match.copyLink.button')}" />
      </div>
      ${renderFavoriteStatus()}
      <p data-match-snapshot>${t('match.calendar.snapshot')}</p>
    </div>`;

  const { previous, next } = adjacentMatches(await getMatches(), match.id);
  if (previous || next) {
    html += `<nav class="match-detail-navigation">`;
    if (previous) html += navigationLink(previous, t('match.previousMatch'), teams);
    if (next) html += navigationLink(next, t('match.nextMatch'), teams);
    html += '</nav>';
  }

  // Timeline
  const events = [];
  if (Array.isArray(match.goals)) {
    match.goals.forEach(g => {
      if (typeof g?.player !== 'string' || !g.player.trim() || Object.hasOwn(Object.prototype, g.player)) return;
      events.push({
        minute: g.minute,
        type: 'goal',
        team: g.team,
        player: g.player,
        isPenalty: g.isPenalty,
        isOwnGoal: g.isOwnGoal,
      });
    });
  }
  if (Array.isArray(match.cards)) {
    match.cards.forEach(c => {
      if (!['yellow', 'second_yellow', 'red'].includes(c?.type)) return;
      events.push({
        minute: c.minute,
        type: c.type,
        player: c.player,
        team: c.team,
      });
    });
  }

  if (events.length) {
    const sorted = sortEvents(events);
    html += `<h2 class="section-title">${t('match.timeline')}</h2>`;
    html += `<div class="timeline">`;

    for (const ev of sorted) {
      let iconHtml = '';
      let iconClass = '';
      let desc = '';
      let sideHtml = '';

      if (ev.type === 'goal') {
        iconHtml = icon('goal');
        iconClass = 'goal';
        let goalType = '';
        if (ev.isPenalty) goalType = ` (${t('goal.penalty')})`;
        if (ev.isOwnGoal) goalType = ` (${t('goal.ownGoal')})`;
        const team = teams[ev.team];
        const teamName = team ? L(team.name) : ev.team;
        const isHome = ev.team === homeCode;
        desc = `<span class="player">${escapeDisplayText(translatePlayer(ev.player))}</span>${goalType} <span class="team-tag">${escapeDisplayText(teamName)}</span>`;
        sideHtml = `<span class="timeline-side">${isHome ? (lang === 'zh' ? '主' : 'HOME') : (lang === 'zh' ? '客' : 'AWAY')}</span>`;
      } else if (ev.type === 'yellow') {
        iconHtml = icon('yellowCard');
        iconClass = 'yellow-card';
        const playerName = ev.player ? translatePlayer(ev.player) : (lang === 'zh' ? '未知球员' : 'Unknown Player');
        const team = ev.team ? (teams[ev.team] || { name: { en: ev.team, zh: ev.team } }) : null;
        const teamName = team ? L(team.name) : '';
        const isHome = ev.team === homeCode;
        desc = `<span class="player">${escapeDisplayText(playerName)}</span> <span class="team-tag">${t('card.yellow')}${teamName ? ' · ' + escapeDisplayText(teamName) : ''}</span>`;
        if (ev.team) sideHtml = `<span class="timeline-side">${isHome ? (lang === 'zh' ? '主' : 'HOME') : (lang === 'zh' ? '客' : 'AWAY')}</span>`;
      } else if (ev.type === 'second_yellow') {
        iconHtml = icon('yellowCard') + icon('redCard');
        iconClass = 'yellow-card';
        const playerName = ev.player ? translatePlayer(ev.player) : (lang === 'zh' ? '未知球员' : 'Unknown Player');
        const team = ev.team ? (teams[ev.team] || { name: { en: ev.team, zh: ev.team } }) : null;
        const teamName = team ? L(team.name) : '';
        const isHome = ev.team === homeCode;
        desc = `<span class="player">${escapeDisplayText(playerName)}</span> <span class="team-tag">${t('card.secondYellow')}${teamName ? ' · ' + escapeDisplayText(teamName) : ''}</span>`;
        if (ev.team) sideHtml = `<span class="timeline-side">${isHome ? (lang === 'zh' ? '主' : 'HOME') : (lang === 'zh' ? '客' : 'AWAY')}</span>`;
      } else if (ev.type === 'red') {
        iconHtml = icon('redCard');
        iconClass = 'red-card';
        const playerName = ev.player ? translatePlayer(ev.player) : (lang === 'zh' ? '未知球员' : 'Unknown Player');
        const team = ev.team ? (teams[ev.team] || { name: { en: ev.team, zh: ev.team } }) : null;
        const teamName = team ? L(team.name) : '';
        const isHome = ev.team === homeCode;
        desc = `<span class="player">${escapeDisplayText(playerName)}</span> <span class="team-tag">${t('card.red')}${teamName ? ' · ' + escapeDisplayText(teamName) : ''}</span>`;
        if (ev.team) sideHtml = `<span class="timeline-side">${isHome ? (lang === 'zh' ? '主' : 'HOME') : (lang === 'zh' ? '客' : 'AWAY')}</span>`;
      }

      html += `
        <div class="timeline-event">
          <span class="timeline-minute">${escapeDisplayText(ev.minute ?? '')}'</span>
          <span class="timeline-icon ${iconClass}">${iconHtml}</span>
          <span class="timeline-desc">${desc}</span>
          ${sideHtml}
        </div>`;
    }

    html += `</div>`;
  } else {
    html += `<div class="timeline" style="text-align:center;padding:2rem;color:var(--text-muted)">${t('match.noData')}</div>`;
  }

  html += `</div>`;
  return html;
}
