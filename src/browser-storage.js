export function createBrowserStorage(getStorage = () => window.localStorage, { reasons = false } = {}) {
  function failure(error) {
    if (!reasons) return { ok: false };
    const name = error == null ? null : error.name;
    if (name === 'SecurityError') return { ok: false, reason: 'denied' };
    if (name === 'QuotaExceededError') return { ok: false, reason: 'quota' };
    return { ok: false, reason: 'unknown' };
  }

  return {
    read(key) {
      try { return { ok: true, value: getStorage().getItem(key) }; }
      catch (error) { return failure(error); }
    },
    write(key, value) {
      try { getStorage().setItem(key, value); return { ok: true }; }
      catch (error) { return failure(error); }
    },
  };
}

export const browserStorage = createBrowserStorage();
