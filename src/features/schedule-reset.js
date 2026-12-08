export function hasClearableScheduleFilters(follow, { applied, draft, errors }) {
  return Boolean(follow.stage !== 'all' || follow.followOnly ||
    applied.start || applied.end || draft.start || draft.end || errors.start || errors.end);
}

export function resetScheduleFilters(follow, dates) {
  follow.setScheduleFilters({ stage: 'all', followOnly: false });
  dates.clear();
}
