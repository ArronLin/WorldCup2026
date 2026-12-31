import { t } from '../../i18n.js';
import { handleRoute, subscribeRouteLifecycle } from '../../router.js';
import { flagSVG, formatDate, L, stageLabel } from '../../utils.js';
import { escapeDisplayText as escape } from '../copy-match-info.js';
import { compareTeams } from './model.js';

const label = key => t('teamComparison.' + key);
const controllers = new WeakMap();
const indexes = new WeakMap();

// 同一份赛程只建一次索引，候选队沿用首次出现的名称，交手按场次取主客原文。
function matchIndex(matches) {
  if (!indexes.has(matches)) {
    const byId = new Map();
    const firstSide = new Map();
    for (const match of matches) {
      byId.set(match?.id, match);
      for (const side of [match?.home, match?.away]) {
        if (side && !firstSide.has(side.code)) firstSide.set(side.code, side);
      }
    }
    indexes.set(matches, { byId, firstSide });
  }
  return indexes.get(matches);
}

export function hasTeam(teams, code) {
  return typeof code === 'string' && /^[A-Z]{3}$/.test(code)
    && Object.hasOwn(teams, code) && teams[code]?.code === code;
}

export function teamName(snapshot, code, side) {
  const name = L(snapshot.teams[code].name);
  if (typeof name === 'string' && name.trim()) return escape(name);
  const ref = side ?? matchIndex(snapshot.matches).firstSide.get(code);
  const fallback = L({ zh: ref?.nameZh, en: ref?.name });
  return typeof fallback === 'string' && fallback.trim() ? escape(fallback) : code;
}

function button(key, disabled = false) {
  return `<button type="button" class="filter-btn" data-compare="${key}"${disabled ? ' disabled' : ''}>${label(key)}</button>`;
}

export function comparisonEntry() {
  return button('open');
}

function picker(snapshot, side, selected, other, record, incomplete, busy) {
  const options = Object.keys(snapshot.teams)
    .filter(code => code !== other && hasTeam(snapshot.teams, code))
    .map(code => `<option value="${code}"${selected === code ? ' selected' : ''}>${teamName(snapshot, code)}</option>`);
  if (!selected) options.unshift(`<option value="" disabled selected>${label('choose')}</option>`);
  return `<div class="comparison-picker">
    <label>${label(side)}<select data-compare="${side}"${busy ? ' disabled' : ''}>${options.join('')}</select></label>
    ${selected ? `<div class="comparison-identity">${flagSVG(selected)}<b class="comparison-name">${teamName(snapshot, selected)}</b></div>` : ''}
    ${record?.played === 0 ? `<p class="comparison-empty">${label('empty')}</p>` : ''}
    ${incomplete ? `<p class="comparison-excluded">${t('teamComparison.excluded', { count: record.excluded })}</p>` : ''}
  </div>`;
}

function metricCell(side, code, row) {
  const { display, start, length } = row[side];
  const better = row.betterCode === code;
  return `<div data-side="${side}" class="comparison-value${better ? ' is-better' : ''}">
    <span>${code}</span> <strong>${display}</strong> ${better ? `<b>${label('better')}</b>` : ''}
    <div class="comparison-track" aria-hidden="true"><i style="left:${100 * start}%;width:${100 * length}%"></i></div>
  </div>`;
}

function meeting(snapshot, match) {
  const { id, date, home, away, scoreAvailable, homeScore, awayScore, penaltyShootout: pens } = match;
  const original = matchIndex(snapshot.matches).byId.get(id);
  const score = scoreAvailable ? homeScore + ':' + awayScore : label('unavailableScore');
  return `<li>
    <span aria-label="${label('date')}">${date ? formatDate(date) : '—'}</span>
    <span aria-label="${label('stage')}">${escape(stageLabel(match))}</span>
    <span>${flagSVG(home.code, 'sm')} ${teamName(snapshot, home.code, original.home)}</span>
    <strong>${score}</strong>
    <span>${teamName(snapshot, away.code, original.away)} ${flagSVG(away.code, 'sm')}</span>
    ${match.extraTime ? label('extra') : ''}
    ${pens ? label('pens') + ' ' + pens.home + ':' + pens.away : ''}
    ${scoreAvailable && match.penaltyUnavailable ? label('unavailablePens') : ''}
    ${scoreAvailable ? `<a href="#/match/${id}">${label('details')}</a>` : ''}
  </li>`;
}

