import { getLang, t } from '../i18n.js';
import { L, formatDateFull, stageLabel, translateStadium } from '../utils.js';
import { isValidISODate } from './schedule-date-range/date-range.js';

const rounds = [
  ['round_of_32', 'round_of_32'],
  ['round_of_16', 'round_of_16'],
  ['quarterfinals', 'quarterfinal'],
  ['semifinals', 'semifinal'],
  ['third_place', 'third_place'],
  ['final', 'final'],
];

const scheduled = { zh: '未开赛', en: 'Not started' };
const live = { zh: '进行中', en: 'In progress' };
const statuses = new Map([
  ['scheduled', scheduled],
  ['not_started', scheduled],
  ['live', live],
  ['in_progress', live],
  ['finished', { zh: '已结束', en: 'Finished' }],
  ['postponed', { zh: '已推迟', en: 'Postponed' }],
  ['cancelled', { zh: '已取消', en: 'Cancelled' }],
]);

const isTbd = value => typeof value === 'string' && /^(?:tbd|to be determined|待定)$/i.test(value.trim());
const text = value => typeof value === 'string' && value.trim() ? value : '';
const codeOf = side => typeof side === 'string' ? side : side?.code;
const knownCode = (side, teams) => {
  const code = codeOf(side);
  return Object.hasOwn(teams, code) ? code : undefined;
};

function teamName(side, match, detail, teams) {
  const code = knownCode(match[side], teams) ?? knownCode(detail[side], teams);
  if (code !== undefined) return L(teams[code].name) || code;
  const seats = [L(detail[`${side}Name`]), L(match[`${side}Name`])];
  return seats.find(name => text(name) && !isTbd(name)) ?? t('bracket.previewTbd');
}

function field(details, fallback, format) {
  for (const value of [details, fallback]) {
    if (isTbd(L(value))) return t('bracket.previewTbd');
    const formatted = format(value);
    if (formatted) return formatted;
  }
  return t('bracket.previewNoData');
}

function formatPreviewDate(value) {
  return isValidISODate(value) ? formatDateFull(value, getLang()) : '';
}

function formatPreviewTime(value) {
  // Keep the snapshot's clock and zone text, including the original offset character.
  return /^(?:[01]?\d|2[0-3]):[0-5]\d(?:\s|$)/.test(text(value).trim()) ? value : '';
}

function formatPreviewStadium(value) {
  const name = text(L(value));
  return text(translateStadium(name)) || name;
}

function scorePair(home, away) {
  return Number.isInteger(home) && home >= 0 && Number.isInteger(away) && away >= 0
    ? `${home}–${away}`
    : '';
}

function matchScore(match) {
  const score = text(match.score);
  const written = /^\d+\s*[:–-]\s*\d+(?:\s*\((?:pen(?:s|alties)?|点球(?:大战)?)\s*:?\s*\d+\s*[:–-]\s*\d+\))?$/i;
  const result = written.test(score.trim()) ? score : scorePair(match.homeScore, match.awayScore);
  if (!result || result.includes('(')) return result;
  const penalties = scorePair(match.penaltyShootout?.home, match.penaltyShootout?.away);
  return penalties ? `${result} (${t('match.penalties')}: ${penalties})` : result;
}

export function projectBracketMatch(id, bracket, matches, teams) {
  if (!Number.isInteger(id)) return null;
  const targets = rounds.flatMap(([key, stage]) => {
    const group = bracket?.[key];
    const records = Array.isArray(group) ? group : [group];
    return records.filter(record => record?.id === id).map(match => ({ match, stage }));
  });
  if (targets.length !== 1) return null;

  const [{ match, stage }] = targets;
  const details = matches.filter(record => record?.id === id);
  let detail = {};
  if (details.length === 1) {
    const [candidate] = details;
    const conflicts = ['home', 'away'].some(side => {
      const bracketCode = knownCode(match[side], teams);
      const detailCode = knownCode(candidate[side], teams);
      return bracketCode !== undefined && detailCode !== undefined && bracketCode !== detailCode;
    });
    if (!conflicts) detail = candidate;
  }

  return {
    id,
    home: teamName('home', match, detail, teams),
    away: teamName('away', match, detail, teams),
    round: stageLabel(stage),
    date: field(detail.date, match.date, formatPreviewDate),
    time: field(detail.time, match.time, formatPreviewTime),
    stadium: field(detail.stadium, match.stadium, formatPreviewStadium),
    status: L(statuses.get(detail.status)) || L(statuses.get(match.status)) || t('bracket.previewNoData'),
    score: matchScore(detail) || matchScore(match) || t('bracket.previewNoData'),
    source: t('follow.demo'),
  };
}

