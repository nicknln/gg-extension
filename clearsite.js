// Right-click "Clear this site". Clears cookies, cache and site storage for the page's own site
// with browsingData and an origins filter, then reloads the tab. Other sites are not touched.
// The menu exists only while the setting is on and Chrome has given the browsingData permission.
// A right-click on our menu gives activeTab for that tab, which is what lets us show the confirm card.

const CLEAR_MENU = { parent: 'gg-clear', all: 'gg-clear-all', cache: 'gg-clear-cache' };
const CLEAR_STORAGE = { cookies: true, cache: true, cacheStorage: true, localStorage: true, indexedDB: true, serviceWorkers: true, fileSystems: true };
const CLEAR_CACHE_ONLY = { cache: true, cacheStorage: true };

async function syncClearMenu() {
  try { await chrome.contextMenus.removeAll(); } catch (e) { /* none yet */ }
  const s = await getSettings();
  let ok = false;
  try { ok = await chrome.permissions.contains({ permissions: ['browsingData'] }); } catch (e) { ok = false; }
  if (!s.clearSite || !ok) return;
  const where = { contexts: ['page', 'frame', 'link', 'image', 'selection'], documentUrlPatterns: ['https://*/*', 'http://*/*'] };
  chrome.contextMenus.create({ id: CLEAR_MENU.parent, title: 'giffgaff Assistant', ...where });
  chrome.contextMenus.create({ id: CLEAR_MENU.all, parentId: CLEAR_MENU.parent, title: 'Clear cookies and cache for this site', ...where });
  chrome.contextMenus.create({ id: CLEAR_MENU.cache, parentId: CLEAR_MENU.parent, title: 'Clear cache only (stay signed in)', ...where });
}

let clearQueue = Promise.resolve();
const queueClearMenu = () => { clearQueue = clearQueue.then(syncClearMenu, syncClearMenu); };

// Show the confirm card in the tab. Resolves true only when the person presses Clear and reload.
async function askToClear(tabId, host) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['overlay-theme.js', 'clearcard.js'] });
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, args: [host], func: (h) => window.__ggClearAsk(h) });
    return r && r.result === true;
  } catch (e) { return false; } // a page we can't show a card on is left alone
}

async function onClearClick(info, tab) {
  if (info.menuItemId !== CLEAR_MENU.all && info.menuItemId !== CLEAR_MENU.cache) return;
  if (!tab || tab.id == null) return;
  let url;
  try { url = new URL(tab.url || info.pageUrl); } catch (e) { return; }
  if (!/^https?:$/.test(url.protocol)) return;
  const all = info.menuItemId === CLEAR_MENU.all;
  if (all && !(await askToClear(tab.id, url.hostname))) return;
  try {
    await chrome.browsingData.remove({ origins: [url.origin] }, all ? CLEAR_STORAGE : CLEAR_CACHE_ONLY);
  } catch (e) { logProblem('Clear this site', e); return; }
  chrome.tabs.reload(tab.id, { bypassCache: true }).catch(() => {});
}
chrome.contextMenus.onClicked.addListener(onClearClick);

chrome.runtime.onInstalled.addListener(queueClearMenu);
chrome.runtime.onStartup.addListener(queueClearMenu);
chrome.permissions.onAdded.addListener(queueClearMenu);
chrome.permissions.onRemoved.addListener(queueClearMenu);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  if (!!(changes.settings.oldValue || {}).clearSite !== !!(changes.settings.newValue || {}).clearSite) queueClearMenu();
});
