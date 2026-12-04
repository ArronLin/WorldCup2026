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

const latestWrite = new WeakMap();
const invalidRoots = new WeakSet();
let initialized = false;

function currentContext(root) {
  return root.isConnected && !invalidRoots.has(root)
    && location.hash.replace(/\/$/, '') === root.dataset.copyMatchRoute
    && getLang() === root.dataset.copyMatchLang;
}

function clearFeedback(root) {
  root.querySelector('[data-copy-match-status]').textContent = '';
  const fallback = root.querySelector('[data-copy-match-fallback]');
  fallback.value = '';
  fallback.hidden = true;
}

function invalidateChangedContext() {
  for (const root of document.querySelectorAll('.match-detail-page[data-copy-match-route]')) {
    if (currentContext(root)) continue;
    invalidRoots.add(root);
    latestWrite.delete(root);
    clearFeedback(root);
  }
}

async function copyMatchOnClick(event) {
  const button = event.target.closest?.('button[data-copy-match]');
  const root = button?.closest('.match-detail-page');
  if (!root || !currentContext(root)) return;
  const status = root.querySelector('[data-copy-match-status]');
  const operation = {};
  latestWrite.set(root, operation);
  clearFeedback(root);
  const text = readCopyMatchInfo(root);
  let succeeded = false;
  try {
    await navigator.clipboard.writeText(text);
    succeeded = true;
  } catch {
    // The original text remains available for manual selection.
  }
  if (!currentContext(root) || latestWrite.get(root) !== operation) return;
  if (succeeded) {
    status.textContent = t('match.copyInfo.success');
  } else {
    status.textContent = t('match.copyInfo.fallback');
    const fallback = root.querySelector('[data-copy-match-fallback]');
    fallback.value = text;
    fallback.hidden = false;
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