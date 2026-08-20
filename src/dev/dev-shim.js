// Minimal chrome.storage.local shim so content.js runs in a plain tab.
// Persists to localStorage; fires onChanged like the real API.
(() => {
  window.__STICKY_DEV__ = true;
  const KEY = 'sticky-dev-store';
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* fresh */ }
  const persist = () => localStorage.setItem(KEY, JSON.stringify(store));
  const listeners = new Set();
  const emit = (changes) => listeners.forEach((f) => f(changes, 'local'));

  window.chrome = {
    runtime: { id: 'dev-shim', onMessage: { addListener() {}, removeListener() {} } },
    storage: {
      onChanged: {
        addListener: (f) => listeners.add(f),
        removeListener: (f) => listeners.delete(f),
      },
      local: {
        async get(k) { return k == null ? { ...store } : { [k]: store[k] }; },
        async set(obj) {
          const changes = {};
          for (const [k, v] of Object.entries(obj)) {
            changes[k] = { oldValue: store[k], newValue: v };
            store[k] = v;
          }
          persist();
          emit(changes);
        },
        async remove(k) {
          const changes = { [k]: { oldValue: store[k] } };
          delete store[k];
          persist();
          emit(changes);
        },
      },
    },
  };

})();