const mountedPreviews = new WeakMap();
const matchSelector = '[data-bracket-match-id]';
const closeDelay = 140;
const previewWidth = 272;
const previewHeight = 360;

function visibleRect(card, clip, viewport) {
  const left = Math.max(card.left, clip.left, 0);
  const right = Math.min(card.right, clip.right, viewport.width);
  const top = Math.max(card.top, clip.top, viewport.top);
  const bottom = Math.min(card.bottom, clip.bottom, viewport.height);
  return left < right && top < bottom ? { left, right, top, bottom } : null;
}

function choosePlacement(card, viewport, otherCards) {
  const { left, right, top, bottom } = card;
  const { width, height } = viewport;
  const fullWidth = Math.min(previewWidth, width);
  const fullHeight = Math.min(previewHeight, height - viewport.top);
  const leftWidth = Math.min(left, fullWidth);
  const rightWidth = Math.min(width - right, fullWidth);
  const sideTop = Math.min(top, height - fullHeight);
  const columnLeft = Math.min(Math.max(0, (left + right - fullWidth) / 2), width - fullWidth);
  const aboveHeight = Math.min(top - viewport.top, fullHeight);
  const belowHeight = Math.min(height - bottom, fullHeight);
  const placements = [
    { side: 'right', x: right, y: sideTop, width: rightWidth, height: fullHeight, space: width - right },
    { side: 'left', x: left - leftWidth, y: sideTop, width: leftWidth, height: fullHeight, space: left },
    { side: 'below', x: columnLeft, y: bottom, width: fullWidth, height: belowHeight, space: height - bottom },
    { side: 'above', x: columnLeft, y: top - aboveHeight, width: fullWidth, height: aboveHeight, space: top - viewport.top },
  ];

  const centers = otherCards.map(other => ({
    x: (other.left + other.right) / 2,
    y: (other.top + other.bottom) / 2,
  }));
  const distance = point => Math.hypot(point.x - (left + right) / 2, point.y - (top + bottom) / 2);
  centers.sort((a, b) => distance(a) - distance(b));
  for (const placement of placements) {
    const { x, y, width, height } = placement;
    placement.area = width * height;
    placement.readable = Number(width >= Math.min(200, fullWidth) && height >= Math.min(144, fullHeight));
    const obscured = centers.filter(point => point.x >= x && point.x < x + width && point.y >= y && point.y < y + height);
    // Keep the nearest match and matches in this round directly reachable.
    placement.blockedNeighbors = obscured.filter(point => point === centers[0] || (point.x >= left && point.x < right)).length;
    placement.obscured = obscured.length;
    placement.sideBySide = Number(placement.side === 'left' || placement.side === 'right');
  }
  return placements.filter(placement => placement.area > 0).sort((a, b) =>
    b.readable - a.readable || a.blockedNeighbors - b.blockedNeighbors ||
    b.sideBySide - a.sideBySide || a.obscured - b.obscured || b.space - a.space || b.area - a.area
  )[0];
}

function renderPreview(panel, match) {
  const document = panel.ownerDocument;
  const teams = document.createElement('strong');
  teams.dataset.bracketPreviewField = 'teams';
  const home = document.createElement('span');
  home.dataset.bracketPreviewSide = 'home';
  home.textContent = match.home;
  const away = document.createElement('span');
  away.dataset.bracketPreviewSide = 'away';
  away.textContent = match.away;
  teams.append(home, ' – ', away);
  const details = document.createElement('div');
  const fields = [
    ['round', t('history.round'), match.round],
    ['kickoff', t('match.kickoff'), `${match.date} · ${match.time}`],
    ['stadium', t('match.venue'), match.stadium],
    ['status', L({ zh: '状态', en: 'Status' }), match.status],
    ['score', t('history.score'), match.score],
  ];
  for (const [key, label, value] of fields) {
    const row = document.createElement('div');
    const content = document.createElement('span');
    content.dataset.bracketPreviewField = key;
    content.textContent = value;
    row.append(`${label}: `, content);
    details.append(row);
  }
  const source = document.createElement('p');
  source.textContent = match.source;
  panel.replaceChildren(teams, details, source);
  panel.dataset.bracketPreview = match.id;
}

