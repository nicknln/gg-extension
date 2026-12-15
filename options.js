const $ = (id) => document.getElementById(id);
const announce = (t) => { $('live').textContent = t; };

const TOGGLES = [
  ['connectionWatch', 'Warn me when I go offline', 'Shows a banner on sign-in pages, and an icon on the toolbar, if your connection drops.'],
  ['capsWarning', 'Warn me about Caps Lock', 'Shows a warning on sign-in pages when Caps Lock is on while you type a password.'],
  ['oktaGuard', 'Block unapproved Okta sign-in pages', "On an Okta sign-in page that isn\u2019t on the approved list, the password box is blocked. Stops your password going to another company\u2019s Okta or a look-alike page."],
  ['copyWarn', 'Warn me before I copy a command', 'Blocks a risky command copied from a web page until you choose, such as a fake CAPTCHA that tells you to press Win + R. Never stores what you copy.'],
  ['clearSite', 'Add \u201cClear this site\u201d to the right-click menu', 'Right-click a page to clear its cookies and cache, then reload it. Fixes sign-in loops and pages stuck on an old version. Other sites are not touched.'],
  ['shareNotice', 'Name private tabs when I share', 'Names private sites open in your other tabs when you share. Never shows page titles.'],
  ['hidePrivateTabs', 'Hide other private tabs while I share', 'Shows \u201cPrivate\u201d with no icon on background private-site tabs until the share ends. The tab you are on is not changed.'],
  ['shoulderShield', 'Blur when I step away', 'Blurs the page after a while without mouse or keys.'],
  ['serviceStatus', 'Show service outages', 'Tells you when a site you use, like GitHub, has an outage. Reads the public status feeds listed below.'],
  ['omniBookmarks', 'Add my company\u2019s bookmarks to the address bar shortcut', 'Type gg in the address bar, then a site name. Also lists the bookmarks your company manages. Start with vm for Virgin Media O2 sites.'],
];

// What each setting needs from Chrome: one short line, and the reason behind "Why?".
const NEEDS = {
  oktaGuard: ['Needs Okta access, given at install', 'Okta pages are where your password goes. Chrome gave access to okta.com, okta-emea.com and oktapreview.com when the extension was installed.'],
  copyWarn: ['Needs access to all sites', 'A fake page can be on any site, so this has to see copies everywhere. The copied text is checked on your computer and never stored or sent.'],
  clearSite: ['Needs permission to clear browsing data', 'Chrome asks once, when you turn this on. It is only used when you choose Clear this site.'],
  shareNotice: ['Needs access to your sharing sites and tab list', 'To notice that you started sharing, it needs the meeting sites you list. To name your other tabs, it needs to see their addresses, never their content.'],
  hidePrivateTabs: ['Also needs access to the sites to hide', 'To show \u201cPrivate\u201d on a tab, it has to reach that site. Only the sites you list.'],
  shoulderShield: ['Needs access to the sites to blur', 'To blur a page, it has to reach that site. Only the sites you list.'],
  serviceStatus: ['Needs access to those sites and feeds', 'To show a card on a site, it has to reach that site; to read its status, it has to reach the status feed.'],
  omniBookmarks: ['Needs access to bookmarks', 'Only the folder your company manages is used. Your own bookmarks are never read.'],
};

// A heading goes above the first setting of each group.
const GROUP_HEADS = { connectionWatch: 'Sign-in', copyWarn: 'Safety', shareNotice: 'Privacy', serviceStatus: 'Status and shortcuts' };

let current = { ...SETTINGS_DEFAULTS };


// ---- Hover previews: the side panel shows what the setting under the pointer (or focus) does ----
let hoverRoot = null;
let hoverKey = null;
function curFor(key) {
  return !!current[key];
}
function showHover(key) {
  const host = $('hover-pv');
  if (!hoverRoot) {
    hoverRoot = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(PV_CSS);
    hoverRoot.adoptedStyleSheets = [sheet];
    const box = document.createElement('div');
    box.className = 'in';
    box.id = 'pv-in';
    hoverRoot.append(box);
  }
  hoverKey = key;
  hoverRoot.getElementById('pv-in').replaceChildren(...new DOMParser().parseFromString(pvHtml(key, curFor(key)), 'text/html').body.childNodes);
  $('default-pv').hidden = true;
  $('hover-wrap').hidden = false;
}
function hideHover() {
  hoverKey = null;
  $('hover-wrap').hidden = true;
  $('default-pv').hidden = false;
}
// "What this does" opens only when you press a setting's Preview button, and stays until you press it
// again, press another, press Close or Escape. Hovering never changes it.
let pvBtn = null;
let pvEl = null;
function closePreview(refocus) {
  const b = pvBtn;
  if (pvEl) ((pvBtn && pvBtn.__hl) || pvEl).classList.remove('pv-sel');
  if (pvBtn) { pvBtn.setAttribute('aria-pressed', 'false'); pvBtn.textContent = 'Preview'; }
  pvBtn = null;
  pvEl = null;
  hideHover();
  if (refocus && b) b.focus();
}
function openPreview(key, el, btn) {
  if (pvBtn === btn) { closePreview(false); return; }
  closePreview(false);
  pvBtn = btn;
  pvEl = el;
  btn.setAttribute('aria-pressed', 'true');
  btn.textContent = 'Showing';
  (btn.__hl || el).classList.add('pv-sel');
  showHover(key);
}
function bindHover(el, key) {
  if (!pvTitle(key)) return; // no preview written for this one
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pv-btn';
  btn.textContent = 'Preview';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-controls', 'hover-wrap');
  btn.setAttribute('aria-label', 'Preview: ' + pvTitle(key));
  btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPreview(key, el, btn); });
  // A button can't sit inside a label, so it sits beside the label in the setting's row
  const row = el.parentNode;
  row.insertBefore(btn, el.nextSibling);
  btn.__hl = row;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && hoverKey) closePreview(true); });
