importScripts('sites.js', 'settings.js', 'shieldsites.js', 'sharesites.js', 'copysites.js');

// Badge on the toolbar icon for tabs on a listed site. The content script messages us;
// Chrome clears a tab's badge on navigation.
function tick(tabId) {
  chrome.action.setBadgeText({ tabId, text: '\u2713' });
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#98e774' });
  chrome.action.setBadgeTextColor?.({ tabId, color: '#181818' });
  chrome.action.setTitle({ tabId, title: 'giffgaff Assistant: approved site' });
}

function offline(tabId) {
  chrome.action.setBadgeText({ tabId, text: '\u00d7' });
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#ff6b5e' });
  chrome.action.setBadgeTextColor?.({ tabId, color: '#181818' });
  chrome.action.setTitle({ tabId, title: "giffgaff Assistant: you're offline" });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Only our own content scripts, and only from a tab
  if (sender.id !== chrome.runtime.id || sender.tab?.id == null) return;
  const tabId = sender.tab.id;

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
  }
});

