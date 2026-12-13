// Copied-command warning, background side. Registers copyhook.js (page world) and copywarn.js on every https
// site, but only once the user has turned the warning on and Chrome has been told it may run on all sites.
const COPY_IDS = ['gg-copy-main', 'gg-copy-iso'];

async function syncCopy() {
  try { await chrome.scripting.unregisterContentScripts({ ids: COPY_IDS }); } catch (e) { /* none registered */ }
  const s = await getSettings();
  if (!s.copyWarn) return;
  try { if (!(await chrome.permissions.contains({ origins: ['https://*/*'] }))) return; } catch (e) { return; }
  try {
    await chrome.scripting.registerContentScripts([
      { id: COPY_IDS[0], matches: ['https://*/*'], js: ['copyhook.js'], world: 'MAIN', allFrames: true, matchOriginAsFallback: true, runAt: 'document_start', persistAcrossSessions: true },
      { id: COPY_IDS[1], matches: ['https://*/*'], js: ['overlay-theme.js', 'copywarn.js'], allFrames: true, matchOriginAsFallback: true, runAt: 'document_start', persistAcrossSessions: true },
    ]);
  } catch (e) { /* ignore */ }
}

let copyQueue = Promise.resolve();
const queueCopy = () => { copyQueue = copyQueue.then(syncCopy, syncCopy); };
chrome.runtime.onInstalled.addListener(queueCopy);
chrome.runtime.onStartup.addListener(queueCopy);
chrome.permissions.onAdded.addListener(queueCopy);
chrome.permissions.onRemoved.addListener(queueCopy);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  if (!!(changes.settings.oldValue || {}).copyWarn !== !!(changes.settings.newValue || {}).copyWarn) queueCopy();
});
