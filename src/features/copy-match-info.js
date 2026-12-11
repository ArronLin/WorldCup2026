import { getLang, t } from '../i18n.js';
import { subscribeRouteLifecycle } from '../router.js';
export function escapeDisplayText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function isVisible(element) {
  for (let node = element; node; node = node.parentElement) {
    const style = node.ownerDocument.defaultView.getComputedStyle(node);
    if (node.hidden || style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
}

export function readCopyMatchInfo(root) {
  const field = name => {
    const node = root.querySelector(`[data-copy-match-field="${name}"]`);
    if (!node || !isVisible(node)) return '';
    return (node.innerText ?? node.textContent).replace(/\s+/g, ' ').trim();
  };
  const matchup = `${field('home')} vs ${field('away')}`;
  const kickoff = [field('date'), field('time')].filter(Boolean).join(' ');
  return [matchup, kickoff, field('stadium')].filter(Boolean).join('｜');
}

const pendingWrites = new WeakMap();
const invalidRoots = new WeakSet();
let initialized = false;

function currentContext(root) {
  return root.isConnected && !invalidRoots.has(root)
    && location.hash.replace(/^#\/match\/(\d+)\/?$/, (_, id) => `#/match/${Number(id)}`) === root.dataset.copyMatchRoute
    && getLang() === root.dataset.copyMatchLang;
}

function controls(root, kind) {
  const prefix = kind === 'link' ? 'data-copy-match-link' : 'data-copy-match';
  return {
    button: root.querySelector(`button[${prefix}]`),
    status: root.querySelector(`[${prefix}-status]`),
    fallback: root.querySelector(`[${prefix}-fallback]`),
  };
}

function clearFeedback({ status, fallback }) {
  status.textContent = '';
  fallback.value = '';
  fallback.hidden = true;
}

function invalidateChangedContext() {
  for (const root of document.querySelectorAll('.match-detail-page[data-copy-match-route]')) {
    if (currentContext(root)) continue;
    invalidRoots.add(root);
    pendingWrites.delete(root);
    for (const kind of ['info', 'link']) clearFeedback(controls(root, kind));
  }
}

async function copyMatchOnClick(event) {
  const button = event.target.closest?.('button[data-copy-match], button[data-copy-match-link]');
  const root = button?.closest('.match-detail-page');
  if (!root || !currentContext(root)) return;
  const kind = button.hasAttribute('data-copy-match-link') ? 'link' : 'info';
  let pending = pendingWrites.get(root);
  if (!pending) {
    pending = new Map();
    pendingWrites.set(root, pending);
  }
  if (pending.has(kind)) return;
  const operation = {};
  pending.set(kind, operation);
  const hadFocus = document.activeElement === button;
  button.disabled = true;
  const fields = controls(root, kind);
  clearFeedback(fields);
  let text;
  if (kind === 'link') {
    const url = new URL(location.href);
    url.search = '';
    url.hash = root.dataset.copyMatchRoute;
    text = url.href;
  } else {
    text = readCopyMatchInfo(root);
  }
  let succeeded = false;
  try {
    await navigator.clipboard.writeText(text);
    succeeded = true;
  } catch {
    // Keep the original text available for manual selection.
  }
  if (!currentContext(root) || pendingWrites.get(root)?.get(kind) !== operation) return;
  pending.delete(kind);
  button.disabled = false;
  // Native disabling can move keyboard focus to the document. Restore it
  // only when the user has not focused another control in the meantime.
  if (hadFocus && document.activeElement === document.body) button.focus();
  if (succeeded) {
    fields.status.textContent = t(kind === 'link' ? 'match.copyLink.success' : 'match.copyInfo.success');
  } else {
    fields.status.textContent = kind === 'link'
      ? t('match.copyLink.fallback')
      : t('match.copyInfo.fallback');
    fields.fallback.value = text;
    fields.fallback.hidden = false;
  }
}

export function initCopyMatchInfo() {
  if (initialized) return;
  initialized = true;
  document.addEventListener('click', copyMatchOnClick);
  document.addEventListener('langchange', invalidateChangedContext);
  window.addEventListener('hashchange', invalidateChangedContext);
  subscribeRouteLifecycle(event => {
    if (event.type === 'navigation') invalidateChangedContext();
  });
}
