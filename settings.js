// Settings shared by the popup and the in-page tip. Stored in chrome.storage.local.
// Private sites used by both the shoulder-surf shield and the screen share notice.
// "gmail.com" means exactly that site, "*.okta.com" means okta.com and everything under it. Always https.
const PRIVATE_SITES_DEFAULT = ['gmail.com', 'mail.google.com', '*.okta-emea.com', '*.okta.com'];
const SETTINGS_DEFAULTS = {
  theme: 'system',          // popup look: 'system' | 'dark' | 'light'
  connectionWatch: true,    // banner on login pages and toolbar badge when offline
  smartRepeat: true,        // slim tip after a few visits, "Hide 7 days"
  capsWarning: true,        // warn on login pages when Caps Lock is on while typing a password
  keepTipsOpen: false,      // tips stay until closed instead of closing by themselves
  callCheck: false,         // popup: "Ready for your call?" camera, mic and screen share check
  shoulderShield: false,    // blur login pages after a set time without mouse or keys
  privateSites: [...PRIVATE_SITES_DEFAULT], // used by the shield and the screen share note; edit in Settings
  shieldSeconds: 30,        // how long before the shield blurs: 10, 15, 30, 60, 120 or 300
  shareNotice: false,       // FYI notice when you share your screen or a window on a call site
  copyWarn: false,          // warn when a page copies a command to the clipboard (needs access to all sites)
  copyWarnLevel: 'all',     // 'auto' = only when a page copies by itself, 'note' = also a quiet note on Copy buttons, 'all' = every command, even by hand
  copyTrusted: [],          // sites where Copy buttons and your own copies do not warn
  hidePrivateTabs: false,   // while sharing: background private-site tabs show "Private" with no icon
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

async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ settings: next });
  return next;
}

const shieldValid = (v) => /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v);
const shieldPattern = (v) => `https://${v}/*`;
const shareMatch = (entry, host) => (entry.startsWith('*.') ? host === entry.slice(2) || host.endsWith(entry.slice(1)) : host === entry);

// "Ready for your call?" sites. The list lives in chrome.storage.local as callSiteList: [{ d: domain, n: name }].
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
// "watch" = a site where you share your screen (callSiteList). "private" = a site to keep private (settings.privateSites).
const watchOrigins = (d) => [`https://${d}/*`, `https://*.${d}/*`];
async function siteState(host) {
  const calls = await loadList();
  const priv = (await getSettings()).privateSites || [];
  return {
    watch: calls.some(({ d }) => host === d || host.endsWith('.' + d)),
    watchExact: calls.some(({ d }) => d === host),
    priv: priv.some((e) => shieldValid(e) && shareMatch(e, host)),
    privExact: priv.includes(host),
  };
}
async function commitSite(kind, host) {
  if (kind === 'watch') {
    const list = await loadList();
    if (!list.some(({ d }) => d === host)) await chrome.storage.local.set({ callSiteList: [...list, { d: host, n: host }] });
    await saveSettings({ shareNotice: true });
  } else {
    const priv = (await getSettings()).privateSites || [];
    if (!priv.includes(host)) await saveSettings({ privateSites: [...priv, host] });
  }
}
async function uncommitSite(kind, host) {
  if (kind === 'watch') await chrome.storage.local.set({ callSiteList: (await loadList()).filter(({ d }) => d !== host) });
  else await saveSettings({ privateSites: ((await getSettings()).privateSites || []).filter((e) => e !== host) });
}