export function mountBracketPreview(root, project) {
  if (mountedPreviews.has(root)) return mountedPreviews.get(root);
  const document = root.ownerDocument;
  const view = document.defaultView;
  const scroller = root.querySelector('.bracket-scroll');
  const topbar = document.getElementById('topbar');
  const panel = document.createElement('div');
  panel.className = 'bracket-preview';
  let active = null;
  let pendingClose = null;

  function cancelClose() {
    if (pendingClose) clearTimeout(pendingClose.timer);
    pendingClose = null;
  }

  function close() {
    cancelClose();
    active = null;
    panel.remove();
  }

  function reposition() {
    if (!active) return;
    const viewport = {
      width: view.innerWidth,
      height: view.innerHeight,
      top: Math.max(0, topbar?.getBoundingClientRect().bottom ?? 0),
    };
    const clip = scroller.getBoundingClientRect();
    const card = visibleRect(active.target.getBoundingClientRect(), clip, viewport);
    if (!card) {
      close();
      return;
    }

    const otherCards = [...scroller.querySelectorAll(matchSelector)]
      .filter(target => target !== active.target)
      .map(target => visibleRect(target.getBoundingClientRect(), clip, viewport))
      .filter(Boolean);
    const placement = choosePlacement(card, viewport, otherCards);
    if (!placement) {
      close();
      return;
    }
    const page = root.getBoundingClientRect();
    panel.style.width = `${placement.width}px`;
    panel.style.maxHeight = `${placement.height}px`;
    panel.style.left = `${placement.x - page.left}px`;
    // Align with the card after measuring the rendered height, including wrapped text.
    let top = placement.y;
    if (placement.sideBySide) top = Math.min(card.top, viewport.height - panel.offsetHeight);
    if (placement.side === 'above') top = card.top - panel.offsetHeight;
    panel.style.top = `${top - page.top}px`;
  }

  function enter(event) {
    if (event.pointerType !== 'mouse') return;
    if (panel.contains(event.target)) {
      cancelClose();
      return;
    }
    const target = event.target.closest(matchSelector);
    if (!target) return;
    if (active?.target === target && active.id === target.dataset.bracketMatchId) {
      cancelClose();
      return;
    }
    const id = target.dataset.bracketMatchId;
    const match = project(Number(id));
    if (!match) return;
    cancelClose();
    active = { target, id };
    renderPreview(panel, match);
    if (!panel.isConnected) root.append(panel);
    panel.scrollTop = 0;
    reposition();
  }

  function withinPreview(node) {
    return active.target.contains(node) || panel.contains(node);
  }

  function leave(event) {
    if (event.pointerType !== 'mouse' || !active || !withinPreview(event.target) || withinPreview(event.relatedTarget)) return;
    cancelClose();
    const request = {};
    request.timer = setTimeout(() => {
      if (pendingClose === request) close();
    }, closeDelay);
    pendingClose = request;
  }

  const observer = new view.MutationObserver(() => {
    if (active && (!root.contains(active.target) || active.id !== active.target.dataset.bracketMatchId)) close();
  });
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-bracket-match-id'] });
  // A DOM replacement can synthesize pointerover for a stationary pointer.
  root.addEventListener('pointermove', enter);
  root.addEventListener('pointerout', leave);
  view.addEventListener('scroll', reposition, true);
  view.addEventListener('resize', reposition);
  const dispose = () => {
    close();
    observer.disconnect();
    root.removeEventListener('pointermove', enter);
    root.removeEventListener('pointerout', leave);
    view.removeEventListener('scroll', reposition, true);
    view.removeEventListener('resize', reposition);
    mountedPreviews.delete(root);
  };
  mountedPreviews.set(root, dispose);
  return dispose;
}
