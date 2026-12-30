export const FAVORITES_KEY = 'worldcup2026.matchFavorites';

// 只在读取已知数值字段时解包，持久化和冲突比较仍使用原文。
function storedNumber(value) {
  return JSON.isRawJSON?.(value) ? Number(value.rawJSON) : value;
}

export function decodeFavorites(text) {
  if (text === null) return { version: 1, records: [] };
  try {
    const data = JSON.parse(text, (_, value, context) => {
      if (typeof value !== 'number') return value;
      if (!context && Number.isSafeInteger(value)) return value;
      // 舍入或下溢也可能得到安全整数，须直接比较原文。
      return context.source === String(value) ? value : JSON.rawJSON(context.source);
    });
    if (data && storedNumber(data.version) === 1 && Array.isArray(data.records)) return data;
  } catch {
    // 保留原文，交由用户重试。
  }
  return null;
}

export const validTime = value => Number.isSafeInteger(value) && value >= 0;

export function matchIds(matches) {
  if (!Array.isArray(matches)) return null;
  return new Set(matches.filter(m => m && Number.isSafeInteger(m.id)).map(m => String(m.id)));
}

export function favoriteEntries({ records, duplicateIndexes }, matches, snapshot = false) {
  const ids = matchIds(matches);
  const duplicates = new Set(Array.isArray(duplicateIndexes) ? duplicateIndexes.map(storedNumber) : []);
  const first = new Map();
  const occurrences = new Map();
  const entries = records.map((raw, index) => {
    const value = JSON.stringify(raw);
    const occurrence = occurrences.get(value) ?? 0;
    occurrences.set(value, occurrence + 1);
    const fields = raw ?? {};
    const matchId = typeof fields.matchId === 'string' && fields.matchId.trim() ? fields.matchId : null;
    const time = storedNumber(fields.savedAt);
    const savedAt = validTime(time) ? time : null;
    const duplicate = duplicates.has(index);
    // 快照只暴露独立的普通数据，定位键仍按无损存储值生成。
    const entry = { raw: snapshot ? JSON.parse(value) : raw, index, key: JSON.stringify([raw, occurrence]),
      matchId, savedAt, duplicate, valid: null };
    if (!duplicate && ids && ids.has(matchId) && savedAt !== null) {
      const previous = first.get(matchId);
      if (!previous || savedAt < previous.savedAt) first.set(matchId, entry);
    }
    return entry;
  });
  if (ids) {
    for (const entry of entries) entry.valid = first.get(entry.matchId) === entry;
  }
  return entries;
}

// 仅比较目标和可能混淆的同组条目，其他比赛的更新可安全合并。
export function targetState(entries, target, operation) {
  return JSON.stringify(entries
    .filter(e => target.matchId !== null
      ? e.matchId === target.matchId : JSON.stringify(e.raw) === JSON.stringify(target.raw))
    // 撤销可以跨页面，当前页面能否关联比赛不属于持久记录。
    .map(e => operation === 'undo' ? [e.key, e.duplicate] : [e.key, e.duplicate, e.valid]));
}

// 取消主记录不能让历史重复项在刷新后重新变成收藏。只在必要时附带索引，原值不变。
function fromEntries(collection, entries) {
  const next = { ...collection, records: entries.map(e => e.raw) };
  const indexes = entries.flatMap((e, i) => e.duplicate ? [i] : []);
  if (indexes.length) next.duplicateIndexes = indexes;
  else delete next.duplicateIndexes;
  return next;
}

export function removeEntry(collection, entries, target, matches) {
  const remaining = entries.filter(e => e.key !== target.key);
  const marked = remaining.map(e => target.valid && e.matchId === target.matchId && e.savedAt !== null
    ? { ...e, duplicate: true } : e);
  const next = fromEntries(collection, marked);
  const after = favoriteEntries(next, matches);
  const restore = {
    target, before: after.map(e => e.key), expected: targetState(after, target, 'undo'),
    originalDuplicates: remaining.filter(e => e.matchId === target.matchId).map(e => e.duplicate),
  };
  return { next, restore };
}

export function restoreEntry(collection, entries, { target, before, originalDuplicates }) {
  let sibling = 0;
  const restored = entries.map(e => e.matchId === target.matchId && target.matchId !== null
    ? { ...e, duplicate: originalDuplicates[sibling++] } : e);
  const positions = new Map(entries.map(e => [e.key, e.index]));
  const following = before.slice(target.index).find(key => positions.has(key));
  const previous = before.slice(0, target.index).findLast(key => positions.has(key));
  const index = following ? positions.get(following)
    : previous ? positions.get(previous) + 1 : Math.min(target.index, entries.length);
  restored.splice(index, 0, target);
  return fromEntries(collection, restored);
}
