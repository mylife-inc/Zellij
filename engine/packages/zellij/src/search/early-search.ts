/**
 * A visible search button can be used before the React runtime arrives.
 * Keep a single pending request (never keystrokes, page content or DOM nodes)
 * until SearchModal installs its listeners. Nothing is persisted across pages.
 * This runs before the navigation in both HTTP and file exports.
 */
export const earlySearchScript = `
(function(){
  var pending = false;
  function click(event) {
    pending = event.target instanceof Element && !!event.target.closest('[data-zellij-search-trigger]');
  }
  function key(event) {
    if (event.key === 'Escape' || event.key === 'Tab') pending = false;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!event.repeat) pending = !pending;
    }
  }
  document.addEventListener('click', click);
  document.addEventListener('keydown', key);
  window.__zellijTakeSearchRequest = function(){
    document.removeEventListener('click', click);
    document.removeEventListener('keydown', key);
    delete window.__zellijTakeSearchRequest;
    return pending;
  };
})();
`.trim();

export function takeSearchRequest(): boolean {
  const host = window as Window & { __zellijTakeSearchRequest?: () => boolean };
  return host.__zellijTakeSearchRequest?.() ?? false;
}