$('pv-close').addEventListener('click', () => closePreview(true));

let nests = {};

// Sub-options shown only while their feature is on (as the site lists are)
const subs = [];
function syncNests() {
  for (const [el, on] of subs) el.hidden = !on();
  const show = { callSites: current.shareNotice, hideSites: current.shareNotice || current.hidePrivateTabs, blurSites: current.shoulderShield, copyTrusted: current.copyWarn, oktaApproved: current.oktaGuard, statusFeeds: current.serviceStatus };
  for (const [k, n] of Object.entries(nests)) n.hidden = !show[k];
}

chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local' || !(ch.settings || ch.callSiteList)) return;
  if (ch.settings && ch.settings.newValue) current = { ...current, ...ch.settings.newValue };
  for (const n of Object.values(nests)) if (n.refresh) n.refresh();
  syncNests();
});

// Approved Okta sign-in pages: read only. Set by IT (policy and the sign-in tips), with each admin console.
function oktaListField() {
  const wrap = document.createElement('div');
  wrap.className = 'set-nest';
  wrap.id = 'nest-oktaApproved';
  const title = document.createElement('div');
  title.className = 'set-nest-title';
  title.id = 'nest-title-oktaApproved';
  title.textContent = 'Approved Okta sign-in pages';
  const hint = document.createElement('div');
  hint.className = 'set-desc';
  hint.textContent = 'Set by IT, including admin consoles. You can\u2019t change this list.';
  const list = document.createElement('div');
  list.className = 'chips';
  list.setAttribute('role', 'list');
  list.setAttribute('aria-labelledby', title.id);
  wrap.refresh = async () => {
    const l = await window.__ggOkta.read();
    const all = [...new Set([...l.it, ...l.tips, ...l.twins])];
    list.textContent = '';
    // Just after install the background may not have written IT's list yet: say so, and redraw when it arrives
    if (!all.length) {
      const wait = document.createElement('span');
      wait.className = 'set-desc';
      wait.textContent = 'Loading IT\u2019s list\u2026';
      list.append(wait);
      return;
    }
    for (const v of all) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.setAttribute('role', 'listitem');
      chip.append(v);
      list.appendChild(chip);
    }
  };
  wrap.append(title, hint, list);
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.oktaTipHosts) wrap.refresh(); });
  try { chrome.storage.managed.onChanged.addListener(() => wrap.refresh()); } catch (e) { /* no managed storage */ }
  wrap.refresh();
  return wrap;
}

// A list of sites shown as removable chips with an Add field and quick-add buttons.
function siteField(spec) {
  const wrap = document.createElement('div');
  wrap.className = 'set-nest';
  wrap.id = 'nest-' + spec.id;
  const title = document.createElement('div');
  title.className = 'set-nest-title';
  title.id = 'nest-title-' + spec.id;
  title.textContent = spec.title;
  const hint = document.createElement('div');
  hint.className = 'set-desc';
  hint.textContent = spec.hint;
  const list = document.createElement('div');
  list.className = 'chips';
  list.setAttribute('role', 'list');
  list.setAttribute('aria-labelledby', title.id);
  const row = document.createElement('div');
  row.className = 'set-addrow';
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'opt-' + spec.id;
  input.placeholder = spec.placeholder || 'Type a site, like zoom.us';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Add a site to: ' + spec.title);
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'opt-btn';
  addBtn.textContent = 'Add';
  row.append(input, addBtn);
  const quick = document.createElement('div');
  quick.className = 'set-quick';
  const status = document.createElement('div');
  status.className = 'set-desc';
  status.setAttribute('role', 'status');
  let items = [];
  const say = (m, bad) => { status.textContent = m || ''; status.classList.toggle('is-bad', !!bad); };
  const change = async (next, okMsg) => {
    const err = await spec.commit(next, items);
    if (err) { say(err, true); return false; }
    items = next;
    draw();
    say(okMsg);
    return true;
  };
  const draw = () => {
    list.textContent = '';
    if (!items.length) {
      const e = document.createElement('span');
      e.className = 'set-desc';
      e.textContent = 'No sites yet.';
      list.appendChild(e);
    }
    for (const v of items) {
      const chip = document.createElement('span');
      chip.className = 'chip' + (v.startsWith('*.') ? ' wild' : '');
      chip.setAttribute('role', 'listitem');
      chip.append(v);
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = '×';
      x.setAttribute('aria-label', 'Remove ' + v);
      x.addEventListener('click', async () => { if (await change(items.filter((y) => y !== v), `Removed ${v}.`)) input.focus(); });
      chip.appendChild(x);
      list.appendChild(chip);
    }
    quick.textContent = '';
    const left = (spec.presets || []).filter((p) => !items.includes(p[1]));
    if (left.length) {
      const q = document.createElement('span');
      q.className = 'set-desc';
      q.textContent = 'Quick add:';
      quick.appendChild(q);
      for (const [n, d] of left) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opt-btn sm';
        b.textContent = '+ ' + n;
        b.addEventListener('click', () => change([...items, d], `Added ${d}.`));
        quick.appendChild(b);
      }
    }
    if (spec.reset) {
      const r = document.createElement('button');
      r.type = 'button';
      r.className = 'opt-btn sm';
      r.textContent = spec.reset[0];
      r.addEventListener('click', () => change(spec.reset[1](), spec.reset[0] === 'Clear all' ? 'The list is empty.' : 'Back to the common sites.'));
      quick.appendChild(r);
    }
  };
  const add = async () => {
    const parts = input.value.split(/[\s,]+/).map(cleanSite).filter(Boolean);
    if (!parts.length) return;
    const bad = parts.find((p) => !spec.valid(p));
    if (bad) { say(`"${bad}" is not a website name.`, true); return; }
    const fresh = [...new Set(parts)].filter((p) => !items.includes(p));
    if (!fresh.length) { say('Already in the list.'); input.value = ''; return; }
    if (await change([...items, ...fresh], fresh.length === 1 ? `Added ${fresh[0]}.` : `Added ${fresh.length} sites.`)) input.value = '';
  };
  addBtn.addEventListener('click', add);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } });
  wrap.refresh = async () => {
    items = await spec.get();
    draw();
  };
  wrap.append(title, hint, list, row, quick, status);
  if (spec.extra) wrap.appendChild(spec.extra);
  wrap.refresh();
  return wrap;
}