function comparison({ snapshot, leftCode, rightCode, phase }) {
  const result = phase === 'ready' ? compareTeams(snapshot, leftCode, rightCode) : null;
  const incomplete = result && (result.left.excluded > 0 || result.right.excluded > 0);
  const busy = phase === 'loading' || phase === 'error';
  const message = busy ? label(phase) : result
    ? `${label('updated')} · ${label('left')} ${leftCode} · ${label('right')} ${rightCode}`
    : label('choose');
  let html = `<section class="team-comparison" aria-labelledby="comparison-title">
    <header>${button('back')}<h2 id="comparison-title">${label('title')}</h2></header>
    <div class="comparison-controls">
      ${picker(snapshot, 'left', leftCode, rightCode, result?.left, incomplete, busy)}
      ${picker(snapshot, 'right', rightCode, leftCode, result?.right, incomplete, busy)}
      ${button('swap', !result)}
    </div>
    <div role="status" aria-atomic="true" tabindex="-1">${message}${incomplete ? ' · ' + label('incomplete') : ''}</div>
    <div class="comparison-content">
    ${phase === 'error' ? button('retry') : ''}
    <p class="comparison-note">${label('source')}<br>${label('rule')}</p>`;
  if (result) {
    html += result.rows.map(row => `<div class="comparison-row" data-metric="${row.key}">
      ${metricCell('left', leftCode, row)}
      <div class="comparison-label">${label(row.key)}${row.betterCode ? '' : `<small>${label('neutral')}</small>`}</div>
      ${metricCell('right', rightCode, row)}
    </div>`).join('');
    html += `<section class="comparison-meetings"><h3>${label('meetings')}</h3>
      ${result.meetings.length ? `<ul>${result.meetings.map(m => meeting(snapshot, m)).join('')}</ul>`
        : `<p>${label('noMeetings')}</p>`}</section>`;
  }
  return html + '</div></section>';
}

