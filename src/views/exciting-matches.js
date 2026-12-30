import { escapeDisplayText } from '../features/copy-match-info.js';
import { buildExcitingMatchRankings } from '../features/exciting-matches/ranking.js';
import { matchTeamName, renderFavoriteButton, renderFavoriteStatus } from '../features/match-favorites/button.js';
import { isValidISODate } from '../features/schedule-date-range/date-range.js';
import { t } from '../i18n.js';
import { subscribeRouteLifecycle } from '../router.js';
import { getRawTournamentSnapshot } from '../store.js';
import { flagSVG, formatDateFull, stageLabel } from '../utils.js';

const boards = [
  { key: 'matchesByGoals', label: 'matchGoals', unit: 'totalGoals', matches: true },
  { key: 'matchesByMargin', label: 'matchMargin', unit: 'winningMargin', matches: true },
  { key: 'teamsByGoals', label: 'teamGoals', unit: 'goalsScored' },
  { key: 'teamsByGoalsConceded', label: 'teamConceded', unit: 'goalsConceded' },
];
const medals = ['🥇', '🥈', '🥉'];
const defaultLimit = 10;
const expandedBoards = new Set();
let activeBoard = boards[0].key;
let pageListeners;
const label = (key, vars) => t('excitingMatches.' + key, vars);

function activateBoard(page, tab) {
  activeBoard = tab.dataset.excitingBoard;
  for (const button of page.querySelectorAll('[data-exciting-board]')) {
    const active = button === tab;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    page.querySelector('#' + button.getAttribute('aria-controls')).hidden = !active;
  }
}

function updateExpansion(button) {
  const panel = button.closest('[role="tabpanel"]');
  const rows = panel.querySelectorAll('li');
  const expanded = !expandedBoards.has(activeBoard);
  if (expanded) expandedBoards.add(activeBoard);
  else expandedBoards.delete(activeBoard);
  for (const row of panel.querySelectorAll('[data-exciting-extra]')) row.hidden = !expanded;
  button.setAttribute('aria-expanded', String(expanded));
  button.textContent = label(expanded ? 'collapse' : 'expandAll');
  panel.querySelector('[data-exciting-count]').textContent = label('shownCount', {
    shown: expanded ? rows.length : defaultLimit, total: rows.length,
  });
}

function handleClick(event) {
  const tab = event.target.closest('[data-exciting-board]');
  if (tab) activateBoard(event.currentTarget, tab);
  else {
    const toggle = event.target.closest('[data-exciting-toggle]');
    if (toggle) updateExpansion(toggle);
  }
}

function handleTabKeys(event) {
  const tab = event.target.closest('[data-exciting-board]');
  if (!tab) return;
  const page = event.currentTarget;
  const tabs = [...page.querySelectorAll('[data-exciting-board]')];
  const current = tabs.indexOf(tab);
  let next;
  switch (event.key) {
    case 'ArrowLeft': next = (current + tabs.length - 1) % tabs.length; break;
    case 'ArrowRight': next = (current + 1) % tabs.length; break;
    case 'Home': next = 0; break;
    case 'End': next = tabs.length - 1; break;
    default: return;
  }
  event.preventDefault();
  activateBoard(page, tabs[next]);
  tabs[next].focus();
}

subscribeRouteLifecycle(event => {
  if (event.type === 'navigation' && !/^\/exciting-matches\/?$/.test(event.to)) {
    activeBoard = boards[0].key;
    expandedBoards.clear();
    pageListeners?.abort();
  }
  if (event.type !== 'rendered') return;
  const page = document.querySelector('.exciting-matches-page');
  if (!page) return;
  pageListeners?.abort();
  pageListeners = new AbortController();
  const options = { signal: pageListeners.signal };
  page.addEventListener('click', handleClick, options);
  page.addEventListener('keydown', handleTabKeys, options);
});

function renderTeamLink(code, teams, side = { code }) {
  const name = matchTeamName(side, teams);
  const content = `<div aria-hidden="true">${flagSVG(code, 'sm')}</div><span>${name}</span>`;
  return `<a class="team-badge" href="#/team/${code}">${content}</a>`;
}