// A list of sites for one feature: the sharing list (settings.shareHideSites) or the blur list (settings.privateSites).
// Chrome is asked for access only to sites that were added, and only while the feature that uses the list is on.
function shareListField(spec) {
  return siteField({
    id: spec.id,
    title: spec.title,
    hint: spec.hint,
    valid: shieldValid,
    placeholder: 'Type a site, like zoom.us or *.okta.com',
    presets: [['Gmail', 'mail.google.com'], ['Outlook', 'outlook.office.com']],
    reset: ['Reset to common sites', () => PRIVATE_SITES_DEFAULT.slice()],
    get: async () => current[spec.key] || [],
    commit: async (next, old) => {
      if (next.length > 40) return 'Up to 40 sites.';
      if (spec.active()) {
        const added = next.filter((x) => !old.includes(x) && shieldValid(x)).map(shieldPattern);
        if (added.length) {
          let ok = false;
          try { ok = await chrome.permissions.request({ origins: added }); } catch (e) { ok = false; }
          if (!ok) return 'Chrome access wasn\u2019t given, so the list didn\u2019t change.';
        }
        // Keep access to a site the other list still uses
        const keep = current[spec.other] || [];
        const dropped = old.filter((x) => !next.includes(x) && !keep.includes(x) && shieldValid(x)).map(shieldPattern);
        if (dropped.length) { try { await chrome.permissions.remove({ origins: dropped }); } catch (e) { /* ignore */ } }
      }
      try { current = await saveSettings({ [spec.key]: next }); } catch (e) { logProblem('Settings', e); return 'Couldn\u2019t save. Try again.'; }
      return null;
    },
  });
}

function lookFor() {
  const seen = document.createElement('details');
  seen.className = 'set-seen';
  const sum = document.createElement('summary');
  sum.textContent = 'What the warning looks for';
  const ul = document.createElement('ul');
  for (const [k, ex] of [
    ['PowerShell, including hidden or encoded', 'powershell -w hidden -enc …'],
    ['Download a script, then run it', 'curl https://… | sh'],
    ['Download a file, then run it', 'curl https://… -o a.cmd && a.cmd'],
    ['Fetch a script file', 'curl https://…/install.sh'],
    ['Windows tools often used in attacks', 'mshta, certutil -urlcache, msiexec /i https://…, wmic process call create, pcalua, Start-BitsTransfer'],
    ['Windows network tricks', 'finger user@host | cmd, net use \\\\host@443\\DavWWWRoot'],
    ['Mac and Linux script runners', 'bash <(curl …), eval "$(curl …)", osascript'],
    ['Hidden or decoded text run as a script', 'echo … | base64 -d | bash, xxd -r -p | sh'],
    ['Remote control connections', 'bash -i >& /dev/tcp/…, nc -e, ssh -R'],
    ['Code run on the spot', 'python3 -c "exec(urlopen(…))"'],
    ['Removing safety checks', 'xattr -c app, sudo sh'],
    ['Installing software (every-command level)', 'winget install …, npm install -g …, pip install https://…, brew tap …'],
    ['Hidden text', 'Padding, carets or extra spaces used to hide a command'],
  ]) {
    const li = document.createElement('li');
    li.textContent = k + ': ';
    const c = document.createElement('code');
    c.textContent = ex;
    li.append(c);
    ul.append(li);
  }
  const note = document.createElement('div');
  note.className = 'set-desc';
  note.textContent = 'It matches patterns in the copied text, so it can miss a clever command or flag a safe one. A page that copies by itself is always checked.';
  seen.append(sum, ul, note);
  return seen;
}

