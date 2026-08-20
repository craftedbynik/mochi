// Runs in the page's MAIN world. SPA routers call history.pushState/replaceState,
// which fires no event — wrap both and re-broadcast as a DOM event the isolated
// content script can hear. popstate is covered by the content script itself.
(() => {
  if (window.__stickyNotesHistoryPatched) return;
  window.__stickyNotesHistoryPatched = true;
  const announce = () => window.dispatchEvent(new CustomEvent('sticky-notes:navigation'));
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      announce();
      return result;
    };
  }
})();
