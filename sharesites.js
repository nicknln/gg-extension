// Share notice, background side.
// 1) Registers sharehook.js (page world) and sharenotice.js on the call sites, once Chrome has granted access.
// 2) Answers the notice script: which other tabs are on the private-site list. Only host names go back.
// 3) While a share runs, and if "Hide other private tabs" is on, background private-site tabs show "Private" with no icon.
const SHARE_IDS = ['gg-share-main', 'gg-share-iso'];

async function syncShare() {
  try { await chrome.scripting.unregisterContentScripts({ ids: SHARE_IDS }); } catch (e) { /* none registered */ }
  const s = await getSettings();
  if (!s.shareNotice) return;
  try { if (!(await chrome.permissions.contains({ permissions: ['tabs'] }))) return; } catch (e) { return; }
  const matches = [];
  for (const { d } of await loadList()) {
    for (const p of watchOrigins(d)) {
      try { if (await chrome.permissions.contains({ origins: [p] })) matches.push(p); } catch (e) { /* skip */ }
    }
  }
  if (!matches.length) return;
  try {
    await chrome.scripting.registerContentScripts([
      { id: SHARE_IDS[0], matches, js: ['sharehook.js'], world: 'MAIN', runAt: 'document_start', persistAcrossSessions: true },
      { id: SHARE_IDS[1], matches, js: ['overlay-theme.js', 'sharenotice.js'], runAt: 'document_idle', persistAcrossSessions: true },
    ]);
  } catch (e) { /* ignore */ }
}

let shareQueue = Promise.resolve();
const queueShare = () => { shareQueue = shareQueue.then(syncShare, syncShare); };
chrome.runtime.onInstalled.addListener(queueShare);
chrome.runtime.onStartup.addListener(queueShare);
chrome.permissions.onAdded.addListener(queueShare);
chrome.permissions.onRemoved.addListener(queueShare);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.callSiteList) return queueShare();
  if (!changes.settings) return;
  const a = changes.settings.oldValue || {};
  const b = changes.settings.newValue || {};
  if (!!a.shareNotice !== !!b.shareNotice) queueShare();
});

async function shareCheck(sender) {
  const s = await getSettings();
  if (!s.shareNotice) return { ok: false };
  if (!(await chrome.permissions.contains({ permissions: ['tabs'] }))) return { ok: false };
  let host = '';
  try { host = new URL(sender.tab.url || '').hostname; } catch (e) { return { ok: false }; }
  const onCallSite = (await loadList()).some(({ d }) => host === d || host.endsWith('.' + d));
  if (!onCallSite) return { ok: false };
  const entries = (s.privateSites || []).filter(shieldValid);
  const seen = new Set();
  for (const t of await chrome.tabs.query({})) {
    if (t.id === sender.tab.id || !t.url || !t.url.startsWith('https://')) continue;
    let h = '';
    try { h = new URL(t.url).hostname; } catch (e) { continue; }
    if (entries.some((e) => shareMatch(e, h))) seen.add(h);
  }
  const all = [...seen];
  if (s.hidePrivateTabs) startHiding(sender.tab.id);
  // The names stay out of the page, which the audience can see. The popup shows them to you.
  try { await chrome.storage.session.set({ ggShareNames: { hosts: all.slice(0, 8), more: Math.max(0, all.length - 8), t: Date.now() } }); } catch (e) { /* ignore */ }
  return { ok: true, count: all.length };
}

// ---- Hide other private tabs while sharing ----
// These two run inside the private tab. They only change the tab's title and icon, and put them back.
function ggHideTab() {
  const g = (window.__ggHide = window.__ggHide || {});
  if (g.on) return;
  g.on = true;
  g.title = document.title;
  g.links = [...document.querySelectorAll('link[rel~="icon"]')];
  g.links.forEach((l) => l.remove());
  const mk = () => {
    const l = document.createElement('link');
    l.rel = 'icon';
    l.id = 'gg-private-icon';
    l.href = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#9a9a9a"/></svg>');
    document.head.append(l);
  };
  mk();
  document.title = 'Private';
  g.obs = new MutationObserver(() => {
    if (document.title !== 'Private') { g.title = document.title; document.title = 'Private'; }
    for (const l of document.querySelectorAll('link[rel~="icon"]')) if (l.id !== 'gg-private-icon') { g.links.push(l); l.remove(); }
    if (!document.getElementById('gg-private-icon')) mk();
  });
  g.obs.observe(document.head, { childList: true, subtree: true, characterData: true });
}
function ggShowTab() {
  const g = window.__ggHide;
  if (!g || !g.on) return;
  g.on = false;
  g.obs.disconnect();
  const mine = document.getElementById('gg-private-icon');
  if (mine) mine.remove();
  g.links.forEach((l) => document.head.append(l));
  document.title = g.title;
}

const HIDE_MAX_MS = 12 * 3600 * 1000;
async function hideTabs(hide) {
  const s = await getSettings();
  const entries = (s.privateSites || []).filter(shieldValid);
  const st = (await chrome.storage.session.get('ggShare')).ggShare;
  for (const t of await chrome.tabs.query({})) {
    if (!t.url || !t.url.startsWith('https://') || (st && t.id === st.tabId)) continue;
    let h = '';
    try { h = new URL(t.url).hostname; } catch (e) { continue; }
    if (!entries.some((e) => shareMatch(e, h))) continue;
    try { await chrome.scripting.executeScript({ target: { tabId: t.id }, func: hide && !t.active ? ggHideTab : ggShowTab }); } catch (e) { /* no access to this tab */ }
  }
}

async function startHiding(tabId) {
  await chrome.storage.session.set({ ggShare: { tabId, t: Date.now() } });
  await hideTabs(true);
}
async function stopHiding(tabId) {
  const st = (await chrome.storage.session.get('ggShare')).ggShare;
  if (!st || (tabId != null && st.tabId !== tabId)) return;
  await chrome.storage.session.remove('ggShare');
  await hideTabs(false);
}
async function refreshHiding() {
  const st = (await chrome.storage.session.get('ggShare')).ggShare;
  if (!st) return;
  const s = await getSettings();
  if (!s.hidePrivateTabs || Date.now() - st.t > HIDE_MAX_MS) return stopHiding();
  await hideTabs(true);
}
let hideQueue = Promise.resolve();
const queueHide = () => { hideQueue = hideQueue.then(refreshHiding, refreshHiding); };
chrome.tabs.onActivated.addListener(queueHide);
chrome.tabs.onCreated.addListener(queueHide);
chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'complete') queueHide(); });
chrome.tabs.onRemoved.addListener((id) => { stopHiding(id); });
chrome.runtime.onStartup.addListener(() => { chrome.storage.session.remove('ggShare'); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings && !(changes.settings.newValue || {}).hidePrivateTabs) stopHiding();
});

// The popup can close when Chrome shows its access prompt. It leaves a note; finish the add here once Chrome says yes.
chrome.permissions.onAdded.addListener(async () => {
  try {
    const p = (await chrome.storage.session.get('ggPending')).ggPending;
    if (!p || Date.now() - p.t > 120000) return;
    const origins = p.kind === 'watch' ? watchOrigins(p.host) : [`https://${p.host}/*`];
    if (!(await chrome.permissions.contains({ origins }))) return;
    await chrome.storage.session.remove('ggPending');
    await commitSite(p.kind, p.host);
  } catch (e) { /* ignore */ }
});
