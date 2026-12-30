import { createBrowserStorage } from '../../browser-storage.js';
import {
  FAVORITES_KEY, decodeFavorites, favoriteEntries, matchIds, validTime,
  targetState, removeEntry, restoreEntry,
} from './state.js';

export function createFavoritesController({
  getStorage, now = () => performance.now(), timestamp = Date.now,
  schedule = setTimeout, cancel = clearTimeout,
} = {}) {
  const storage = createBrowserStorage(getStorage, { reasons: true });
  const listeners = new Set();
  let matches;
  let collection;
  let status = 'loading';
  let reason = null;
  let feedback = null;
  let pending = null;
  let opportunity = null;
  let serial = 0;
  let timer;

  function getSnapshot() {
    const entries = collection && status !== 'read-error'
      ? favoriteEntries(collection, matches, true) : null;
    const undo = opportunity && now() < opportunity.deadline
      ? { token: opportunity.token, deadline: opportunity.deadline } : null;
    return { entries, status, reason, undo, feedback, operation: pending ? pending.operation : null };
  }

  function publish(message = null) {
    feedback = message;
    const snapshot = getSnapshot();
    for (const listener of listeners) listener(snapshot);
    return snapshot;
  }

  function clearUndo() {
    if (opportunity) cancel(timer);
    opportunity = null;
  }

  function startUndo(restore) {
    const token = ++serial;
    const deadline = now() + 5000;
    opportunity = { ...restore, token, deadline };
    function expire() {
      if (!opportunity || opportunity.token !== token) return;
      const remaining = deadline - now();
      if (remaining > 0) {
        timer = schedule(expire, remaining);
        return;
      }
      clearUndo();
      publish(feedback === 'removed' ? null : feedback);
    }
    timer = schedule(expire, 5000);
  }

  function read() {
    const result = storage.read(FAVORITES_KEY);
    const current = result.ok && decodeFavorites(result.value);
    status = current ? 'ready' : 'read-error';
    reason = current ? null : result.reason ?? 'corrupt';
    if (current) collection = current;
    return current;
  }

  function initialize(snapshot) {
    matches = snapshot;
    if (status === 'loading') read();
    return getSnapshot();
  }

  function save(intent, next, restore) {
    const result = storage.write(FAVORITES_KEY, JSON.stringify(next));
    if (!result.ok) {
      status = 'write-error';
      reason = result.reason;
      pending = intent;
      return publish();
    }
    collection = next;
    clearUndo();
    if (restore) startUndo(restore);
    return publish({ add: 'added', remove: 'removed', undo: 'restored' }[intent.operation]);
  }

  function apply(intent) {
    if (!read()) return publish();
    pending = null;
    const entries = favoriteEntries(collection, matches);
    const { operation, target, expected } = intent;
    if (operation === 'add') {
      const current = targetState(entries, target);
      if (!canAdd(target.matchId) || (expected && expected !== current)) {
        return publish('conflict');
      }
      if (entries.some(e => e.valid && e.matchId === target.matchId)) return publish('unchanged');
      const next = { ...collection, records: [...collection.records, target] };
      // 只保留已有记录的重复标记，避免越界的旧索引命中新收藏。
      const duplicates = entries.filter(e => e.duplicate).map(e => e.index);
      if (duplicates.length) next.duplicateIndexes = duplicates;
      else delete next.duplicateIndexes;
      return save({ ...intent, expected: current }, next);
    }
    if (operation === 'undo' && now() >= intent.deadline) {
      clearUndo();
      return publish('expired');
    }
    if (targetState(entries, target, operation) !== expected) {
      if (operation === 'undo') clearUndo();
      return publish('conflict');
    }
    if (operation === 'undo') return save(intent, restoreEntry(collection, entries, intent));
    const current = entries.find(e => e.key === target.key);
    const { next, restore } = removeEntry(collection, entries, current, matches);
    return save(intent, next, restore);
  }

  function canAdd(matchId) {
    const ids = matchIds(matches);
    return ids !== null && ids.has(matchId);
  }

  function add(matchId) {
    if (status !== 'ready') return getSnapshot();
    const savedAt = timestamp();
    if (!canAdd(matchId) || !validTime(savedAt)) return publish('invalid');
    return apply({ operation: 'add', target: { matchId, savedAt } });
  }

  function remove(key) {
    if (status !== 'ready') return getSnapshot();
    const entries = favoriteEntries(collection, matches);
    const target = entries.find(e => e.key === key);
    if (!target || target.valid === null) return publish('invalid');
    return apply({ operation: 'remove', target, expected: targetState(entries, target) });
  }

  function undo(token) {
    if (status !== 'ready') return getSnapshot();
    if (!opportunity || opportunity.token !== token) return publish('expired');
    return apply({ operation: 'undo', ...opportunity });
  }

  function retry() {
    if (pending) return apply(pending);
    if (status !== 'read-error') return getSnapshot();
    read();
    return publish();
  }

  return {
    initialize, getSnapshot, retry, add, remove, undo,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      clearUndo();
      listeners.clear();
    },
  };
}

export const favoritesController = createFavoritesController();
