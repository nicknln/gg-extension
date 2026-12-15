// Okta sign-in guard, background side. Registers oktaguard.js on Okta's own domains, but only once the
// user has turned it on and Chrome has been told it may run there.
const OKTA_IDS = ['gg-okta-guard', 'gg-okta-look']; // gg-okta-look is no longer registered; it is cleared here

async function syncOkta() {
  await unregisterScripts(OKTA_IDS);
  const s = await getSettings();
  if (!s.oktaGuard) return;
  try { if (!(await chrome.permissions.contains({ origins: oktaPatterns() }))) return; } catch (e) { return; }
  const js = ['overlay-theme.js', 'oktalist.js', 'oktaguard.js'];
  try {
    await chrome.scripting.registerContentScripts([
      { id: OKTA_IDS[0], matches: oktaPatterns(), js, runAt: 'document_start', persistAcrossSessions: true },
    ]);
  } catch (e) { logProblem('Okta guard script', e); }
}

let oktaQueue = Promise.resolve();
const queueOkta = () => { oktaQueue = oktaQueue.then(syncOkta, syncOkta); };
chrome.runtime.onInstalled.addListener(queueOkta);
chrome.runtime.onStartup.addListener(queueOkta);
chrome.permissions.onAdded.addListener(queueOkta);
chrome.permissions.onRemoved.addListener(queueOkta);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.settings) return;
  const o = changes.settings.oldValue || {}, n = changes.settings.newValue || {};
  if (!!o.oktaGuard !== !!n.oktaGuard) queueOkta();
});
