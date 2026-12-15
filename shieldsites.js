// Registers shield.js on the sites listed in Settings, but only where Chrome has been given access.
// Re-runs whenever the setting, the list or the granted sites change.
async function syncShield() {
  await unregisterScripts(['gg-shield']);
  const s = await getSettings();
  if (!s.shoulderShield) return;
  const matches = [];
  for (const entry of s.privateSites || []) {
    if (!shieldValid(entry)) continue;
    const p = shieldPattern(entry);
    try { if (await chrome.permissions.contains({ origins: [p] })) matches.push(p); } catch (e) { /* skip */ }
  }
  if (!matches.length) return;
  try {
    await chrome.scripting.registerContentScripts([{ id: 'gg-shield', matches, js: ['overlay-theme.js', 'shield.js'], runAt: 'document_idle', persistAcrossSessions: true }]);
  } catch (e) { logProblem('Blur script', e); }
  // Registered scripts only reach pages loaded from now on. Add it to tabs already open on these
  // sites too, so they blur without a reload. shield.js skips a tab where it is already running.
  try {
    const tabs = await chrome.tabs.query({ url: matches });
    for (const t of tabs) {
      if (t.discarded || t.id == null) continue;
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['overlay-theme.js', 'shield.js'] }).catch(() => { /* page not ready or not allowed */ });
    }
  } catch (e) { /* ignore */ }
}

let shieldQueue = Promise.resolve();
const queueShield = () => { shieldQueue = shieldQueue.then(syncShield, syncShield); };

chrome.runtime.onInstalled.addListener(queueShield);
chrome.runtime.onStartup.addListener(queueShield);
chrome.permissions.onAdded.addListener(queueShield);
chrome.permissions.onRemoved.addListener(queueShield);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  const a = changes.settings.oldValue || {};
  const b = changes.settings.newValue || {};
  if (!!a.shoulderShield !== !!b.shoulderShield || JSON.stringify(a.privateSites) !== JSON.stringify(b.privateSites)) queueShield();
});