// 每个路由根节点只绑定一次，保留最近成功的来源详情，返回时不依赖网络或 hash 变化。
export function teamPage(originCode, renderDetail, read) {
  const root = document.getElementById('app');
  const previous = controllers.get(root);
  if (previous && previous.originCode === originCode) return previous;
  previous?.dispose();
  let snapshot, detail, session, comparisonRead;
  let restoreSnapshot = false;
  let revision = 0;
  const unsubscribe = subscribeRouteLifecycle(event => {
    if (event.type === 'navigation' && event.to !== '/team/' + originCode) dispose();
    if (event.type === 'rendered' && session?.restoreFocus && event.path === '/team/' + originCode) {
      const key = session.restoreFocus;
      session.restoreFocus = null;
      const panel = root.querySelector('.team-comparison');
      if (!panel || document.activeElement !== document.body) return;
      const target = [...panel.querySelectorAll('button:enabled, select:enabled, a[href]')]
        .find(el => (el.dataset.compare || el.hash) === key);
      (target || panel.querySelector('[data-compare="retry"], select[data-compare="right"]:enabled'))?.focus();
    }
  });
  function dispose() {
    revision++;
    unsubscribe();
    root.removeEventListener('click', click);
    root.removeEventListener('change', change);
    controllers.delete(root);
  }
  function markup() {
    return session ? `<div hidden inert>${detail}</div>${comparison(session)}` : detail;
  }
  function draw(focus) {
    const original = root.querySelector('.team-detail-page');
    const panel = root.querySelector('.team-comparison');
    if (!session) {
      panel.remove();
      original.closest('[hidden]').replaceWith(original);
    } else if (panel) {
      // 保持播报区挂载，让读屏软件能观察到选队和交换后的文字变化。
      const next = document.createElement('template');
      next.innerHTML = comparison(session);
      for (const selector of ['header', '.comparison-controls', '.comparison-content']) {
        panel.querySelector(selector).replaceWith(next.content.querySelector(selector));
      }
      panel.querySelector('[role="status"]').textContent = next.content.querySelector('[role="status"]').textContent;
    } else {
      const wrapper = document.createElement('div');
      wrapper.hidden = true;
      wrapper.setAttribute('inert', '');
      original.replaceWith(wrapper);
      wrapper.append(original);
      root.insertAdjacentHTML('beforeend', comparison(session));
    }
    if (focus) {
      const selector = focus === 'loading' ? '.team-comparison [role="status"]' : '[data-compare="' + focus + '"]';
      root.querySelector(selector)?.focus();
    }
  }
  async function load(retry, fallback) {
    const current = ++revision;
    if (session) {
      // 词典请求期间用户仍可移动焦点，直到重绘开始才读取当前控件。
      const active = document.activeElement;
      const panel = root.querySelector('.team-comparison');
      const inside = panel?.contains(active);
      session.restoreFocus = inside ? active.dataset.compare || active.hash || session.restoreFocus || 'right' : null;
      session.routePending = Boolean(fallback);
      session.phase = 'loading';
      if (panel) draw(inside || retry ? 'loading' : null);
    }
    // 每次读取只更新自己的记录。返回时重绘旧详情不改变下次比较的数据来源。
    const request = { leftCode: session?.leftCode ?? originCode, rightCode: session?.rightCode ?? null };
    if (!restoreSnapshot) comparisonRead = request;
    const next = restoreSnapshot ? snapshot : await read(retry);
    const valid = next.status === 'ready' && hasTeam(next.teams, originCode)
      && hasTeam(next.teams, request.leftCode)
      && (!request.rightCode || hasTeam(next.teams, request.rightCode));
    request.snapshot = valid ? next : null;
    if (current !== revision) return markup();
    restoreSnapshot = false;
    if (!valid && !session) return fallback(next);
    const source = valid ? next : snapshot;
    const html = await renderDetail(source, originCode);
    if (current !== revision) return markup();
    detail = html;
    snapshot = source;
    if (session) {
      session.routePending = false;
      session.snapshot = snapshot;
      session.phase = valid ? (session.rightCode ? 'ready' : 'choosing') : 'error';
    }
    return markup();
  }
  async function refreshComparison(retry) {
    const before = detail;
    const pending = load(retry);
    const current = revision;
    await pending;
    if (current !== revision) return;
    if (detail !== before) root.querySelector('.team-detail-page').outerHTML = detail;
    draw(session.phase === 'error' ? 'retry' : 'right');
  }
  async function click(event) {
    const target = event.target.closest('button[data-compare]');
    if (!target) return;
    const action = target.dataset.compare;
    if (!session && action === 'open' && snapshot && target.closest('.team-header')) {
      const { snapshot: ready, leftCode, rightCode } = comparisonRead;
      if (ready === undefined) {
        // 未返回的读取仍在仓库缓存中，重新订阅即可，无需再发一次请求。
        session = { snapshot, leftCode, rightCode, phase: 'loading' };
        draw('loading');
        return refreshComparison(false);
      }
      session = ready
        ? { snapshot: ready, leftCode: originCode, rightCode: null, phase: 'choosing' }
        : { snapshot, leftCode, rightCode, phase: 'error' };
      matchIndex(session.snapshot.matches);
      draw(ready ? 'right' : 'retry');
      return;
    }
    if (!session || !target.closest('.team-comparison')) return;
    if (action === 'back') {
      revision++;
      restoreSnapshot = session.routePending;
      session = null;
      draw('open');
      if (restoreSnapshot) {
        // 用来源快照按当前语言重绘，同时使仍在等重试的同路由请求失效。
        const { committed } = await handleRoute({ preserveScroll: true });
        if (committed) root.querySelector('[data-compare="open"]').focus();
      }
    } else if (action === 'swap' && session.phase === 'ready') {
      revision++;
      [session.leftCode, session.rightCode] = [session.rightCode, session.leftCode];
      draw('swap');
    } else if (action === 'retry' && session.phase === 'error') {
      return refreshComparison(true);
    }
  }
  function change({ target }) {
    if (!session || !target.matches('select[data-compare]')) return;
    const side = target.dataset.compare;
    if (!['left','right'].includes(side) || !['choosing','ready'].includes(session.phase)) return;
    const controls = root.querySelectorAll('.team-comparison .comparison-picker > label > select');
    if (controls.length !== 2 || controls[side === 'left' ? 0 : 1] !== target) return;
    const other = side === 'left' ? session.rightCode : session.leftCode;
    if (target.value !== other && hasTeam(session.snapshot.teams, target.value)) {
      revision++;
      session[side + 'Code'] = target.value;
      session.phase = session.rightCode ? 'ready' : 'choosing';
    }
    draw(side);
  }
  const controller = { originCode, dispose, load, get active() { return Boolean(session); } };
  root.addEventListener('click', click);
  root.addEventListener('change', change);
  controllers.set(root, controller);
  return controller;
}
