// Service status, background side. Every feed is fetched here (pages can't reach other sites), with a cache
// so the popup, the card and the timer never fetch the same feed twice in a row.
// Two ways to check, chosen in Settings:
//   'onsite': only when you open a listed site or the popup, then every few minutes while that site is in front.
//   'bg': also on a timer while Chrome is open, with an optional desktop notification once per incident.
const STATUS_IDS = ['gg-status-card'];
const STATUS_ALARM = 'gg-status';
const STATUS_STALE = 3600 * 1000; // a feed that hasn't answered for this long: show "can't reach", not an old incident

const statusFeedsOf = (s) => (Array.isArray(s.statusFeeds) ? s.statusFeeds : []).filter((f) => f && statusFeedOk(f.feed) && shieldValid(f.site)).slice(0, 20);

async function readStatusFeed(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'follow', signal: ctl.signal });
    if (!r.ok) throw new Error(`The feed answered ${r.status}`);
    const xml = await r.text();
    if (!isStatusFeed(xml)) throw new Error('That address is not an RSS or Atom feed');
    return parseStatusFeed(xml);
  } catch (e) {
    throw new Error(e && e.name === 'AbortError' ? 'The feed took too long to answer' : (e && e.message) || 'Couldn\u2019t read the feed');
  } finally { clearTimeout(t); }
}

// maxAge: how old a cached answer may be before fetching again
async function statusCheck(maxAge) {
  const s = await getSettings();
  if (!s.serviceStatus) return { s, cache: {} };
  const feeds = statusFeedsOf(s);
  const { statusCache: old } = await chrome.storage.local.get('statusCache');
  const cache = {};
  const now = Date.now();
  for (const f of feeds) {
    const c = (old || {})[f.feed];
    if (c && now - c.t < maxAge) { cache[f.feed] = c; continue; }
    let allowed = false;
    try { allowed = await chrome.permissions.contains({ origins: [statusFeedPattern(f.feed)] }); } catch (e) { /* no */ }
    if (!allowed) { cache[f.feed] = { t: now, error: 'Not allowed yet. Turn Show service outages off and on in Settings.', live: [] }; continue; }
    try { cache[f.feed] = { t: now, ...statusSummary(await readStatusFeed(f.feed), now) }; }
    catch (e) {
      // Keep what we knew for a while, so one failed check doesn't make an incident vanish and come back.
      // After an hour with no answer we no longer know: the incident becomes "last known", not live.
      if (!c || !c.error) logProblem(`Status feed ${f.name || f.site}`, e); // once per failing streak
      const since = (c && c.failSince) || now;
      const was = c ? (c.live && c.live.length ? c.live : c.lastKnown || []) : [];
      cache[f.feed] = now - since >= STATUS_STALE
        ? { t: now, error: e.message, failSince: since, live: [], lastKnown: was, lastDone: c ? c.lastDone : null }
        : { t: now, error: e.message, failSince: since, live: c ? c.live || [] : [], lastDone: c ? c.lastDone : null };
    }
  }
  // Only save when something changed: the cards listen for saves, so an unchanged save would make them ask again
  if (JSON.stringify(cache) !== JSON.stringify(old || {})) await chrome.storage.local.set({ statusCache: cache });
  await statusAfter(s, feeds, cache);
  return { s, cache };
}
// One check at a time; anyone asking while it runs gets the same answer
let statusRun = null;
function statusCheckOnce(maxAge) {
  if (!statusRun) statusRun = statusCheck(maxAge).finally(() => { statusRun = null; });
  return statusRun;
}

// Toolbar badge, and one notification per incident (remembered, so a restart doesn't notify twice)
async function statusAfter(s, feeds, cache) {
  const live = feeds.flatMap((f) => ((cache[f.feed] || {}).live || []).map((i) => ({ f, i })));
  try {
    // The toolbar-wide ! only when checking in the background. "Only when I'm on the site" knows nothing
    // once you leave, so its ! goes on that site's tabs only (statusTabBadge).
    if (live.length && s.statusMode === 'bg') {
      await setMark('warn');
      await chrome.action.setTitle({ title: `giffgaff Assistant: ${[...new Set(live.map((x) => x.f.name))].join(', ')} ${live.length === 1 ? 'has an incident' : 'have incidents'}` });
    } else {
      await setMark(null);
      await chrome.action.setTitle({ title: 'giffgaff Assistant' });
    }
  } catch (e) { /* ignore */ }
  if (s.statusMode !== 'bg' || !s.statusNotify || !live.length) return;
  let can = false;
  try { can = await chrome.permissions.contains({ permissions: ['notifications'] }); } catch (e) { /* no */ }
  if (!can) return;
  const { statusNotified } = await chrome.storage.local.get('statusNotified');
  const told = Array.isArray(statusNotified) ? statusNotified : [];
  const fresh = live.filter(({ i }) => !told.includes(i.id));
  if (!fresh.length) return;
  for (const { f, i } of fresh) {
    try {
      chrome.notifications.create('gg-status|' + i.link, {
        type: 'basic', iconUrl: 'icons/icon128.png', priority: 0,
        title: `${f.name} is having problems`,
        message: `${i.title}${i.label ? ' · ' + i.label : ''}`.slice(0, 200),
        contextMessage: 'giffgaff Assistant · Service status',
      });
    } catch (e) { /* ignore */ }
  }
  await chrome.storage.local.set({ statusNotified: [...fresh.map(({ i }) => i.id), ...told].slice(0, 200) });
}

