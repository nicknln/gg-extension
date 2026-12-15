// Settings shared by the popup and the in-page tip. Stored in chrome.storage.local.
// Private sites used by both the shoulder-surf shield and the screen share notice.
// "gmail.com" means exactly that site, "*.okta.com" means okta.com and everything under it. Always https.
const PRIVATE_SITES_DEFAULT = [
  'gmail.com', 'mail.google.com',
  'ggauth.okta-emea.com', 'ggauth.oktapreview.com', 'virginmediao2.okta.com',
  'ggauth-admin.okta-emea.com', 'ggauth-admin.oktapreview.com', 'virginmediao2-admin.okta.com',
];
// Okta's own sign-in domains (production, EMEA, preview). On these, only approved sign-in pages may take a password.
const OKTA_DOMAINS = ['okta.com', 'okta-emea.com', 'oktapreview.com'];
const oktaPatterns = () => OKTA_DOMAINS.map((d) => `https://*.${d}/*`);
const isOktaHost = (h) => OKTA_DOMAINS.some((d) => h === d || h.endsWith('.' + d));
// Service status feeds: the site you use, and its public status feed (Statuspage-style RSS)
const STATUS_FEEDS_DEFAULT = [{ name: 'GitHub', site: 'github.com', feed: 'https://www.githubstatus.com/history.rss' }];
// Defaults for everyone: every option starts off. Change a value here and ship a new version: it
// reaches every user who has not changed that setting themselves (see applyDefaults below).
const SETTINGS_DEFAULTS = {
  theme: 'system',          // popup look: 'system' | 'dark' | 'light'
  connectionWatch: false,   // banner on login pages and toolbar badge when offline
  capsWarning: false,       // warn on login pages when Caps Lock is on while typing a password
  shoulderShield: false,    // blur login pages after a set time without mouse or keys
  privateSites: [...PRIVATE_SITES_DEFAULT], // sites the blur works on (Blur when I step away); edit in Settings
  shareHideSites: [...PRIVATE_SITES_DEFAULT], // sites hidden and named while you share (Hide other private tabs, Name private tabs)
  shieldLift: 'move',       // what shows the page again: 'move' = any mouse move, key, click or scroll; 'click' = a click, key or touch only
  shieldSeconds: 30,        // how long before the shield blurs: 10, 15, 30, 60, 120 or 300
  shareNotice: false,       // FYI notice when you share your screen or a window on a call site
  copyWarn: false,          // warn when a page copies a command to the clipboard (needs access to all sites)
  copyWarnLevel: 'all',     // 'auto' = only when a page copies by itself, 'note' = also a quiet note on Copy buttons, 'all' = every command, even by hand
  copyTrusted: [],          // sites where Copy buttons and your own copies do not warn
  hidePrivateTabs: false,   // while sharing: background private-site tabs show "Private" with no icon
  clearSite: false,         // right-click menu: clear cookies and cache for this site
  omniBookmarks: false,     // address bar shortcut also lists the company's managed bookmarks
  oktaGuard: true,          // block the password box on Okta sign-in pages that are not approved
  serviceStatus: false,     // tell me when a site I use has an outage, from its public status feed
  statusMode: 'onsite',     // 'onsite' = check while I'm on the site, 'bg' = check in the background while Chrome is open
  statusMinutes: 5,         // how often to check: 1, 5 or 15
  statusCard: true,         // card on the site while an incident is live
  statusNotify: false,      // desktop notification when a new incident starts (background checking only)
  statusFeeds: STATUS_FEEDS_DEFAULT.map((f) => ({ ...f })), // [{ name, site, feed }]; edit in Settings
};

// Defaults as shipped up to v1.114. Only used to read settings saved by those versions: do not edit.
const LEGACY_DEFAULTS = {
  theme: 'system', connectionWatch: true, smartRepeat: true, capsWarning: true, keepTipsOpen: false,
  callCheck: false, shoulderShield: false, privateSites: ['gmail.com', 'mail.google.com', '*.okta-emea.com', '*.okta.com'],
  shieldSeconds: 30, shareNotice: false, copyWarn: false, copyWarnLevel: 'all', copyTrusted: [], hidePrivateTabs: false,
};

