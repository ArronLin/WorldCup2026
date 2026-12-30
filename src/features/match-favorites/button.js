import { t } from '../../i18n.js';
import { subscribeRouteLifecycle } from '../../router.js';
import { getMatches } from '../../store.js';
import { L } from '../../utils.js';
import { escapeDisplayText } from '../copy-match-info.js';
import { favoritesController as favorites } from './controller.js';

const reasons = { denied: 'permissionDenied', quota: 'storageFull', corrupt: 'invalidData', unknown: 'unknownReason' };
const messages = { added: 'added', removed: 'removed', restored: 'restored', expired: 'undoExpired', conflict: 'conflict' };
const label = key => t('favorites.' + key);

export function matchTeamName(side, teams) {
  const team = Object.hasOwn(teams, side.code) ? teams[side.code] : null;
  const names = [L(team?.name), L({ zh: side.nameZh, en: side.name }), side.code];
  const name = names.find(value => typeof value === 'string' && value.trim());
  return escapeDisplayText(name ?? '');
}

export function renderFavoriteButton(match, teams, element = 'button') {
  if (!Number.isSafeInteger(match.id) || match.id < 0) return '';
  const target = `${matchTeamName(match.home, teams)} vs ${matchTeamName(match.away, teams)} · #${match.id}`;
  const attributes = `type="button" class="filter-btn" data-favorite-match="${match.id}"
    data-favorite-name="${target.replaceAll('"', '&quot;')}" disabled`;
  // 榜单面板的 button 专用于展开和收起，行内用同样支持键盘激活的原生输入按钮。
  if (element === 'input') return `<input ${attributes} style="font-family:inherit;cursor:pointer" value="${label('loading')}">`;
  return `<button ${attributes}>${label('loading')}</button>`;
}

export function renderFavoriteStatus() {
  return `<div data-favorite-notice>
    <span role="status" data-favorite-status></span>
    <button type="button" class="filter-btn" data-favorite-retry hidden>${label('retry')}</button>
    <button type="button" class="filter-btn" data-favorite-undo hidden>${label('undo')}</button>
  </div>`;
}

function updateStar(button, known, pressed, paused) {
  button.disabled = paused;
  const name = button.dataset.favoriteName;
  const caption = button.tagName === 'INPUT' ? 'value' : 'textContent';
  if (!known) {
    button.removeAttribute('aria-pressed');
    button[caption] = label('unknown');
    button.setAttribute('aria-label', label('unknown') + ' · ' + name);
    return;
  }
  button.setAttribute('aria-pressed', String(pressed));
  button[caption] = pressed ? '★ ' + label('favorited') : '☆ ' + label('add');
  const action = label(pressed ? 'removeLabel' : 'addLabel');
  button.setAttribute('aria-label', action.replace('{match}', () => name));
}

function mount(page, matches) {
  const stars = page.querySelectorAll('[data-favorite-match]');
  const notice = page.querySelector('[data-favorite-notice]');
  const status = notice.querySelector('[data-favorite-status]');
  const retry = notice.querySelector('[data-favorite-retry]');
  const undo = notice.querySelector('[data-favorite-undo]');
  let selected, token;

  function update({ entries, status: state, reason, operation, feedback, undo: opportunity }) {
    const paused = state !== 'ready';
    selected = new Map();
    for (const entry of entries ?? []) {
      if (entry.valid) selected.set(entry.matchId, entry.key);
    }
    for (const star of stars) {
      updateStar(star, entries !== null, selected.has(star.dataset.favoriteMatch), paused);
    }
    token = opportunity?.token;
    undo.hidden = paused || !opportunity;
    retry.hidden = !paused;
    if (paused) {
      const failure = state === 'read-error' ? 'readFailed' : operation + 'Failed';
      status.textContent = [failure, reasons[reason], 'paused'].map(label).join(' ');
    } else {
      status.textContent = messages[feedback] ? label(messages[feedback]) : '';
    }
  }

  function activate(event) {
    const star = event.target.closest('[data-favorite-match]');
    if (star) {
      if (page.matches('.schedule-page')) star.after(notice);
      const id = star.dataset.favoriteMatch;
      if (selected.has(id)) favorites.remove(selected.get(id));
      else favorites.add(id);
    } else if (event.target === retry) favorites.retry();
    else if (event.target === undo) favorites.undo(token);
  }

  update(favorites.initialize(matches));
  const unsubscribe = favorites.subscribe(update);
  page.addEventListener('click', activate);
  return () => {
    unsubscribe();
    page.removeEventListener('click', activate);
  };
}

// 只绑定路由已提交的页面。复用赛事缓存，避免旧视图用过期快照初始化收藏。
let unmount;
subscribeRouteLifecycle(async event => {
  unmount?.();
  unmount = null;
  if (event.type !== 'rendered') return;
  const page = document.querySelector('#app > :is(.schedule-page, .exciting-matches-page, .match-detail-page)');
  if (!page?.querySelector('[data-favorite-match]')) return;
  const matches = await getMatches();
  if (page.isConnected) unmount = mount(page, matches);
});