// Card script on the listed sites, and the background timer
async function syncStatus() {
  await unregisterScripts(STATUS_IDS);
  try { await chrome.alarms.clear(STATUS_ALARM); } catch (e) { /* ignore */ }
  const s = await getSettings();
  if (!s.serviceStatus) {
    try { await setMark(null); await chrome.action.setTitle({ title: 'giffgaff Assistant' }); } catch (e) { /* ignore */ }
    return;
  }
  const matches = [];
  for (const f of statusFeedsOf(s)) {
    for (const p of statusSitePatterns(f.site)) {
      try { if (await chrome.permissions.contains({ origins: [p] })) matches.push(p); } catch (e) { /* skip */ }
    }
  }
  if (matches.length) {
    try {
      await chrome.scripting.registerContentScripts([{ id: STATUS_IDS[0], matches: [...new Set(matches)], js: ['overlay-theme.js', 'statuscard.js'], runAt: 'document_idle', persistAcrossSessions: true }]);
    } catch (e) { logProblem('Service status script', e); }
  }
  if (s.statusMode !== 'bg') {
    // Switching to "only when I'm on the site": the toolbar-wide ! from background checks no longer applies
    try { await setMark(null); await chrome.action.setTitle({ title: 'giffgaff Assistant' }); } catch (e) { /* ignore */ }
  }
  if (s.statusMode === 'bg') {
    const mins = [1, 5, 15].includes(s.statusMinutes) ? s.statusMinutes : 5;
    try { await chrome.alarms.create(STATUS_ALARM, { periodInMinutes: mins, delayInMinutes: 0.1 }); } catch (e) { /* ignore */ }
  }
}

let statusQueue = Promise.resolve();
const queueStatus = () => { statusQueue = statusQueue.then(syncStatus, syncStatus); };
chrome.runtime.onInstalled.addListener(queueStatus);
chrome.runtime.onStartup.addListener(queueStatus);
chrome.permissions.onAdded.addListener(queueStatus);
chrome.permissions.onRemoved.addListener(queueStatus);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  const a = changes.settings.oldValue || {}, b = changes.settings.newValue || {};
  const keys = ['serviceStatus', 'statusMode', 'statusMinutes', 'statusFeeds'];
  if (keys.some((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))) queueStatus();
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name !== STATUS_ALARM) return;
  getSettings().then((s) => statusCheckOnce(((s.statusMinutes || 5) * 60 - 20) * 1000)).catch(() => {});
});
chrome.notifications?.onClicked?.addListener((id) => {
  if (!id.startsWith('gg-status|')) return;
  const url = statusLink(id.slice('gg-status|'.length));
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

const statusView = (s, cache, host) => statusFeedsOf(s).map((f) => {
  const c = cache[f.feed] || {};
  return { name: f.name, site: f.site, here: !!host && statusSiteMatch(f.site, host), t: c.t || 0, error: c.error || '', failSince: c.failSince || 0, stale: !!c.lastKnown, lastKnown: c.lastKnown || [], live: c.live || [], lastDone: c.lastDone || null };
});

// "Only when I'm on the site": a ! on this tab while its site has a live incident. Chrome drops it when the
// tab moves to another page; while you stay, the card asks again every few minutes and this keeps it right.
function statusTabBadge(s, tabId, feeds) {
  if (s.statusMode === 'bg' || tabId == null) return;
  const live = feeds.flatMap((f) => f.live.map(() => f.name));
  try {
    if (live.length) {
      setMark('warn', tabId);
      chrome.action.setTitle({ tabId, title: `giffgaff Assistant: ${[...new Set(live)].join(', ')} ${live.length === 1 ? 'has an incident' : 'have incidents'}` });
    } else {
      setMark(null, tabId);
      chrome.action.setTitle({ tabId, title: null });
    }
  } catch (e) { /* tab gone */ }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== 'string' || !msg.type.startsWith('gg-status-')) return;
  // Our own pages (popup, Settings) by their address, even when opened in a tab; anything else with a tab is a web page
  const fromExtension = typeof sender.url === 'string' && sender.url.startsWith(chrome.runtime.getURL(''));
  const fromPage = !fromExtension && sender.tab?.id != null;

  // The card on a listed site: just arrived (check if older than a minute) or still open (check on the timer)
  if (msg.type === 'gg-status-site' && fromPage) {
    let host = '';
    try { host = new URL(sender.url || sender.tab.url).hostname; } catch (e) { /* ignore */ }
    getSettings().then((s) => statusCheckOnce(msg.arrive ? 60000 : ((s.statusMinutes || 5) * 60 - 20) * 1000))
      .then(async ({ s, cache }) => {
        const { statusHidden } = await chrome.storage.local.get('statusHidden');
        const mine = statusView(s, cache, host).filter((v) => v.here);
        statusTabBadge(s, sender.tab.id, mine);
        sendResponse({ on: !!s.serviceStatus, card: !!s.statusCard, feeds: mine, hidden: Array.isArray(statusHidden) ? statusHidden : [] });
      }, () => sendResponse({ on: false }));
    return true;
  }
  // The popup: everything, checked if older than a minute
  if (msg.type === 'gg-status-popup' && fromExtension) {
    statusCheckOnce(60000).then(({ s, cache }) => sendResponse({ on: !!s.serviceStatus, feeds: statusView(s, cache, String(msg.host || '')) }), () => sendResponse({ on: false }));
    return true;
  }
  // Settings: try one feed now, without the cache
  if (msg.type === 'gg-status-test' && fromExtension) {
    (async () => {
      if (!statusFeedOk(msg.feed)) return { ok: false, error: 'Use a full https:// address' };
      if (!(await chrome.permissions.contains({ origins: [statusFeedPattern(msg.feed)] }))) return { ok: false, error: 'Chrome has not allowed this address yet' };
      const items = await readStatusFeed(msg.feed);
      const sum = statusSummary(items, Date.now());
      return { ok: true, count: items.length, live: sum.live.map((i) => `${i.title} (${i.label})`), lastDone: sum.lastDone };
    })().then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
});