async function getSettings() {
  try {
    const { settings } = await chrome.storage.local.get('settings');
    const merged = { ...SETTINGS_DEFAULTS, ...(settings || {}) };
    return merged;
  } catch (e) {
    return { ...SETTINGS_DEFAULTS };
  }
}

// The full set stays in storage so every script can read it as it is. settingsTouched lists the
// settings the user changed. On install and update the rest are reset to SETTINGS_DEFAULTS, so
// changing a default above reaches everyone who has not chosen that setting themselves.
// One save at a time: each reads what the previous one wrote, so quick clicks can't overwrite each other
let saveQueue = Promise.resolve();
function saveSettings(patch) {
  const run = saveQueue.then(() => saveNow(patch));
  saveQueue = run.catch(() => {});
  return run;
}
async function saveNow(patch) {
  const { settings, settingsTouched } = await chrome.storage.local.get(['settings', 'settingsTouched']);
  const touched = new Set(Array.isArray(settingsTouched) ? settingsTouched : []);
  Object.keys(patch).forEach((k) => touched.add(k));
  const next = { ...SETTINGS_DEFAULTS, ...(settings || {}), ...patch };
  await chrome.storage.local.set({ settings: next, settingsTouched: [...touched] });
  return next;
}

// Runs from the popup, Settings and login-page tips, which always load this file fresh. (The background
// worker can keep running an older copy after an update, so it never applies defaults.) Applies once
// per set of defaults.
async function ensureDefaults() {
  try {
    const mark = JSON.stringify(SETTINGS_DEFAULTS);
    const { defaultsApplied } = await chrome.storage.local.get('defaultsApplied');
    if (defaultsApplied === mark) return;
    await applyDefaults();
    await chrome.storage.local.set({ defaultsApplied: mark });
  } catch (e) { /* storage unavailable: defaults still apply through getSettings */ }
}

// Settings page "Reset to default": every option and site list back to the defaults.
function resetSettings() {
  const run = saveQueue.then(async () => {
    await chrome.storage.local.set({ settings: { ...SETTINGS_DEFAULTS }, settingsTouched: [] });
    await chrome.storage.local.remove(['callSiteList', 'statusCache', 'statusHidden']);
    return { ...SETTINGS_DEFAULTS };
  });
  saveQueue = run.catch(() => {});
  return run;
}

async function applyDefaults() {
  chrome.storage.local.remove('visits').catch(() => {}); // tip visit counts from v1.125 and earlier
  chrome.storage.local.remove(['touchId', 'shieldLocked']).catch(() => {}); // Touch ID unlock, v1.150 to v1.151 (removed)
  const { settings, settingsTouched } = await chrome.storage.local.get(['settings', 'settingsTouched']);
  const saved = settings || {};
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Older install (v1.114 or earlier) with no record of what the user changed: anything that differs from
  // the defaults those versions shipped with is the user's choice. Keep this list as it is.
  const touched = Array.isArray(settingsTouched)
    ? settingsTouched
    : Object.keys(saved).filter((k) => k in LEGACY_DEFAULTS && !same(saved[k], LEGACY_DEFAULTS[k]));
  // v1.141: the sharing list is new. Whoever had edited their private list starts both lists the same.
  if (!('shareHideSites' in saved) && touched.includes('privateSites') && Array.isArray(saved.privateSites)) {
    saved.shareHideSites = saved.privateSites.slice();
    touched.push('shareHideSites');
  }
  // Touch ID unlock was removed: whoever chose it gets the stricter of the two left
  if (saved.shieldLift === 'touchid') saved.shieldLift = 'click';
  const next = { ...SETTINGS_DEFAULTS };
  for (const k of touched) if (k in saved && k in SETTINGS_DEFAULTS) next[k] = saved[k];
  if (!same(next, settings) || !Array.isArray(settingsTouched)) {
    await chrome.storage.local.set({ settings: next, settingsTouched: touched });
  }
}

const shieldValid = (v) => /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v);
const shieldPattern = (v) => `https://${v}/*`;
const shareMatch = (entry, host) => (entry.startsWith('*.') ? host === entry.slice(2) || host.endsWith(entry.slice(1)) : host === entry);

