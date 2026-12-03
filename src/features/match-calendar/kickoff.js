import { isValidISODate } from '../schedule-date-range/date-range.js';

const minuteMs = 60_000;
const hourMs = 60 * minuteMs;

function parseClock(time) {
  if (typeof time !== 'string') return null;
  const parts = /^(\d{1,2}):(\d{2})(?:\s+(a\.m\.|p\.m\.|am|pm))?(?:\s+(\S+))?$/i.exec(time.trim());
  if (!parts) return null;

  const [, hourText, minuteText, period, zone] = parts;
  let hour = Number(hourText);
  const minute = Number(minuteText);
  if (minute > 59 || hour > 23) return null;
  if (period) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (period.toLowerCase().startsWith('p') ? 12 : 0);
  }
  return { hour, minute, zone };
}

function parseFixedOffset(zone) {
  if (typeof zone !== 'string') return null;
  const normalized = zone.trim().toUpperCase();
  if (normalized === 'UTC') return 0;
  const parts = /^UTC([+−-])(\d{1,2})(?::(\d{2}))?$/.exec(normalized);
  if (!parts) return null;

  const [, sign, hourText, minuteText = '0'] = parts;
  const hours = Number(hourText);
  const minutes = Number(minuteText);
  if (hours > 23 || minutes > 59) return null;
  return (sign === '+' ? 1 : -1) * (hours * 60 + minutes);
}

function parseZone(zone) {
  const offset = parseFixedOffset(zone);
  if (offset !== null) return offset;
  // Intl also accepts bare offsets in some runtimes. Require a named zone here.
  if (typeof zone !== 'string' || !/^[a-z]/i.test(zone.trim())) return null;
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: zone.trim(),
      calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
      era: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  } catch {
    return null;
  }
}

function sameZone(first, second) {
  if (typeof first === 'number' || typeof second === 'number') return first === second;
  return first.resolvedOptions().timeZone === second.resolvedOptions().timeZone;
}

function localClockAsUtc(formatter, instant) {
  const { era, year, month, day, hour, minute, second } = Object.fromEntries(
    formatter.formatToParts(instant).map(({ type, value }) => [type, value])
  );
  const clock = new Date(0);
  clock.setUTCFullYear(era === 'BC' ? 1 - Number(year) : Number(year), Number(month) - 1, Number(day));
  clock.setUTCHours(Number(hour), Number(minute), Number(second), 0);
  return clock.getTime();
}

function resolveRegionUtc(localClock, formatter, explicitOffset) {
  if (explicitOffset !== null) {
    const candidate = localClock - explicitOffset * minuteMs;
    return localClockAsUtc(formatter, candidate) === localClock ? candidate : null;
  }

  // Look on both sides of nearby transitions for offsets, retaining exact seconds.
  const offsets = new Set();
  for (let hour = -24; hour <= 24; hour++) {
    const sample = localClock + hour * hourMs;
    offsets.add(localClockAsUtc(formatter, sample) - sample);
  }

  let match = null;
  for (const offset of offsets) {
    const candidate = localClock - offset;
    if (localClockAsUtc(formatter, candidate) !== localClock) continue;
    if (match !== null) return null;
    match = candidate;
  }
  return match;
}

function resolveUtc(record) {
  if (!isValidISODate(record.date)) return null;
  const clock = parseClock(record.time);
  if (!clock) return null;

  const zones = [];
  if (clock.zone !== undefined) zones.push(parseZone(clock.zone));
  if (Object.hasOwn(record, 'timeZone')) zones.push(parseZone(record.timeZone));
  if (zones.length === 0 || zones.includes(null)) return null;

  const [first, second = first] = zones;
  const midnight = Date.parse(`${record.date}T00:00:00Z`);
  const localClock = midnight + (clock.hour * 60 + clock.minute) * minuteMs;
  let instant;
  if (typeof first !== typeof second) {
    const [offset, region] = typeof first === 'number' ? [first, second] : [second, first];
    instant = resolveRegionUtc(localClock, region, offset);
  } else {
    if (!sameZone(first, second)) return null;
    instant = typeof first === 'number'
      ? localClock - first * minuteMs
      : resolveRegionUtc(localClock, first, null);
  }

  if (instant === null) return null;
  const iso = new Date(instant).toISOString();
  if (!isValidISODate(iso.slice(0, 10))) return null;
  return `${iso.slice(0, 19).replaceAll(/[-:]/g, '')}Z`;
}

export function resolveMatchKickoff(match) {
  if (!match || typeof match !== 'object') return { status: 'invalid_kickoff' };

  const status = Object.hasOwn(match, 'scheduleStatus') ? match.scheduleStatus : 'scheduled';
  if (status === 'cancelled') return { status: 'cancelled' };
  if (status !== 'scheduled' && status !== 'postponed') return { status: 'invalid_kickoff' };

  const record = status === 'postponed' ? match.confirmedKickoff : match;
  if (record == null) return { status: 'postponed_unconfirmed' };
  const utc = resolveUtc(record);
  return utc === null ? { status: 'invalid_kickoff' } : { status: 'ready', utc };
}