// ---- Service status: how to check, and the list of status feeds ----
function statusControls(main) {
  const wrap = document.createElement('div');
  const lv = document.createElement('div');
  lv.className = 'set-sites';
  lv.setAttribute('role', 'radiogroup');
  lv.setAttribute('aria-label', 'When to check');
  const modes = [
    ['onsite', 'Only when I’m on the site', 'Checks when you open the site or the popup, then every few minutes while the site is in front.'],
    ['bg', 'In the background', 'Also checks while Chrome is open, even if the site isn’t. The toolbar icon gets an orange dot during an incident.'],
  ];
  for (const [v, l, d] of modes) {
    const lab = document.createElement('label');
    lab.className = 'set-radio';
    const r = document.createElement('input');
    r.type = 'radio';
    r.name = 'statusMode';
    r.value = v;
    r.checked = current.statusMode === v;
    r.addEventListener('change', async () => {
      try { current = await saveSettings({ statusMode: v }); announce(`Service outages: ${l}`); syncStatusControls(); } catch (e) { /* ignore */ }
    });
    const t = document.createElement('span');
    const tt = document.createElement('span');
    tt.className = 'set-title';
    tt.textContent = l;
    const dd = document.createElement('span');
    dd.className = 'set-desc';
    dd.textContent = d;
    t.append(tt, dd);
    lab.append(r, t);
    lv.append(lab);
  }

  const row = document.createElement('div');
  row.className = 'set-field';
  const lab = document.createElement('label');
  lab.htmlFor = 'opt-statusMinutes';
  lab.textContent = 'Check every';
  const sel = document.createElement('select');
  sel.id = 'opt-statusMinutes';
  for (const [v, l] of [[1, '1 minute'], [5, '5 minutes'], [15, '15 minutes']]) {
    const op = document.createElement('option');
    op.value = String(v);
    op.textContent = l;
    sel.appendChild(op);
  }
  sel.value = String(current.statusMinutes);
  if (sel.value !== String(current.statusMinutes)) sel.value = '5';
  sel.addEventListener('change', async () => {
    try { current = await saveSettings({ statusMinutes: Number(sel.value) }); announce(`Check every ${sel.options[sel.selectedIndex].text}`); } catch (e) { /* ignore */ }
  });
  row.append(lab, sel);

  const sub = (k, title, desc) => {
    const l = document.createElement('label');
    l.className = 'set-toggle set-sub';
    const i = document.createElement('input');
    i.type = 'checkbox';
    i.setAttribute('role', 'switch');
    i.id = 'opt-' + k;
    i.checked = !!current[k];
    const tx = document.createElement('span');
    const a = document.createElement('span');
    a.className = 'set-title';
    a.textContent = title;
    const b = document.createElement('span');
    b.className = 'set-desc';
    b.textContent = desc;
    tx.append(a, b);
    l.append(i, tx);
    return [l, i];
  };
  const [cardL, cardI] = sub('statusCard', 'Card on the site during an incident', 'A small card in the corner of the page, once per incident. "Hide for this incident" removes it.');
  const [noteL, noteI] = sub('statusNotify', 'Desktop notification when an incident starts', 'Background checking only. Once per incident, never for each update.');
  cardI.addEventListener('change', async () => { try { current = await saveSettings({ statusCard: cardI.checked }); announce(`Card ${cardI.checked ? 'on' : 'off'}`); } catch (e) { cardI.checked = !cardI.checked; } });
  noteI.addEventListener('change', async () => {
    if (noteI.checked) {
      let ok = false;
      try { ok = await chrome.permissions.request({ permissions: ['notifications'] }); } catch (e) { ok = false; }
      if (!ok) { noteI.checked = false; announce('Chrome access wasn\u2019t given, so notifications stay off.'); return; }
    }
    try { current = await saveSettings({ statusNotify: noteI.checked }); announce(`Notifications ${noteI.checked ? 'on' : 'off'}`); } catch (e) { noteI.checked = !noteI.checked; }
  });

  function syncStatusControls() {
    const on = main.checked;
    lv.querySelectorAll('input').forEach((x) => { x.disabled = !on; });
    sel.disabled = !on;
    cardI.disabled = !on;
    const bgOn = on && current.statusMode === 'bg';
    noteI.disabled = !bgOn;
    noteL.classList.toggle('is-off', !bgOn);
    cardL.classList.toggle('is-off', !on);
  }
  main.addEventListener('change', () => setTimeout(syncStatusControls, 0));
  syncStatusControls();
  wrap.append(lv, row, cardL, noteL);
  return wrap;
}