function renderRank(rank) {
  const medal = medals[rank - 1];
  return `<span data-rank>${label('rank', { rank })}</span>${medal ? ` <span data-medal aria-hidden="true">${medal}</span>` : ''}`;
}

function renderEntry(entry, board, snapshot, attributes) {
  const rank = renderRank(entry.rank);
  const stat = label(board.unit, { value: entry.value });
  if (!board.matches) {
    return `<li class="match-card"${attributes}>
      <div class="exciting-entry-links"><span>${rank}</span>${renderTeamLink(entry.code, snapshot.teams)}</div>
      <p class="exciting-entry-meta">${stat} · ${label('completedMatches', { count: entry.played })}</p>
    </li>`;
  }
  const date = isValidISODate(entry.date) ? formatDateFull(entry.date) : '';
  const match = snapshot.matches[entry.sourceIndex];
  const stage = escapeDisplayText(stageLabel(match));
  return `<li class="match-card"${attributes}>
    <div class="match-card-header" style="flex-wrap:wrap;gap:var(--space-xs)">${rank} ${renderFavoriteButton(match, snapshot.teams, 'input')}</div>
    <div class="exciting-entry-links">${renderTeamLink(entry.homeCode, snapshot.teams, match.home)} <strong>${entry.homeScore}–${entry.awayScore}</strong>
      ${renderTeamLink(entry.awayCode, snapshot.teams, match.away)} <a href="#/match/${entry.id}">${label('matchDetails')}</a></div>
    <p class="match-card-footer exciting-entry-meta">${[date, stage, stat].filter(Boolean).join(' · ')}</p>
  </li>`;
}

function renderRows(rows, board, snapshot) {
  const expanded = expandedBoards.has(board.key);
  const listId = 'exciting-rows-' + board.key;
  const items = rows.map((entry, index) => renderEntry(entry, board, snapshot,
    index < defaultLimit ? '' : expanded ? ' data-exciting-extra' : ' data-exciting-extra hidden'));
  const toggle = rows.length > defaultLimit
    ? `<button type="button" class="filter-btn" data-exciting-toggle aria-controls="${listId}"
        aria-expanded="${expanded}">${label(expanded ? 'collapse' : 'expandAll')}</button>`
    : '';
  const shown = expanded ? rows.length : Math.min(rows.length, defaultLimit);
  return `<div class="exciting-list-controls">
      <span data-exciting-count role="status">${label('shownCount', { shown, total: rows.length })}</span>
      ${toggle}
    </div>
    <ul id="${listId}" class="match-grid" role="list">${items.join('')}</ul>`;
}

export default async function excitingMatchesView() {
  const snapshot = await getRawTournamentSnapshot();
  const ready = snapshot.status === 'ready';
  const rankings = ready ? buildExcitingMatchRankings(snapshot.matches, snapshot.teams) : null;
  const tabs = boards.map(({ key, label: name }) => {
    const active = key === activeBoard;
    return `<button type="button" class="filter-btn" id="exciting-tab-${key}" role="tab"
      data-exciting-board="${key}" aria-selected="${active}" tabindex="${active ? 0 : -1}"
      aria-controls="exciting-panel-${key}">${label(name)}</button>`;
  }).join('');
  const panels = boards.map(board => {
    const { key } = board;
    const rows = rankings?.[key];
    let content = '';
    if (rows) {
      content = rows.length
        ? renderRows(rows, board, snapshot)
        : `<p class="loading">${label('empty')}</p>`;
    }
    return `<section role="tabpanel" id="exciting-panel-${key}" aria-labelledby="exciting-tab-${key}"${key === activeBoard ? '' : ' hidden'}>${content}</section>`;
  }).join('');
  const feedback = ready
    ? (rankings.excludedMatchCount ? `<p role="status">${label('incomplete')}</p>` : '')
    : `<p role="alert" class="loading">${label('loadError')}</p>`;
  return `<section class="exciting-matches-page">
    <h1 class="section-title">${label('title')}</h1>
    <p class="exciting-snapshot">${label('snapshot')}</p>
    ${renderFavoriteStatus()}
    <div role="tablist" class="filter-tabs" aria-label="${label('tabs')}">${tabs}</div>
    ${feedback}
    ${panels}
  </section>`;
}
