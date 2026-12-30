import { favoritesController as controller } from '../features/match-favorites/controller.js';
import { accessibleMatches, projectFavorites, teamName } from '../features/match-favorites/list.js';
import { escapeDisplayText as escape } from '../features/copy-match-info.js';
import { t } from '../i18n.js';
import { subscribeRouteLifecycle } from '../router.js';
import { getRawTournamentSnapshot } from '../store.js';
import { flagSVG, stageLabel } from '../utils.js';

const label = (key, vars) => t('favorites.' + key, vars);
const schedule = () => `<a class="back-link" href="#/schedule">${label('schedule')}</a>`;
const retryButton = () => `<button type="button" class="filter-btn" data-favorite-retry>${label('retry')}</button>`;
const reasons = { denied: 'permissionDenied', quota: 'storageFull', corrupt: 'invalidData' };
const messages = { added: 'added', removed: 'removed', restored: 'restored', expired: 'undoExpired',
  conflict: 'conflict', invalid: 'conflict' };

function feedback({ status, reason, operation, feedback, undo }) {
  const paused = status !== 'ready';
  const error = status === 'read-error' ? 'readFailed' : operation + 'Failed';
  const message = messages[feedback];
  return `${paused ? `<div role="alert">
      <strong>${label(error)}</strong> ${label(reasons[reason] ?? 'unknownReason')}
      <p>${label('paused')}</p>
      <div class="follow-controls">${retryButton()} ${schedule()}</div>
    </div>` : ''}
    <div role="status">${message ? label(message) : ''}</div>
    ${undo ? `<div class="follow-controls">${label('undoHint')}
      <button type="button" class="filter-btn" data-favorite-undo="${undo.token}" ${paused ? 'disabled' : ''}>${label('undo')}</button>
    </div>` : ''}`;
}

function sortButton(value, key, sort) {
  return `<button type="button" class="filter-btn" data-favorite-sort="${value}" aria-pressed="${sort === value}">
    ${label(key)} <span aria-hidden="true">↓</span></button>`;
}

function historyText({ raw, matchId, savedAt }) {
  const parts = [];
  if (matchId) parts.push('#' + matchId);
  const stamp = savedAt !== null && new Date(savedAt).toJSON();
  if (stamp) {
    parts.push(label('sortByTime') + ' ' + stamp.split('.')[0].replace('T', ' ') + ' UTC');
  }
  if (parts.length) return parts.join(' · ');
  if (typeof raw === 'string') return raw;
  if (!raw || typeof raw !== 'object') return JSON.stringify(raw);
  return Object.values(raw).map(value => typeof value === 'string' ? value : JSON.stringify(value)).join(' · ');
}

function renderRow(entry, teams, disabled) {
  const { match, matchId, index } = entry;
  const remove = `type="button" class="filter-btn" data-favorite-remove="${index}" ${disabled ? 'disabled' : ''}`;
  if (!match) {
    return `<article class="match-card" style="cursor:default" data-favorite-unavailable>
      <h2>${label('unavailable')} <small class="follow-demo">#${index + 1}</small></h2>
      <p class="follow-demo" dir="auto" style="overflow-wrap:anywhere;margin:var(--space-md) 0">${escape(historyText(entry))}</p>
      <button ${remove} aria-label="${label('removeUnavailable')} #${index + 1}">${label('removeUnavailable')}</button>
    </article>`;
  }
  const side = team => `<span class="team-badge">${flagSVG(team.code, 'sm')}
    <span data-favorite-team>${escape(teamName(team, teams))}</span></span>`;
  const name = `${teamName(match.home, teams)} vs ${teamName(match.away, teams)} · #${matchId}`;
  const accessible = escape(label('removeLabel', { match: () => name })).replaceAll('"', '&quot;');
  return `<article class="match-card" style="cursor:default" data-favorite-id="${matchId}">
    <div class="match-card-header">
      ${match.date ? `<time datetime="${match.date}">${match.date}</time>` : label('datePending')}
      <span class="badge badge-stage">${escape(stageLabel(match))}</span>
    </div>
    <h2 class="follow-controls" style="overflow-wrap:anywhere">${side(match.home)} <span>vs</span> ${side(match.away)}</h2>
    <div class="follow-controls">
      <button ${remove} aria-pressed="true" aria-label="${accessible}"><span aria-hidden="true">★</span> ${label('favorited')}</button>
      <a class="back-link" href="#/match/${matchId}">${label('viewMatch')}</a>
    </div>
  </article>`;
}