function statusFeedField() {
  const wrap = document.createElement('div');
  wrap.className = 'set-nest';
  wrap.id = 'nest-statusFeeds';
  const title = document.createElement('div');
  title.className = 'set-nest-title';
  title.id = 'nest-title-statusFeeds';
  title.textContent = 'Status feeds';
  const hint = document.createElement('div');
  hint.className = 'set-desc';
  hint.textContent = 'The site you use and the feed from its status page. Each site includes everything under it.';
  const list = document.createElement('div');
  list.className = 'feed-list';
  list.setAttribute('role', 'list');
  list.setAttribute('aria-labelledby', title.id);
  const form = document.createElement('div');
  form.className = 'feed-add';
  const formH = document.createElement('div');
  formH.className = 'feed-add-h';
  formH.textContent = 'Add a feed';
  const field = (id, label, ph) => {
    const l = document.createElement('label');
    l.className = 'feed-f';
    const s = document.createElement('span');
    s.textContent = label;
    const i = document.createElement('input');
    i.type = 'text';
    i.id = id;
    i.placeholder = ph;
    i.spellcheck = false;
    l.append(s, i);
    return [l, i];
  };
  const [nL, nI] = field('feed-name', 'Name', 'GitHub');
  const [sL, sI] = field('feed-site', 'Site', 'github.com');
  const [fL, fI] = field('feed-url', 'Status feed address', 'https://www.githubstatus.com/history.rss');
  const two = document.createElement('div');
  two.className = 'feed-two';
  two.append(nL, sL);
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'opt-btn';
  addBtn.textContent = 'Add feed';
  const foot = document.createElement('div');
  foot.className = 'feed-foot';
  const footHint = document.createElement('span');
  footHint.className = 'set-desc';
  footHint.textContent = 'Sites on Statuspage usually have one at /history.rss.';
  foot.append(footHint, addBtn);
  const quick = document.createElement('div');
  quick.className = 'set-quick';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'feed-link';
  reset.textContent = 'Reset to GitHub only';
  quick.append(reset);
  const status = document.createElement('div');
  status.className = 'set-desc';
  status.setAttribute('role', 'status');
  const say = (m, bad) => { status.textContent = m || ''; status.classList.toggle('is-bad', !!bad); };
  let items = [];

  const commit = async (next, okMsg) => {
    if (next.length > 20) { say('Up to 20 feeds.', true); return false; }
    if (current.serviceStatus && next.length) {
      // Ask straight away, while this is still the click that asked for it
      let ok = false;
      try { ok = await chrome.permissions.request({ origins: statusOrigins(next) }); } catch (e) { ok = false; }
      if (!ok) { say('Chrome access wasn\u2019t given, so the list didn\u2019t change.', true); return false; }
    }
    try { current = await saveSettings({ statusFeeds: next }); } catch (e) { logProblem('Settings', e); say('Couldn\u2019t save. Try again.', true); return false; }
    items = next;
    draw();
    say(okMsg);
    return true;
  };
  const test = async (f, out) => {
    out.textContent = 'Checking…';
    out.classList.remove('is-bad');
    let ok = true;
    try {
      if (!(await chrome.permissions.contains({ origins: [statusFeedPattern(f.feed)] }))) ok = await chrome.permissions.request({ origins: [statusFeedPattern(f.feed)] });
    } catch (e) { ok = false; }
    if (!ok) { out.textContent = 'Chrome was not allowed to read this feed.'; out.classList.add('is-bad'); return; }
    chrome.runtime.sendMessage({ type: 'gg-status-test', feed: f.feed }, (res) => {
      if (chrome.runtime.lastError || !res) { out.textContent = 'Couldn\u2019t check the feed. Check the address and try again.'; out.classList.add('is-bad'); return; }
      if (!res.ok) { out.textContent = res.error; out.classList.add('is-bad'); return; }
      out.textContent = `Works: ${res.count} incident${res.count === 1 ? '' : 's'} in the feed. ` +
        (res.live.length ? `Live now: ${res.live.join(', ')}.` : 'Nothing live right now.') +
        (res.lastDone ? ` Last one: ${res.lastDone.title}.` : '');
    });
  };
  const draw = () => {
    list.textContent = '';
    if (!items.length) {
      const e = document.createElement('div');
      e.className = 'set-desc';
      e.textContent = 'No feeds yet.';
      list.append(e);
    }
    for (const f of items) {
      const r = document.createElement('div');
      r.className = 'feed-row';
      r.setAttribute('role', 'listitem');
      const top = document.createElement('div');
      top.className = 'feed-top';
      const nm = document.createElement('span');
      nm.className = 'feed-name';
      nm.textContent = f.name;
      const st = document.createElement('span');
      st.className = 'feed-site';
      st.textContent = f.site;
      top.append(nm, st);
      const u = document.createElement('div');
      u.className = 'feed-url';
      u.textContent = f.feed;
      const out = document.createElement('div');
      out.className = 'set-desc';
      out.setAttribute('role', 'status');
      const acts = document.createElement('div');
      acts.className = 'feed-acts';
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'opt-btn sm';
      tb.textContent = 'Test feed';
      tb.setAttribute('aria-label', `Test the ${f.name} feed`);
      tb.addEventListener('click', () => test(f, out));
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'opt-btn sm';
      x.textContent = 'Remove';
      x.setAttribute('aria-label', `Remove ${f.name}`);
      x.addEventListener('click', () => commit(items.filter((y) => y !== f), `Removed ${f.name}.`));
      acts.append(tb, x);
      r.append(top, u, out, acts);
      list.append(r);
    }
  };
  addBtn.addEventListener('click', async () => {
    const name = nI.value.trim().slice(0, 40);
    const site = cleanSite(sI.value);
    const feed = fI.value.trim();
    if (!name) { say('Give it a name, like GitHub.', true); nI.focus(); return; }
    if (!shieldValid(site) || site.startsWith('*.')) { say(`"${sI.value.trim() || '(empty)'}" is not a website name. Type it like github.com.`, true); sI.focus(); return; }
    if (!statusFeedOk(feed)) { say('The feed needs a full https:// address.', true); fI.focus(); return; }
    if (items.some((x) => x.feed === feed && x.site === site)) { say('Already in the list.'); return; }
    if (await commit([...items, { name, site, feed }], `Added ${name}.`)) { nI.value = ''; sI.value = ''; fI.value = ''; nI.focus(); }
  });
  [nI, sI, fI].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); } }));
  reset.addEventListener('click', () => commit(STATUS_FEEDS_DEFAULT.map((f) => ({ ...f })), 'Back to GitHub only.'));
  wrap.refresh = () => { items = (current.statusFeeds || []).map((f) => ({ ...f })); draw(); };
  form.append(formH, two, fL, foot, status);
  wrap.append(title, hint, list, form, quick);
  wrap.refresh();
  return wrap;
}