// Sites where you share your screen. The list lives in chrome.storage.local as callSiteList: [{ d: domain, n: name }].
const CALL_SITES = [
  ['teams.microsoft.com', 'Microsoft Teams'],
  ['meet.google.com', 'Google Meet'],
  ['zoom.us', 'Zoom'],
  ['webex.com', 'Webex'],
  ['app.slack.com', 'Slack huddles'],
];
const siteOk = (v) => /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v);
// Used for every site list (call sites, shield, share notice): strip https:// and anything after the host.
const cleanSite = (v) => {
  const h = String(v).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '');
  if (!/[^\x00-\x7f]/.test(h)) return h;
  // Internationalised names: store the punycode form Chrome uses, so the match patterns are valid
  const wild = h.startsWith('*.');
  try { return (wild ? '*.' : '') + new URL('https://' + (wild ? h.slice(2) : h)).hostname; } catch (e) { return h; }
};
const defaultList = () => CALL_SITES.map(([d, n]) => ({ d, n }));

async function loadList() {
  try {
    const { callSiteList } = await chrome.storage.local.get('callSiteList');
    if (Array.isArray(callSiteList)) return callSiteList.filter((x) => x && siteOk(x.d)).map((x) => ({ d: x.d, n: x.n || x.d }));
    return defaultList(); // never edited
  } catch (e) { return defaultList(); }
}

// ---- Add or remove the site you are on, from the popup ----
// "watch" = a site where you share your screen (callSiteList). "hide" = a site hidden and named while you share
// (settings.shareHideSites). "blur" = a site the idle blur works on (settings.privateSites).
const watchOrigins = (d) => [`https://${d}/*`, `https://*.${d}/*`];
const listKey = { hide: 'shareHideSites', blur: 'privateSites' };
async function siteState(host) {
  const calls = await loadList();
  const set = await getSettings();
  const inList = (k) => (set[k] || []).some((e) => shieldValid(e) && shareMatch(e, host));
  return {
    watch: calls.some(({ d }) => host === d || host.endsWith('.' + d)),
    watchExact: calls.some(({ d }) => d === host),
    hide: inList('shareHideSites'),
    hideExact: (set.shareHideSites || []).includes(host),
    blur: inList('privateSites'),
    blurExact: (set.privateSites || []).includes(host),
  };
}
async function commitSite(kind, host) {
  if (kind === 'watch') {
    const list = await loadList();
    if (!list.some(({ d }) => d === host)) await chrome.storage.local.set({ callSiteList: [...list, { d: host, n: host }] });
    await saveSettings({ shareNotice: true });
  } else {
    const k = listKey[kind];
    const cur = (await getSettings())[k] || [];
    if (!cur.includes(host)) await saveSettings({ [k]: [...cur, host] });
  }
}
async function uncommitSite(kind, host) {
  if (kind === 'watch') await chrome.storage.local.set({ callSiteList: (await loadList()).filter(({ d }) => d !== host) });
  else {
    const k = listKey[kind];
    await saveSettings({ [k]: ((await getSettings())[k] || []).filter((e) => e !== host) });
  }
}

// A short log of things that went wrong (the last 50), for the Technical details section of the popup.
// Kept in session storage, so it clears when Chrome closes. Never holds page content: only where, and Chrome's message.
async function logProblem(where, e) {
  const msg = String((e && e.message) || e || 'Unknown problem').slice(0, 200);
  try {
    const { ggProblems } = await chrome.storage.session.get('ggProblems');
    const list = Array.isArray(ggProblems) ? ggProblems : [];
    list.unshift({ t: Date.now(), where: String(where).slice(0, 60), msg });
    await chrome.storage.session.set({ ggProblems: list.slice(0, 50) });
  } catch (err) {
    // A content script can't reach session storage: the background writes it instead
    try { chrome.runtime.sendMessage({ type: 'giffgaff-problem', where, msg }).catch(() => {}); } catch (x) { /* extension reloaded */ }
  }
}

// Unregister only the scripts that are registered. Chrome refuses the whole call if any id is unknown,
// which would leave an old registration in place and make the next register fail as a duplicate.
async function unregisterScripts(ids) {
  try {
    const have = new Set((await chrome.scripting.getRegisteredContentScripts()).map((x) => x.id));
    const drop = ids.filter((id) => have.has(id));
    if (drop.length) await chrome.scripting.unregisterContentScripts({ ids: drop });
  } catch (e) { logProblem('Unregister scripts', e); }
}
