import { getLang, t } from '../../i18n.js';
import { subscribeRouteLifecycle } from '../../router.js';
import { getMatch, getTeams } from '../../store.js';
import { L, translateStadium } from '../../utils.js';
import { createMatchCalendarFile, downloadMatchCalendarFile } from './export.js';
import { resolveMatchKickoff } from './kickoff.js';

const roots = new WeakMap();

// The router only emits "rendered" after inserting the winning view.
subscribeRouteLifecycle(({ type, path }) => {
  if (type !== 'rendered' || !/^\/match\/\d+\/?$/.test(path)) return;
  const button = document.querySelector('#app .match-detail-page button[data-match-calendar]');
  if (button) initMatchCalendar(button.closest('#app'));
});

export function calendarBlockedReason(status) {
  return status === 'ready' ? '' : t(`match.calendar.${status}`);
}

export function matchTeamName(side, teams) {
  const team = teams[side.code];
  return L(team ? team.name : { en: side.name, zh: side.nameZh });
}

export function initMatchCalendar(root) {
  if (!root) return;
  if (roots.has(root)) return roots.get(root);

  const doc = root.ownerDocument;
  const location = doc.defaultView.location;
  let revision = 0;
  const invalidate = () => { revision += 1; };
  const click = async event => {
    const button = event.target.closest?.('button[data-match-calendar]');
    if (!button || !root.contains(button)) return;

    const matchId = Number(button.dataset.matchCalendar);
    const lang = button.dataset.calendarLang;
    const path = location.hash;
    const route = /^#\/match\/(\d+)\/?$/.exec(path);
    if (!route || Number(route[1]) !== matchId || lang !== getLang()) return;

    const started = revision;
    const isCurrent = () => started === revision && location.hash === path && root.contains(button);
    const status = button.parentElement.querySelector('[data-calendar-status]');
    try {
      const [match, teams] = await Promise.all([getMatch(matchId), getTeams()]);
      if (!isCurrent()) return;
      const kickoff = resolveMatchKickoff(match);
      if (kickoff.status !== 'ready') {
        status.textContent = calendarBlockedReason(kickoff.status);
        button.disabled = true;
        return;
      }
      if (button.disabled) return;

      status.textContent = '';
      const file = createMatchCalendarFile({
        matchId,
        kickoffUtc: kickoff.utc,
        homeName: matchTeamName(match.home, teams),
        awayName: matchTeamName(match.away, teams),
        venue: translateStadium(match.stadium),
        venueTbd: t('match.calendar.venueTbd'),
        snapshotDescription: t('match.calendar.snapshot'),
      });
      downloadMatchCalendarFile(file);
    } catch {
      if (isCurrent()) status.textContent = t('match.calendar.failed');
    }
  };

  const unsubscribe = subscribeRouteLifecycle(({ type, to }) => {
    if (type !== 'navigation') return;
    invalidate();
    if (!/^\/match\/\d+\/?$/.test(to)) dispose();
  });
  function dispose() {
    invalidate();
    root.removeEventListener('click', click);
    doc.removeEventListener('langchange', invalidate);
    unsubscribe();
    roots.delete(root);
  }

  root.addEventListener('click', click);
  doc.addEventListener('langchange', invalidate);
  roots.set(root, dispose);
  return dispose;
}
