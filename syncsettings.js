// Settings follow you to other computers where you're signed in to Chrome with sync on. The working copy stays
// in chrome.storage.local (every part of the extension reads it from there); this file copies it to
// chrome.storage.sync after a change, and copies a newer one back from sync. Permissions are not synced:
// each computer still asks Chrome for its own access, and a feature without access stays inactive there.
const SYNC_KEYS = { settings: 'ggSettings', settingsTouched: 'ggTouched', callSiteList: 'ggCallSites' };
let syncLast = ''; // the payload we last wrote or applied, so our own writes don't bounce back
let syncTimer = null;

const syncPayload = (local) => JSON.stringify(Object.keys(SYNC_KEYS).map((k) => local[k] ?? null));

async function syncPush() {
  syncTimer = null;
  try {
    const local = await chrome.storage.local.get(Object.keys(SYNC_KEYS));
    const p = syncPayload(local);
    if (p === syncLast) return;
    const out = { ggAt: Date.now() };
    for (const [k, sk] of Object.entries(SYNC_KEYS)) if (local[k] !== undefined) out[sk] = local[k];
    // Chrome allows 8 KB per synced item
    for (const [k, v] of Object.entries(out)) if (JSON.stringify(v).length > chrome.storage.sync.QUOTA_BYTES_PER_ITEM - 100) throw new Error(`${k} is too big to sync`);
    await chrome.storage.sync.set(out);
    await chrome.storage.local.set({ ggSyncAt: out.ggAt });
    syncLast = p;
  } catch (e) { logProblem('Settings sync', e); }
}

// Copy from sync when it is newer than what this computer last wrote or applied
async function syncPull() {
  try {
    const remote = await chrome.storage.sync.get(['ggAt', ...Object.values(SYNC_KEYS)]);
    if (!remote.ggAt) { syncPush(); return; } // nothing synced yet: this computer starts it
    const { ggSyncAt } = await chrome.storage.local.get('ggSyncAt');
    if (ggSyncAt && ggSyncAt >= remote.ggAt) return;
    const next = { ggSyncAt: remote.ggAt };
    for (const [k, sk] of Object.entries(SYNC_KEYS)) if (remote[sk] !== undefined) next[k] = remote[sk];
    syncLast = syncPayload(next);
    await chrome.storage.local.set(next);
  } catch (e) { logProblem('Settings sync', e); }
}

chrome.runtime.onInstalled.addListener(syncPull);
chrome.runtime.onStartup.addListener(syncPull);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.ggAt) { syncPull(); return; } // changed on another computer
  if (area !== 'local' || !Object.keys(SYNC_KEYS).some((k) => changes[k])) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncPush, 2000); // a burst of quick changes is one write (sync allows about 2 a second)
});
