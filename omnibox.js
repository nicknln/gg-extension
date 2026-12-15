// Address bar shortcut. Type gg, then a word. "gg vm ..." searches the Virgin Media O2 group.
// Sources: the sign-in sites in TIP_SITES, and (if the person turned it on) the company's managed
// bookmarks. Managed bookmarks are read each time, so a change from IT shows up straight away.

// Friendly names for the TIP_SITES addresses. A host with no name here shows its address.
const OMNI_NAMES = {
  'ggauth.okta-emea.com': 'Okta', 'ggauth.oktapreview.com': 'Okta preview', 'msportal-nginx.prd.gaff.systems': 'MS Portal',
  'auth.eu.portal.klarna.com': 'Klarna portal', 'authn-live.adyen.com': 'Adyen',
  'virginmediao2.okta.com': 'VMO2 Okta', 'login.microsoftonline.com': 'Microsoft 365', 'federation.o2.com': 'O2 federation',
  'login-evwi-saasfaprod1.fa.ocs.oraclecloud.com': 'Oracle sign-in', 'gateway.o2.com': 'O2 gateway',
  'vmo2.rewardgateway.co.uk': 'Reward Gateway', 'sts.virginmedia.co.uk': 'Virgin Media STS',
  'ssl.perquisite.net': 'Reward Centre', 'telefonicaukebsoprod12210.opc.oracleoutsourcing.com': 'O2 EBS',
};
// Hosts in the plain gg group. Every other TIP_SITES host is in the vm group.
const OMNI_GG_HOSTS = new Set(['ggauth.okta-emea.com', 'ggauth.oktapreview.com', 'msportal-nginx.prd.gaff.systems', 'auth.eu.portal.klarna.com', 'authn-live.adyen.com']);
// A managed bookmark is in the vm group when its folder name says so.
const OMNI_VM_FOLDER = /\b(vm|vmo2|virgin|o2)\b/i;

const omniEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const omniHttp = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch (e) { return false; } };
const omniKey = (u) => u.toLowerCase().replace(/\/$/, '');

function omniBuiltIn() {
  const out = [];
  for (const t of TIP_SITES) {
    let h;
    try { h = new URL(t.url).hostname; } catch (e) { continue; }
    out.push({ n: OMNI_NAMES[h] || h, u: 'https://' + h + '/', g: OMNI_GG_HOSTS.has(h) ? 'gg' : 'vm', where: h });
  }
  return out;
}

// Walk a bookmark node. Returns the bookmarks below it, each with its folder path.
function omniWalk(node, path, out) {
  for (const c of node.children || []) {
    if (c.children) omniWalk(c, path.concat(c.title || ''), out);
    else if (c.url && omniHttp(c.url)) out.push({ n: c.title || c.url, u: c.url, g: OMNI_VM_FOLDER.test(path.join(' ')) ? 'vm' : 'gg', where: path.filter(Boolean).join(' / ') || new URL(c.url).hostname });
  }
  return out;
}

// The managed folder only. Never the person's own bookmarks.
async function omniManaged() {
  try {
    if (!chrome.bookmarks) return [];
    const s = await getSettings();
    if (!s.omniBookmarks) return [];
    const out = [];
    for (const root of await chrome.bookmarks.getTree()) {
      for (const top of root.children || []) {
        if (top.folderType === 'managed' || top.unmodifiable === 'managed') omniWalk(top, [], out);
      }
    }
    return out;
  } catch (e) { return []; }
}

// text is what was typed after gg. Returns up to six matches.
async function omniSearch(text) {
  let words = String(text || '').toLowerCase().split(/\s+/).filter(Boolean);
  const vm = words[0] === 'vm';
  if (vm) words = words.slice(1);
  const seen = new Set();
  const all = (await omniManaged()).concat(omniBuiltIn()).filter((x) => {
    const k = omniKey(x.u);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return all
    .filter((x) => (x.g === 'vm') === vm)
    .filter((x) => { const hay = (x.n + ' ' + x.u + ' ' + x.where).toLowerCase(); return words.every((w) => hay.includes(w)); })
    .slice(0, 6);
}

chrome.omnibox.setDefaultSuggestion({ description: 'Type a site name. Start with <match>vm</match> for Virgin Media O2 sites.' });

chrome.omnibox.onInputChanged.addListener(async (text, suggest) => {
  const found = await omniSearch(text);
  suggest(found.map((x) => ({ content: x.u, description: '<match>' + omniEsc(x.n) + '</match> <dim>' + omniEsc(x.where) + '</dim>' })));
});

chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  let url = omniHttp(text) ? text : null;
  if (!url) url = (await omniSearch(text))[0]?.u;
  if (!url) return;
  if (disposition === 'newForegroundTab') chrome.tabs.create({ url });
  else if (disposition === 'newBackgroundTab') chrome.tabs.create({ url, active: false });
  else chrome.tabs.update({ url }).catch(() => chrome.tabs.create({ url }));
});