function renderToggles() {
  const box = $('toggles');
  box.textContent = '';
  nests = {};
  for (const [key, title, desc] of TOGGLES) {
    if (GROUP_HEADS[key]) {
      const gh = document.createElement('h2');
      gh.className = 'opt-h';
      if (key === 'connectionWatch') gh.id = 'h-tips';
      gh.textContent = GROUP_HEADS[key];
      box.appendChild(gh);
    }
    const label = document.createElement('label');
    label.className = 'set-toggle';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.checked = !!current[key];
    input.id = 'opt-' + key;
    input.addEventListener('change', async () => {
      if (key === 'shoulderShield' && input.checked) {
        const list = (current.privateSites || []).filter(shieldValid);
        if (list.length) {
          let ok = false;
          try { ok = await chrome.permissions.request({ origins: list.map(shieldPattern) }); } catch (e) { ok = false; }
          if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so Blur when I step away stays off.'); return; }
        }
      }
      if (key === 'shareNotice' && input.checked) {
        let ok = false;
        try {
          const origins = (await loadList()).flatMap(({ d }) => watchOrigins(d));
          ok = await chrome.permissions.request({ permissions: ['tabs'], origins });
        } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so Name private tabs when I share stays off.'); return; }
        announce('Name private tabs when I share is on. Reload any meeting tabs that are already open.');
      }
      if (key === 'copyWarn' && input.checked) {
        let ok = false;
        try { ok = await chrome.permissions.request({ origins: ['https://*/*'] }); } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so Warn me before I copy a command stays off.'); return; }
        announce('Warn me before I copy a command is on. Reload any tabs that are already open.');
      }
      if (key === 'hidePrivateTabs' && input.checked) {
        const list = (current.shareHideSites || []).filter(shieldValid);
        let ok = true;
        if (list.length) { try { ok = await chrome.permissions.request({ origins: list.map(shieldPattern) }); } catch (e) { ok = false; } }
        if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so Hide other private tabs while I share stays off.'); return; }
      }
      if (key === 'clearSite' && input.checked) {
        let ok = false;
        try { ok = await chrome.permissions.request({ permissions: ['browsingData'] }); } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so Clear this site stays off.'); return; }
      }
      if (key === 'omniBookmarks' && input.checked) {
        let ok = false;
        try { ok = await chrome.permissions.request({ permissions: ['bookmarks'] }); } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so company bookmarks stay out of the shortcut.'); return; }
      }
      if (key === 'oktaGuard' && input.checked) {
        let ok = false;
        try { ok = await chrome.permissions.request({ origins: oktaPatterns() }); } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so Block unapproved Okta sign-in pages stays off.'); return; }
        announce('Block unapproved Okta sign-in pages is on. Reload any Okta tabs that are already open.');
      }
      if (key === 'serviceStatus' && input.checked) {
        let ok = false;
        try {
          const ask = { origins: statusOrigins(current.statusFeeds || []) };
          if (current.statusMode === 'bg' && current.statusNotify) ask.permissions = ['notifications'];
          ok = ask.origins.length ? await chrome.permissions.request(ask) : true;
        } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Chrome access wasn\u2019t given, so Show service outages stays off.'); return; }
        announce('Show service outages is on. Reload any tabs of those sites that are already open.');
      }
      try {
        current = await saveSettings({ [key]: input.checked });
        announce(`${title} ${input.checked ? 'on' : 'off'}`);
        syncNests();
        if (hoverKey === key) showHover(key);
      } catch (e) { input.checked = !input.checked; }
    });
    const text = document.createElement('span');
    const t = document.createElement('span');
    t.className = 'set-title';
    t.textContent = title;
    const d = document.createElement('span');
    d.className = 'set-desc';
    d.textContent = desc;
    text.append(t, d);
    if (key === 'hidePrivateTabs') {
      const off = document.createElement('span');
      off.className = 'set-off-note';
      off.textContent = ' Turn on Name private tabs first.';
      d.append(off);
    }
    // The row: the label (checkbox, title, description), then a line with what it needs and the Preview link
    const row = document.createElement('div');
    row.className = 'set-row' + (key === 'hidePrivateTabs' ? ' set-sub' : '');
    const extra = document.createElement('div');
    extra.className = 'set-extra';
    if (NEEDS[key]) {
      const need = document.createElement('div');
      need.className = 'set-need';
      need.id = 'need-' + key;
      const lock = document.createElement('span');
      lock.setAttribute('aria-hidden', 'true');
      lock.className = 'set-lock';
      need.append(lock, NEEDS[key][0] + ' ');
      const why = document.createElement('button');
      why.type = 'button';
      why.className = 'set-why';
      why.textContent = 'Why?';
      why.setAttribute('aria-expanded', 'false');
      const whyT = document.createElement('div');
      whyT.className = 'set-why-text';
      whyT.id = 'why-' + key;
      whyT.hidden = true;
      whyT.textContent = NEEDS[key][1];
      why.setAttribute('aria-controls', whyT.id);
      why.addEventListener('click', () => { whyT.hidden = !whyT.hidden; why.setAttribute('aria-expanded', String(!whyT.hidden)); });
      need.append(why, whyT);
      extra.append(need);
    }
    // The switch is named by its title alone; the description, the preview caption and what it needs follow as detail
    t.id = 'title-' + key;
    d.id = 'desc-' + key;
    input.setAttribute('aria-labelledby', t.id);
    const described = [d.id];
    const capText = pvCaption(key);
    if (capText) {
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.id = 'cap-' + key;
      sr.textContent = capText;
      text.append(sr);
      described.push(sr.id);
    }
    if (NEEDS[key]) described.push('need-' + key);
    input.setAttribute('aria-describedby', described.join(' '));
    label.append(input, text);
    row.append(label, extra);
    box.appendChild(row);
    if (key === 'hidePrivateTabs') {
      const fyi = $('opt-shareNotice');
      // Greyed out until Name private tabs is on: its Preview greys with it, and it says why
      const sync = () => {
        input.disabled = !fyi.checked;
        label.classList.toggle('is-off', !fyi.checked);
        row.classList.toggle('is-off', !fyi.checked);
        const pv = row.querySelector('.pv-btn');
        if (pv) pv.disabled = !fyi.checked;
      };
      fyi.addEventListener('change', sync);
      bindHover(label, key);
      sync();
    } else {
      bindHover(label, key);
    }
    if (key === 'hidePrivateTabs') {
      nests.hideSites = shareListField({
        id: 'hideSites',
        key: 'shareHideSites',
        other: 'privateSites',
        title: 'Sites to hide while I share',
        hint: 'Background tabs on these sites show \u201cPrivate\u201d. Start with *. to include everything under a site, like *.okta.com.',
        active: () => current.hidePrivateTabs,
      });
      box.appendChild(nests.hideSites);
    }
    if (key === 'shareNotice') {
      nests.callSites = siteField({
        id: 'callSites',
        title: 'Sites where I share my screen',
        hint: 'Teams, Meet, Zoom and the like. Add the current site from the popup, or type it here. Each one includes everything under it.',
        valid: siteOk,
        presets: defaultList().map((x) => [x.n, x.d]),
        reset: ['Reset to common sites', () => defaultList().map((x) => x.d)],
        get: async () => (await loadList()).map((x) => x.d),
        commit: async (next) => {
          if (next.length > 30) return 'Up to 30 sites.';
          const saved = await loadList();
          const list = next.map((d) => { const k = saved.find((x) => x.d === d) || defaultList().find((x) => x.d === d); return { d, n: k ? k.n : d }; });
          if (current.shareNotice && list.length) { try { await chrome.permissions.request({ origins: list.flatMap(({ d }) => watchOrigins(d)) }); } catch (e) { /* the note simply skips sites Chrome has not allowed */ } }
          try { await chrome.storage.local.set({ callSiteList: list }); } catch (e) { logProblem('Settings', e); return 'Couldn\u2019t save. Try again.'; }
          return null;
        },
      });
      box.appendChild(nests.callSites);
    }
    if (key === 'oktaGuard') {
      nests.oktaApproved = oktaListField();
      box.appendChild(nests.oktaApproved);
    }
    if (key === 'serviceStatus') {
      const sc = statusControls(input);
      box.appendChild(sc);
      subs.push([sc, () => current.serviceStatus]);
      nests.statusFeeds = statusFeedField();
      box.appendChild(nests.statusFeeds);
    }
    if (key === 'copyWarn') {
      // How careful: one dropdown, with the chosen option explained under it
      const lv = document.createElement('div');
      lv.className = 'set-field set-field-desc';
      const opts = [
        ['all', 'Block every risky copy', 'Most careful. Copy buttons on developer sites ask first too.'],
        ['note', 'Block page copies, note on Copy buttons', 'A page copying on its own is blocked. Copy buttons still copy, with a small note.'],
        ['auto', 'Block page copies only', 'Fake CAPTCHAs and fix-it pages. Everything else copies as normal.'],
      ];
      const lab = document.createElement('label');
      lab.htmlFor = 'opt-copyWarnLevel';
      lab.textContent = 'How careful';
      const sel = document.createElement('select');
      sel.id = 'opt-copyWarnLevel';
      for (const [v, l] of opts) { const op = document.createElement('option'); op.value = v; op.textContent = l; sel.append(op); }
      sel.value = current.copyWarnLevel;
      if (sel.value !== current.copyWarnLevel) sel.value = 'all';
      const dd = document.createElement('span');
      dd.className = 'set-desc';
      dd.id = 'opt-copyWarnLevel-d';
      sel.setAttribute('aria-describedby', dd.id);
      const explain = () => { dd.textContent = opts.find(([v]) => v === sel.value)[2]; };
      explain();
      sel.addEventListener('change', async () => {
        explain();
        try { current = await saveSettings({ copyWarnLevel: sel.value }); announce(`Warn: ${sel.options[sel.selectedIndex].text}`); } catch (e) { /* ignore */ }
      });
      const top = document.createElement('div');
      top.className = 'set-field-top';
      top.append(lab, sel);
      lv.append(top, dd);
      box.appendChild(lv);
      subs.push([lv, () => current.copyWarn]);
      nests.copyTrusted = siteField({
        id: 'copyTrusted',
        title: 'Sites I trust for copying commands',
        hint: 'No warning when you copy a command here. A page that copies by itself is always checked. The warning can add sites here when you choose Trust.',
        valid: shieldValid,
        placeholder: 'Type a site, like github.com or *.npmjs.com',
        presets: [['GitHub', 'github.com'], ['Microsoft Learn', 'learn.microsoft.com'], ['npm', '*.npmjs.com']],
        reset: ['Clear all', () => []],
        get: async () => current.copyTrusted || [],
        commit: async (next) => {
          if (next.length > 100) return 'Up to 100 sites.';
          try { current = await saveSettings({ copyTrusted: next }); } catch (e) { logProblem('Settings', e); return 'Couldn\u2019t save. Try again.'; }
          return null;
        },
        extra: lookFor(),
      });
      box.appendChild(nests.copyTrusted);
    }
    if (key === 'shoulderShield') {
      const row = document.createElement('div');
      row.className = 'set-field';
      const lab = document.createElement('label');
      lab.htmlFor = 'opt-shieldSeconds';
      lab.textContent = 'Blur after';
      const sel = document.createElement('select');
      sel.id = 'opt-shieldSeconds';
      for (const [v, l] of [[10, '10 seconds'], [15, '15 seconds'], [30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [300, '5 minutes']]) {
        const op = document.createElement('option');
        op.value = String(v);
        op.textContent = l;
        sel.appendChild(op);
      }
      sel.value = String(current.shieldSeconds);
      if (sel.value !== String(current.shieldSeconds)) sel.value = '30';
      sel.disabled = !current.shoulderShield;
      sel.addEventListener('change', async () => {
        try { current = await saveSettings({ shieldSeconds: Number(sel.value) }); announce(`Blur after ${sel.options[sel.selectedIndex].text}`); } catch (e) { /* ignore */ }
      });
      row.append(lab, sel);
      box.appendChild(row);
      subs.push([row, () => current.shoulderShield]);

      const lift = document.createElement('div');
      lift.className = 'set-field';
      const lt = document.createElement('span');
      lt.id = 'opt-shieldLift-l';
      lt.textContent = 'Show the page again on';
      const seg = document.createElement('div');
      seg.className = 'set-seg';
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-labelledby', lt.id);
      for (const [v, l, d] of [
        ['move', 'Mouse move', 'Quickest. A bump of the desk can show the page.'],
        ['click', 'Click or key', 'Safer when others are near. Moving the mouse alone does nothing.'],
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = l;
        b.title = d;
        b.dataset.v = v;
        b.setAttribute('aria-pressed', String((current.shieldLift || 'move') === v));
        b.addEventListener('click', async () => {
          seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          try { current = await saveSettings({ shieldLift: v }); announce(`Show the page again on ${l.toLowerCase()}`); } catch (e) { /* ignore */ }
        });
        seg.append(b);
      }
      lift.append(lt, seg);
      box.appendChild(lift);
      subs.push([lift, () => current.shoulderShield]);

      const sync = () => { sel.disabled = !input.checked; };
      input.addEventListener('change', sync);
      sync();

      nests.blurSites = shareListField({
        id: 'blurSites',
        key: 'privateSites',
        other: 'shareHideSites',
        title: 'Sites to blur when I step away',
        hint: 'The page blurs on these sites when you are idle. Start with *. to include everything under a site, like *.okta.com.',
        active: () => current.shoulderShield,
      });
      box.appendChild(nests.blurSites);
    }
  }
  syncNests();
}

function renderLook() {
  const seg = $('seg');
  seg.textContent = '';
  for (const [mode, label] of [['system', 'System'], ['dark', 'Dark'], ['light', 'Light']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.className = 'seg-btn' + (current.theme === mode ? ' on' : '');
    b.setAttribute('aria-pressed', String(current.theme === mode));
    b.addEventListener('click', async () => {
      seg.querySelectorAll('.seg-btn').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      applyTheme(mode);
      try { current = await saveSettings({ theme: mode }); } catch (e) { /* ignore */ }
    });
    seg.appendChild(b);
  }
}


// Reset to default: the first press asks, the second resets. Cancel, or 6 seconds, puts it back.
{
  const b = $('reset-all-btn');
  const c = $('reset-all-cancel');
  let armed = false;
  let timer = null;
  const disarm = () => {
    armed = false;
    clearTimeout(timer);
    b.textContent = 'Reset to default';
    b.classList.remove('warn');
    c.hidden = true;
  };
  b.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      b.textContent = 'Yes, reset everything';
      b.classList.add('warn');
      c.hidden = false;
      announce('Press again to turn every option off and reset the site lists');
      timer = setTimeout(disarm, 6000);
      return;
    }
    disarm();
    b.disabled = true;
    try {
      current = await resetSettings();
      applyTheme(current.theme);
      renderToggles();
      renderLook();
      b.textContent = 'Done';
      announce('All settings are back to default');
    } catch (e) {
      b.textContent = 'Couldn\u2019t reset. Close Settings and try again.';
    }
    setTimeout(() => { b.textContent = 'Reset to default'; b.disabled = false; }, 2000);
  });
  c.addEventListener('click', () => { disarm(); announce('Nothing was reset'); b.focus(); });
}

ensureDefaults().then(getSettings).then((s) => {
  current = s;
  applyTheme(s.theme);
  renderToggles();
  renderLook();
});
$('version').textContent = `v${chrome.runtime.getManifest().version}`;