function renderList(list, teams, sort, disabled) {
  if (!list) return '';
  if (!list.rows.length) return `<div class="follow-empty">
    <h2>${label('empty')}</h2><p>${label('emptyHint')}</p>
    <div class="follow-controls">${schedule()} <a class="back-link" href="#/exciting-matches">${label('excitingMatches')}</a></div>
  </div>`;
  return `<p style="margin-top:var(--space-lg)"><strong>${label('validCount', { count: list.validCount })}</strong> ·
      ${label('unavailableCount', { count: list.unavailableCount })}</p>
    <div class="follow-controls" role="group" aria-label="${label('sort')}">
      ${label('sort')} ${sortButton('time', 'sortByTime', sort)} ${sortButton('date', 'sortByDate', sort)}
      <span>${label('newestFirst')}</span>
    </div>
    <div class="match-grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))">
      ${list.rows.map(row => renderRow(row, teams, disabled)).join('')}
    </div>`;
}

let sort = 'time';
let unmount;

function mount(page) {
  let active = true;
  let matches, teams;
  const body = page.querySelector('[data-favorites-body]');

  function update(state) {
    const focused = document.activeElement;
    const position = [...body.querySelectorAll('[data-favorite-remove]')].indexOf(focused);
    const sortKey = body.contains(focused) && focused.dataset.favoriteSort;
    const list = projectFavorites(state.entries, matches, sort);
    body.innerHTML = feedback(state) + renderList(list, teams, sort, state.status !== 'ready');
    if (sortKey) body.querySelector(`[data-favorite-sort="${sortKey}"]`)?.focus();
    else if (position >= 0 || focused?.matches('[data-favorite-retry], [data-favorite-undo]')) {
      const buttons = body.querySelectorAll('[data-favorite-remove]:enabled');
      const target = body.querySelector('[data-favorite-retry]') || buttons[position] || buttons[position - 1]
        || body.querySelector('[data-favorite-undo], [data-favorite-remove], a');
      target?.focus({ preventScroll: true });
    }
    body.onclick = event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const { favoriteSort, favoriteRemove, favoriteUndo } = button.dataset;
      if (favoriteSort) {
        sort = favoriteSort;
        update(controller.getSnapshot());
      } else if (favoriteRemove !== undefined) {
        controller.remove(state.entries[Number(favoriteRemove)].key);
      } else if (favoriteUndo) controller.undo(Number(favoriteUndo));
      else controller.retry();
    };
  }

  let unsubscribe;
  async function load(retrying) {
    body.setAttribute('aria-busy', 'true');
    body.innerHTML = label('loading');
    const snapshot = await getRawTournamentSnapshot({ retry: retrying });
    if (!active || !page.isConnected) return;
    body.removeAttribute('aria-busy');
    if (snapshot.status !== 'ready') {
      body.innerHTML = `<div role="alert">${t('follow.loadError')} ${retryButton()} ${schedule()}</div>`;
      body.querySelector('button').onclick = () => load(true);
      return;
    }
    teams = snapshot.teams;
    matches = accessibleMatches(snapshot);
    update(controller.initialize(matches));
    unsubscribe = controller.subscribe(update);
  }
  load(false);
  return () => {
    active = false;
    unsubscribe?.();
    body.onclick = null;
  };
}

subscribeRouteLifecycle(event => {
  unmount?.();
  unmount = null;
  if (event.type === 'navigation') {
    sort = 'time';
    return;
  }
  const page = document.querySelector('#app .match-favorites-page');
  if (page) unmount = mount(page);
});

export default function matchFavoritesView() {
  return `<section class="match-favorites-page">
    <h1 class="page-title">${label('title')}</h1>
    <p class="follow-demo">${label('localOnly')}</p>
    <p class="follow-demo">${label('snapshot')}</p>
    <div data-favorites-body style="margin-top:var(--space-md)" aria-busy="true">${label('loading')}</div>
  </section>`;
}
