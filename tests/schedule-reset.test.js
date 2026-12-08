// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { createFollowState } from '../src/features/follow-teams/state.js';
import { createScheduleDateState } from '../src/features/schedule-date-range/state.js';
import { hasClearableScheduleFilters, resetScheduleFilters } from '../src/features/schedule-reset.js';

function setup(codes = ['USA', 'CAN']) {
  const storage = { read: vi.fn(() => ({ ok: true, value: JSON.stringify({ version: 1, teamCodes: codes }) })), write: vi.fn() };
  const follow = createFollowState({storage});
  follow.initialize({USA: {}, CAN: {}});
  const dates = createScheduleDateState();
  const enabled = () => hasClearableScheduleFilters(follow.getSnapshot(), dates.getSnapshot());
  const assertReset = () => {
    expect(enabled()).toBe(true);
    resetScheduleFilters(follow, dates);
    expect(follow.getSnapshot()).toMatchObject({stage: 'all', followOnly: false, teamCodes: [...codes].sort()});
    expect(dates.getSnapshot()).toEqual({
      applied: {start: '', end: ''}, draft: {start: '', end: ''}, errors: {start: null, end: null}, dirty: false,
    });
    expect(enabled()).toBe(false);
    expect(storage.write).not.toHaveBeenCalled();
  };
  return {follow, dates, enabled, assertReset, storage};
}
const date = '2026-06-15';
describe('schedule reset', () => {
  it('default and followed identities alone do not enable reset', () => {
    const s = setup();
    expect(s.enabled()).toBe(false);
    const before = s.follow.getSnapshot();
    resetScheduleFilters(s.follow, s.dates);
    expect(s.follow.getSnapshot()).toEqual(before);
    expect(s.storage.write).not.toHaveBeenCalled();
  });
  it('[V015] stage alone enables reset repeatedly', () => {
    const s = setup();
    for (let i = 0; i < 2; i++) {
      s.follow.setScheduleFilters({stage: 'group'});
      expect(s.follow.getSnapshot().stage).toBe('group');
      s.assertReset();
    }
  });
  it('[V016] follow-only alone enables reset and retains identities', () => {
    const s = setup();
    s.follow.setScheduleFilters({followOnly: true});
    s.assertReset();
    s.follow.setScheduleFilters({followOnly: true});
    s.assertReset();
  });
  it.each([['[V017]', 'start'], ['[V018]', 'end']])('%s applied %s alone enables reset', (_, field) => {
    const s = setup();
    s.dates.setDraft(field, date);
    expect(s.dates.apply().ok).toBe(true);
    s.assertReset();
  });
  it('[V019] either unsubmitted draft enables reset', () => {
    const s = setup();
    for (const field of ['start','end']) {
      s.dates.setDraft(field, date);
      s.assertReset();
    }
  });
  it('[V020] invalid date and previously applied boundary are cleared', () => {
    const s = setup();
    s.dates.setDraft('start', date);
    expect(s.dates.apply().ok).toBe(true);
    s.dates.setDraft('start', 'invalid');
    expect(s.dates.apply().ok).toBe(false);
    s.assertReset();
  });
  it('[V021] reversed range is cleared', () => {
    const s = setup();
    s.dates.setDraft('start', date);
    s.dates.setDraft('end', '2026-06-01');
    expect(s.dates.apply().ok).toBe(false);
    s.assertReset();
  });
  it('[V022] either residual error alone enables reset', () => {
    const s = setup();
    for (const field of ['start','end']) {
      s.dates.setDraft(field, 'invalid');
      expect(s.dates.apply().ok).toBe(false);
      s.dates.setDraft(field, '');
      expect(s.dates.getSnapshot().dirty).toBe(false);
      expect(s.dates.getSnapshot().errors[field]).toBe('invalid-date');
      s.assertReset();
    }
  });
  it('all conditions reset synchronously and repeated reset is idempotent', () => {
    const s = setup([]);
    s.follow.setScheduleFilters({stage:'group', followOnly:true});
    s.dates.setDraft('end', date);
    expect(s.dates.apply().ok).toBe(true);
    s.dates.setDraft('start','invalid');
    expect(s.dates.apply().ok).toBe(false);
    s.assertReset();
    const before = [s.follow.getSnapshot(), s.dates.getSnapshot()];
    resetScheduleFilters(s.follow, s.dates);
    expect([s.follow.getSnapshot(), s.dates.getSnapshot()]).toEqual(before);
  });
  it('independent date clear preserves follow filters and identities', () => {
    const s = setup();
    s.follow.setScheduleFilters({stage:'group', followOnly:true});
    const before = s.follow.getSnapshot();
    s.dates.setDraft('start',date);
    s.dates.apply();
    s.dates.setDraft('end','invalid');
    s.dates.apply();
    s.dates.clear();
    expect(s.follow.getSnapshot()).toEqual(before);
    expect(s.dates.getSnapshot()).toEqual({applied:{start:'',end:''},draft:{start:'',end:''},errors:{start:null,end:null},dirty:false});
    expect(s.storage.write).not.toHaveBeenCalled();
  });
});

