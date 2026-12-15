importScripts('badge.js', 'sites.js', 'settings.js', 'shieldsites.js', 'sharesites.js', 'copysites.js', 'oktasites.js', 'statusfeed.js', 'statussites.js', 'omnibox.js', 'clearsite.js', 'syncsettings.js');

// Okta pages that get a login tip are approved for the Okta guard too (oktalist.js reads this list)
chrome.storage.local.set({ oktaTipHosts: [...new Set(TIP_SITES.map((t) => { try { return new URL(t.url).hostname; } catch (e) { return ''; } }).filter(isOktaHost))] }).catch(() => {});

// Mark on the toolbar icon for tabs on a listed site (badge.js draws it). The content script messages us.
function tick(tabId) {
  setMark('ok', tabId);
  chrome.action.setTitle({ tabId, title: 'giffgaff Assistant: approved site' });
}

// One meaning per mark: \u2713 green = approved sign-in page, ! orange = heads-up, \u00d7 red = blocked here
function offline(tabId) {
  setMark('warn', tabId);
  chrome.action.setTitle({ tabId, title: "giffgaff Assistant: you're offline" });
}

function blocked(tabId) {
  setMark('bad', tabId);
  chrome.action.setTitle({ tabId, title: 'giffgaff Assistant: sign-in page blocked' });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Only our own content scripts, and only from a tab
  if (sender.id !== chrome.runtime.id || sender.tab?.id == null) return;
  const tabId = sender.tab.id;

  // A content script hit a problem (it can't write session storage itself)
  if (msg?.type === 'giffgaff-problem') {
    logProblem(String(msg.where || 'Page script').slice(0, 60), String(msg.msg || ''));
    return;
  }

  // A card is about to show on this page: add the card font to that frame only (cardfont.css, about 50 KB).
  if (msg?.type === 'giffgaff-font') {
    chrome.scripting.insertCSS({ target: { tabId, frameIds: [sender.frameId || 0] }, files: ['cardfont.css'] }).catch((e) => logProblem('Card font', e));
    return;
  }

  if (msg?.type === 'giffgaff-leave') {
    // Leave a risky page: close the tab, or go to the new tab page when it is the only one in the window
    const close = () => chrome.tabs.query({ windowId: sender.tab.windowId }).then((tabs) => {
      if (tabs.length > 1) chrome.tabs.remove(tabId);
      else chrome.tabs.update(tabId, { url: 'chrome://newtab/' });
    }).catch(() => {});
    // A page that copied by itself is closed. If you pressed Copy yourself, go back one page first.
    if (msg.back) chrome.tabs.goBack(tabId).catch(close);
    else close();
    return;
  }

  if (msg?.type === 'giffgaff-share-end') {
    chrome.storage.session.remove('ggShareNames').catch(() => {});
    stopHiding(tabId);
    return;
  }

  if (msg?.type === 'giffgaff-share-check') {
    shareCheck(sender).then(sendResponse, () => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === 'giffgaff-site-match') {
    tick(tabId);
  } else if (msg?.type === 'giffgaff-connection') {
    if (msg.online) tick(tabId);
    else offline(tabId);
  } else if (msg?.type === 'giffgaff-okta-blocked') {
    if (msg.blocked) blocked(tabId);
    // Back to the plain icon on this tab
    else if (sender.tab) { setMark(null, tabId); chrome.action.setTitle({ tabId, title: null }).catch(() => {}); }
  }
});

