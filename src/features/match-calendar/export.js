const encoder = new TextEncoder();
const CRLF = '\r\n';

function escapeCalendarText(text) {
  return text
    .replaceAll('\\', '\\\\')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
    .replace(/\r\n|\r|\n/g, '\\n');
}

function foldCalendarLine(line) {
  let folded = '';
  let lineBytes = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (lineBytes + bytes > 75) {
      folded += CRLF + ' ';
      lineBytes = 1;
    }
    folded += character;
    lineBytes += bytes;
  }
  return folded;
}

// 开球时间来自赛程判定，名称和说明由详情页按当前语言提供。
export function createMatchCalendarFile({
  matchId, kickoffUtc, homeName, awayName, venue, venueTbd, snapshotDescription,
}) {
  if (!Number.isSafeInteger(matchId) || matchId < 1) throw new TypeError('Invalid match ID');
  if (typeof kickoffUtc !== 'string' || !/^\d{8}T\d{6}Z$/.test(kickoffUtc)) {
    throw new TypeError('Invalid kickoff UTC');
  }

  const stamp = new Date().toISOString().slice(0, 19).replaceAll(/[-:]/g, '') + 'Z';
  const location = venue?.trim() ? venue : venueTbd;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WorldCup2026//Match Calendar//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:worldcup-2026-match-' + matchId + '@worldcup2026',
    'DTSTAMP:' + stamp,
    'DTSTART:' + kickoffUtc,
    'SUMMARY:' + escapeCalendarText(homeName + ' vs ' + awayName),
    'LOCATION:' + escapeCalendarText(location),
    'DESCRIPTION:' + escapeCalendarText(snapshotDescription),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return {
    filename: 'worldcup-2026-match-' + matchId + '.ics',
    blob: new Blob([lines.map(foldCalendarLine).join(CRLF) + CRLF], {
      type: 'text/calendar;charset=utf-8',
    }),
  };
}

export function downloadMatchCalendarFile({ filename, blob }) {
  const url = URL.createObjectURL(blob);
  let anchor;
  try {
    anchor = document.createElement('a');
    anchor.hidden = true;
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  } finally {
    anchor?.remove();
  }

  // 给浏览器留出读取下载地址的时间。
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