// Integration tests use the production router, view and delegated handlers.
import { beforeEach, afterEach } from 'vitest';
import { prepareDom } from './fixtures/follow-dom.js';
import { combinationMatches, dateTeams, deferred } from './fixtures/schedule-date.js';

describe('schedule reset integration', () => {
  let root, follow, dates, router, view, refresh, dispose, i18n, matches, gate;
  const button = () => root.querySelector('[data-schedule-reset]');
  const field = () => root.querySelector('[data-date-field=start]');
  const input = value => { field().value = value; field().dispatchEvent(new Event('input', {bubbles:true})); };
  const results = () => ({count:root.querySelector('[data-follow-count]').textContent, groups:[...root.querySelectorAll('.match-section')].map(s=>[s.dataset.stage,s.dataset.group,[...s.querySelectorAll('.match-card')].map(c=>c.dataset.route)])});
  const completed = () => refresh.mock.results.at(-1).value;
  beforeEach(async () => {
    vi.resetModules(); i18n = await prepareDom(); location.hash = '#/schedule'; root = document.querySelector('#app');
    matches = combinationMatches; gate = null;
    const original = fetch.getMockImplementation();
    fetch.mockImplementation(url => String(url).includes('/matches.json') ? Promise.resolve({ok:true,json:async()=>matches}) : String(url).includes('/teams.json') ? Promise.resolve({ok:true,json:async()=>dateTeams}) : original(url));
    follow = (await import('../src/features/follow-teams/state.js')).followState;
    dates = (await import('../src/features/schedule-date-range/state.js')).scheduleDateState;
    router = await import('../src/router.js'); view = (await import('../src/views/schedule.js')).default;
    router.addRoute(/^\/schedule$/, async()=>{const html=await view(); if(gate) await gate.promise; return html;});
    const controller = await import('../src/features/schedule-date-range/controller.js');
    refresh = vi.fn(options=>router.handleRoute(options));
    const stopDate = controller.initScheduleDateRange({root,refresh});
    const stopFollow = (await import('../src/features/follow-teams/controller.js')).initFollowTeams({root,refresh:options=>refresh(controller.withScheduleDateFocus(options))});
    dispose = ()=>{stopDate();stopFollow();};
    await router.handleRoute({preserveScroll:true});
  });
  afterEach(()=>{dispose?.();vi.restoreAllMocks();vi.unstubAllGlobals();});
  const assertMatches = (ids) => {
    const actual = results();
    expect(actual.groups.flatMap(group => group[2])).toEqual(ids.map(id => `/match/${id}`));
    expect(actual.count).toBe(i18n.t('follow.count', {count: ids.length}));
  };
  const savedFollow = () => localStorage.getItem('wc2026-followed-teams');
  const assertDatesCleared = () => {
    expect(dates.getSnapshot()).toEqual({applied:{start:'',end:''},draft:{start:'',end:''},errors:{start:null,end:null},dirty:false});
    for (const field of root.querySelectorAll('[data-date-field]')) {
      expect(field.value).toBe('');
      expect(field.getAttribute('aria-invalid')).toBe('false');
    }
    expect(root.querySelector('[data-date-pending]').hidden).toBe(true);
    expect([...root.querySelectorAll('.schedule-date-error')].every(error => error.hidden)).toBe(true);
  };
  const unfilteredResults = () => {
    assertMatches([201, 202, 204, 203]);
    return results();
  };
  const assertPageReset = async baseline => {
    expect(button().disabled).toBe(false);
    const refreshesBeforeReset = refresh.mock.calls.length;
    button().click();
    expect(refresh).toHaveBeenCalledTimes(refreshesBeforeReset + 1);
    await completed();
    assertDatesCleared();
    expect(results()).toEqual(baseline);
    expect(button().disabled).toBe(true);
  };

  it.each([
    ['[V017]', 'start', '2026-06-13', [202]],
    ['[V018]', 'end', '2026-06-12', [201, 204, 203]],
  ])('%s reset restores the schedule after applying only %s', async (_, boundary, value, filteredIds) => {
    const baseline = unfilteredResults();
    dates.setDraft(boundary, value);
    expect(dates.apply().ok).toBe(true);
    await router.handleRoute({preserveScroll:true});
    assertMatches(filteredIds);
    await assertPageReset(baseline);
  });

  it('[V019] reset clears either unsubmitted date without changing the schedule', async () => {
    const baseline = unfilteredResults();
    for (const boundary of ['start', 'end']) {
      dates.setDraft(boundary, '2026-06-12');
      await router.handleRoute({preserveScroll:true});
      expect(root.querySelector(`[data-date-field=${boundary}]`).value).toBe('2026-06-12');
      expect(root.querySelector('[data-date-pending]').hidden).toBe(false);
      expect(results()).toEqual(baseline);
      await assertPageReset(baseline);
    }
  });

  it('[V021] reset clears a reversed range and restores the schedule', async () => {
    const baseline = unfilteredResults();
    dates.setDraft('start', '2026-06-13');
    expect(dates.apply().ok).toBe(true);
    dates.setDraft('end', '2026-06-12');
    expect(dates.apply().ok).toBe(false);
    await router.handleRoute({preserveScroll:true});
    expect(root.querySelector('.schedule-date-error:not([hidden])')).not.toBeNull();
    assertMatches([202]);
    await assertPageReset(baseline);
  });

  it('[V022] reset clears either residual date error without changing the schedule', async () => {
    const baseline = unfilteredResults();
    for (const boundary of ['start', 'end']) {
      dates.setDraft(boundary, 'invalid');
      expect(dates.apply().ok).toBe(false);
      dates.setDraft(boundary, '');
      expect(dates.getSnapshot().dirty).toBe(false);
      expect(dates.getSnapshot().errors[boundary]).toBe('invalid-date');
      await router.handleRoute({preserveScroll:true});
      expect(root.querySelector(`#schedule-date-${boundary}-error`).hidden).toBe(false);
      expect(results()).toEqual(baseline);
      await assertPageReset(baseline);
    }
  });

  it('[V024] reset preserves multiple followed identities and subsequent filtering', async()=>{
    const baseline = results();
    assertMatches([201,202,204,203]);
    follow.setFollowedBatch(['ARG','BRA'],true);
    const saved = savedFollow();
    expect(JSON.parse(saved).teamCodes).toEqual(['ARG','BRA']);
    follow.setScheduleFilters({stage:'group',followOnly:true});
    dates.setDraft('end','2026-06-12'); expect(dates.apply().ok).toBe(true);
    await router.handleRoute({preserveScroll:true});
    assertMatches([201]);
    button().click(); await completed();
    expect(follow.getSnapshot()).toMatchObject({stage:'all',followOnly:false,teamCodes:['ARG','BRA']});
    expect(savedFollow()).toBe(saved);
    assertDatesCleared(); expect(results()).toEqual(baseline);
    root.querySelector('[data-follow-action=filter]').click(); await completed();
    assertMatches([201,202,203]);
    expect(follow.getSnapshot().teamCodes).toEqual(['ARG','BRA']);
    expect(savedFollow()).toBe(saved);
  });
  it('[V025] reset preserves empty followed list and restores all matches', async()=>{
    const baseline = results();
    assertMatches([201,202,204,203]);
    follow.setFollowed('ARG',true); follow.setFollowed('ARG',false);
    const saved = savedFollow(); expect(JSON.parse(saved).teamCodes).toEqual([]);
    follow.setScheduleFilters({followOnly:true});
    await router.handleRoute({preserveScroll:true}); assertMatches([]);
    button().click(); await completed();
    expect(follow.getSnapshot()).toMatchObject({stage:'all',followOnly:false,teamCodes:[]});
    expect(savedFollow()).toBe(saved);
    expect(results()).toEqual(baseline); assertDatesCleared();
  });
  it('[V026] date clear retains stage, follow switch, saved identities and matching groups', async()=>{
    follow.setFollowedBatch(['ARG','BRA'],true);
    follow.setScheduleFilters({stage:'group',followOnly:true});
    const before = follow.getSnapshot(), saved = savedFollow();
    await router.handleRoute({preserveScroll:true});
    const retained = results(); assertMatches([201,202]);
    dates.setDraft('end','2026-06-12'); expect(dates.apply().ok).toBe(true);
    dates.setDraft('start','invalid'); expect(dates.apply().ok).toBe(false);
    await router.handleRoute({preserveScroll:true});
    assertMatches([201]);
    expect(root.querySelector('[data-date-pending]').hidden).toBe(false);
    expect(root.querySelector('#schedule-date-start-error').hidden).toBe(false);
    root.querySelector('[data-date-action=clear]').click(); await completed();
    assertDatesCleared();
    expect(follow.getSnapshot()).toEqual(before);
    expect(savedFollow()).toBe(saved);
    expect(root.querySelector('[data-filter=group]').getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('[data-follow-action=filter]').checked).toBe(true);
    expect(results()).toEqual(retained); assertMatches([201,202]);
    expect(button().disabled).toBe(false);
  });
  it('[V023] zero matches reset to ordered groups and count in one action', async()=>{
    const baseline=results(); expect(baseline.groups.length).toBeGreaterThan(1);
    follow.setFollowed('ARG',true); follow.setScheduleFilters({stage:'group',followOnly:true}); dates.setDraft('start','2026-06-15'); dates.apply();
    await router.handleRoute({preserveScroll:true}); expect(results().groups).toEqual([]);
    expect(button()?.disabled).toBe(false); expect(button().form).toBeNull(); button().focus(); button().click();
    expect(follow.getSnapshot()).toMatchObject({stage:'all',followOnly:false,teamCodes:['ARG']}); expect(field().value).toBe(''); expect(button().disabled).toBe(true);
    await completed(); expect(refresh).toHaveBeenCalledTimes(1); expect(results()).toEqual(baseline); expect(button().disabled).toBe(true); expect(document.activeElement).toBe(root.querySelector('[data-filter=all]'));
    expect(root.querySelector('[data-filter=all]').getAttribute('aria-pressed')).toBe('true'); expect(root.querySelector('[data-follow-action=filter]').checked).toBe(false);
    button().click(); expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('[V027] successful empty data remains zero after reset', async()=>{
    matches=[]; (await import('../src/store.js')).clearDataCache(); follow.setScheduleFilters({followOnly:true}); await router.handleRoute({preserveScroll:true});
    expect(button()?.disabled).toBe(false); button().click(); await completed(); expect(results().groups).toEqual([]); expect(results().count).toContain('0'); expect(button().disabled).toBe(true);
  });
  it('[V028] reset retains data failure and explicit retry', async()=>{
    input('bad'); expect(button()?.disabled).toBe(false); (await import('../src/store.js')).clearDataCache(); fetch.mockResolvedValue({ok:false}); button().click(); await completed();
    expect(root.querySelector('[data-follow-action=retry]')).not.toBeNull(); expect(root.querySelector('[data-follow-count]')).toBeNull(); expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('native bilingual labels and immediate draft, error, stage and follow availability',async()=>{
    expect(button()?.textContent).toBe('\u91cd\u7f6e\u5168\u90e8\u7b5b\u9009'); expect(button().type).toBe('button'); expect(button().disabled).toBe(true);
    field().focus(); input('bad'); field().setSelectionRange(1,2); expect(button().disabled).toBe(false); expect(document.activeElement).toBe(field()); expect(field().selectionStart).toBe(1);
    root.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); await completed(); input(''); expect(button().disabled).toBe(false);
    root.querySelector('[data-date-action=clear]').click(); expect(button().disabled).toBe(true); await completed();
    root.querySelector('[data-filter=group]').click(); expect(button().disabled).toBe(false); await completed(); root.querySelector('[data-filter=all]').click(); expect(button().disabled).toBe(true); await completed();
    root.querySelector('[data-follow-action=filter]').click(); expect(button().disabled).toBe(false); await completed();
    await i18n.setLang('en'); await router.handleRoute({preserveScroll:true}); expect(button().textContent).toBe('Reset all filters'); expect(button().disabled).toBe(false);
  });
  it('delayed reset preserves later draft, selection and moved focus',async()=>{
    input('old'); expect(button()?.disabled).toBe(false); gate=deferred(); button().focus(); button().click(); await vi.waitFor(()=>expect(dates.getSnapshot().draft.start).toBe(''));
    field().focus(); input('2026-'); field().setSelectionRange(1,4,'backward'); gate.resolve(); await completed();
    expect(field().value).toBe('2026-'); expect(document.activeElement).toBe(field()); expect([field().selectionStart,field().selectionEnd,field().selectionDirection]).toEqual([1,4,'backward']); expect(button().disabled).toBe(false);
  });
});
