// ===== App Entry Point =====
import { initI18n, toggleLang, t } from './i18n.js';
import { initRouter, addRoute, navigate, handleRoute, subscribeRouteLifecycle } from './router.js';
import { getPlayerNames } from './store.js';
import { initSearch, refreshSearch } from './features/search/index.js';

import { browserStorage } from './browser-storage.js';
import { initFollowTeams } from './features/follow-teams/controller.js';
import { favoritesController as favorites } from './features/match-favorites/controller.js';
import { initTeamsFilter } from './teams-filter.js';
import { initScheduleDateRange, withScheduleDateFocus } from './features/schedule-date-range/controller.js';
import { logCollector } from './features/export-logs/collector.js';

// Theme management
function detectTheme() {
  const saved = browserStorage.read('wc2026-theme').value;
  if (saved) return saved;
  return 'dark';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  browserStorage.write('wc2026-theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

// Register routes
addRoute(/^\/?$/, async () => {
  const { default: view } = await import('./views/home.js');
  return view();
});
addRoute(/^\/schedule\/?$/, async () => {
  const { default: view } = await import('./views/schedule.js');
  return view();
});
addRoute(/^\/favorites\/?$/, async () => {
  const { default: view } = await import('./views/match-favorites.js');
  return view();
});
addRoute(/^\/groups\/?$/, async () => {
  const { default: view } = await import('./views/group-standings.js');
  return view();
});
addRoute(/^\/bracket\/?$/, async () => {
  const { default: view } = await import('./views/bracket.js');
  return view();
});
addRoute(/^\/teams\/?$/, async () => {
  const { default: view } = await import('./views/teams.js');
  return view();
});
addRoute(/^\/awards\/?$/, async () => {
  const { default: view } = await import('./views/awards.js');
  return view();
});
addRoute(/^\/exciting-matches\/?$/, async () => {
  const { default: view } = await import('./views/exciting-matches.js');
  return view();
});
addRoute(/^\/match\/(\d+)\/?$/, async (id) => {
  const { default: view } = await import('./views/match-detail.js');
  return view(id);
});
addRoute(/^\/team(?:\/(.*?))?\/?$/, async (code) => {
  const { default: view } = await import('./views/team-detail.js');
  return view(code);
});
// 模式必须自行捕获查询串：getHash() 返回 location.hash.slice(1)，
// 所以 #/history?team=ESP 的 path 是 '/history?team=ESP'，沿用 /^\/history\/?$/ 会掉进 404。
addRoute(/^\/history(?:\?(.*))?$/, async (query) => {
  const { default: view } = await import('./views/history.js');
  return view(query);
});

// Build navigation
function buildNav() {
  const items = [
    { href: '#/', label: t('nav.home') },
    { href: '#/schedule', label: t('nav.schedule') },
    { href: '#/favorites', label: t('nav.favorites') },
    { href: '#/groups', label: t('nav.groups') },
    { href: '#/bracket', label: t('nav.bracket') },
    { href: '#/teams', label: t('nav.teams') },
    { href: '#/history', label: t('nav.history') },
    { href: '#/exciting-matches', label: t('nav.excitingMatches') },
    { href: '#/awards', label: t('nav.awards') },
  ];
  const nav = document.getElementById('navLinks');
  nav.innerHTML = items.map(i => `<a href="${i.href}" class="nav-link" data-route-focus="shell-nav:${i.href.slice(1)}">${i.label}</a>`).join('');
}

// 与路由外壳同寿命。页面只负责比赛和列表，计时与写入仍由同一个控制器负责。
function initFavoriteFeedback() {
  const bar = document.getElementById('favoriteFeedback');
  if (!bar) return;
  const status = bar.querySelector('[role=status]');
  const undo = document.getElementById('favoriteUndo');
  const hint = document.getElementById('favoriteHint');
  const retry = document.getElementById('favoriteRetry');
  const label = key => t('favorites.' + key);
  const reasons = { denied: 'permissionDenied', quota: 'storageFull', corrupt: 'invalidData' };
  const messages = { added: 'added', removed: 'removed', restored: 'restored',
    expired: 'undoExpired', conflict: 'conflict', invalid: 'conflict' };
  let trigger;

  function render({ status: state, operation, feedback, reason, undo: opportunity }) {
    const paused = state !== 'ready';
    const message = messages[feedback];
    const failure = state === 'read-error' ? 'readFailed' : operation + 'Failed';
    status.textContent = paused
      ? [failure, reasons[reason] ?? 'unknownReason', 'paused'].map(label).join(' ')
      : message ? label(message) : '';
    retry.textContent = label('retry');
    retry.hidden = !paused;
    hint.textContent = label('undoHint');
    hint.hidden = !opportunity || paused;
    undo.textContent = label('undo');
    undo.hidden = !opportunity;
    undo.disabled = paused;
    undo.onclick = opportunity ? () => favorites.undo(opportunity.token) : null;
  }

  function update(snapshot) {
    const focused = document.activeElement;
    const star = focused.matches('[data-favorite-match]');
    const removing = focused.matches('[data-favorite-remove]');
    const link = focused.matches('[data-favorites-body] a');
    if (star || removing) trigger = focused;
    render(snapshot);
    if (!star && !removing && !link && !bar.contains(focused)) return;

    // 等页面订阅者更新完列表，再检查原控件是否已被移除或禁用。
    queueMicrotask(() => {
      const active = document.activeElement;
      if (link) {
        const links = document.querySelectorAll('[data-favorites-body] a');
        const replacement = [...links].find(item => item.href === focused.href);
        if (replacement) replacement.focus();
      } else if (!retry.hidden) retry.focus();
      else if (removing && active.matches('[data-favorite-remove]')) active.focus();
      else if (removing && !undo.hidden) undo.focus();
      else if (trigger?.isConnected && !trigger.disabled) trigger.focus();
      else {
        const target = document.querySelector('[data-favorite-remove]:enabled, .match-favorites-page .follow-empty a, [data-favorite-match]:enabled')
          || document.querySelector('#navLinks a[href="#/favorites"]');
        target.focus();
      }
      reveal(document.activeElement);
    });
  }

  function reveal(element) {
    const rect = element.getBoundingClientRect();
    if (rect.top < bar.parentElement.getBoundingClientRect().bottom || rect.bottom > window.innerHeight) {
      element.scrollIntoView?.({ block: 'center', behavior: 'instant' });
    }
  }

  document.addEventListener('focusin', event => {
    // 鼠标按下到释放之间移动控件会吞掉点击，只在键盘聚焦时主动滚动。
    if (event.target.matches(':focus-visible:is([data-favorite-match], .match-favorites-page button, .match-favorites-page a)')) {
      reveal(event.target);
    }
  });
  retry.onclick = () => favorites.retry();
  subscribeRouteLifecycle(event => {
    if (event.type === 'rendered') {
      // 保留入口组件的更新节点，只有路由外的常驻区域负责播报。
      document.querySelector('#app [data-favorite-status]')?.removeAttribute('role');
      // 榜单原有的键盘顺序是主队、客队、详情。让星形紧跟详情，保留自然 Tab 顺序。
      for (const links of document.querySelectorAll('.exciting-matches-page .exciting-entry-links')) {
        const button = links.parentElement.querySelector('[data-favorite-match]');
        if (button) links.append(button);
      }
    }
  });
  render(favorites.initialize());
  favorites.subscribe(update);
  document.addEventListener('langchange', () => render(favorites.getSnapshot()));
}

// Update language toggle button
function updateLangToggle() {
  const lang = document.documentElement.lang;
  const btn = document.querySelector('.lang-current');
  if (btn) btn.textContent = lang === 'zh' ? 'EN' : '中文';
}

// Update footer
function updateFooter() {
  const ft = document.getElementById('footerText');
  if (ft) ft.textContent = t('footer.text');
}

// Handle language change — re-render everything
let pendingLanguageOperation = null;
document.addEventListener('langchange', () => {
  const focusKey = document.activeElement?.dataset.followFocus;
  const operation = pendingLanguageOperation;
  const options = operation?.options || withScheduleDateFocus({ preserveScroll: true, focusKey });
  if (pendingLanguageOperation === operation) pendingLanguageOperation = null;
  buildNav();
  updateLangToggle();
  updateFooter();
  refreshSearch();
  window.__refreshChat?.();
  // Re-render current view directly
  handleRoute(options);
});

// Initialize
async function init() {
  // Apply saved theme early
  applyTheme(detectTheme());

  await initI18n();
  logCollector.init();

  // Pre-load player name translations for Chinese display
  try {
    window.__playerNames = await getPlayerNames();
  } catch (e) {
    window.__playerNames = {};
  }

  buildNav();
  updateLangToggle();
  updateFooter();

  // Language toggle
  document.getElementById('langToggle').addEventListener('click', () => {
    const operation = { options: withScheduleDateFocus({ preserveScroll: true }, { kind: 'element', element: document.getElementById('langToggle') }) };
    pendingLanguageOperation = operation;
    void toggleLang().finally(() => {
      if (pendingLanguageOperation === operation) pendingLanguageOperation = null;
    });
  });

  // Theme toggle
  document.getElementById('themeToggle').addEventListener('click', () => {
    toggleTheme();
  });

  // Start router
  initFavoriteFeedback();
  initScheduleDateRange();
  initFollowTeams({ refresh: options => handleRoute(withScheduleDateFocus(options)) });
  initTeamsFilter(document.getElementById('app'));
  initRouter();

  // These features must not delay first contentful render.
  void initSearch();
  import('./features/chat/index.js')
    .then(({ initChat, refreshChat }) => {
      window.__refreshChat = refreshChat;
      return initChat();
    })
    .catch((error) => console.warn('Chat failed to initialize:', error));
}

init();
