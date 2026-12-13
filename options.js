const $ = (id) => document.getElementById(id);
const announce = (t) => { $('live').textContent = t; };

const TOGGLES = [
  ['keepTipsOpen', 'Keep tips open until I close them', 'Tips stop closing by themselves'],
  ['connectionWatch', 'Connection alerts', 'Warn on login pages, and on the toolbar icon, if you go offline'],
  ['smartRepeat', 'Slimmer tips after a few visits', 'Shrinks the tip from the fourth visit, with a "Hide for 7 days" link'],
  ['capsWarning', 'Caps Lock warning', 'Warns on login pages when Caps Lock is on while you type a password'],
  ['callCheck', 'Ready for your call?', 'Popup check for camera, microphone and screen sharing. Uses the sites where you share.'],
  ['shareNotice', 'Screen share FYI', 'Names private sites open in your other tabs when you share. Never shows page titles.'],
  ['hidePrivateTabs', 'Hide other private tabs while I share', 'Background private-site tabs show "Private" with no icon until the share ends. The tab you are on is not changed.'],
  ['shoulderShield', 'Blur when I step away', 'Blurs the page after a while without mouse or keys. Move the mouse to show it again.'],
  ['copyWarn', 'Warn when I copy a command', 'Blocks a risky command copied from a web page until you choose, such as a fake CAPTCHA that tells you to press Win + R. Never stores what you copy.'],
];

// A short "Needs:" tag under settings that ask Chrome for something.
const NEEDS = { callCheck: "Needs: Chrome's camera and microphone settings", shareNotice: 'Needs: access to the sites where you share, and your tab list', hidePrivateTabs: 'Also needs: access to the private sites', copyWarn: 'Needs: access to all websites', shoulderShield: 'Needs: access to the private sites' };

// A heading goes above the first setting of each group.
const GROUP_HEADS = { keepTipsOpen: 'Tips and alerts', capsWarning: 'Help and tools', shareNotice: 'Screen sharing and privacy' };

let current = { ...SETTINGS_DEFAULTS };

function renderPreview() {
  const p = $('preview');
  p.textContent = '';
  const top = document.createElement('div');
  top.className = 'pv-top';
  const flag = document.createElement('span');
  flag.className = 'flag';
  flag.textContent = 'giffgaff Assistant';
  const right = document.createElement('span');
  const eta = document.createElement('span');
  eta.className = 'pv-eta';
  eta.textContent = current.keepTipsOpen ? 'Stays open' : 'Closes in 10s';
  const x = document.createElement('span');
  x.className = 'pv-x';
  x.setAttribute('aria-hidden', 'true');
  x.textContent = '\u00d7';
  right.append(eta, x);
  top.append(flag, right);
  const url = document.createElement('div');
  url.className = 'pv-url';
  url.textContent = 'ggauth.okta-emea.com';
  const msg = document.createElement('div');
  msg.textContent = 'Log in with your giffgaff Okta username and password';
  p.append(top, url, msg);
  $('preview-note').textContent = [
    current.keepTipsOpen ? 'Tips stay on screen until you close them.' : 'Tips close by themselves.',
    current.smartRepeat ? 'From the fourth visit they shrink.' : 'Every visit shows the full tip.',
    current.capsWarning ? '' : 'The Caps Lock warning is off.',
  ].filter(Boolean).join(' ');
}

// ---- Hover previews: the side panel shows what the setting under the pointer (or focus) does ----
let hoverRoot = null;
let hoverKey = null;
function curFor(key) {
  if (key === 'shieldSeconds') return current.shieldSeconds;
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
function bindHover(el, key) {
  el.addEventListener('mouseenter', () => showHover(key));
  el.addEventListener('focusin', () => showHover(key));
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && hoverKey) hideHover(); });
document.querySelector('.opt-grid > div').addEventListener('mouseleave', () => {
  if (!document.querySelector('.opt-grid > div').contains(document.activeElement)) hideHover();
});
document.querySelector('.opt-grid > div').addEventListener('focusout', (e) => {
  if (!e.relatedTarget || !document.querySelector('.opt-grid > div').contains(e.relatedTarget)) { if (!document.querySelector('.opt-grid > div:hover')) hideHover(); }
});

let nests = {};
let links = [];

function siteLink(label, target, when) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'set-link';
  b.textContent = `${label}: edit the list`;
  b.addEventListener('click', () => {
    const n = nests[target];
    if (!n) return;
    n.scrollIntoView({ block: 'center' });
    const inp = n.querySelector('input[type=text]');
    if (inp) inp.focus();
  });
  links.push({ el: b, target, when });
  return b;
}

function syncNests() {
  const show = { callSites: current.shareNotice || current.callCheck, privateSites: current.shoulderShield || current.hidePrivateTabs, copyTrusted: current.copyWarn };
  for (const [k, n] of Object.entries(nests)) n.hidden = !show[k];
  for (const l of links) l.el.hidden = !(l.when() && show[l.target]);
}

chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local' || !(ch.settings || ch.callSiteList)) return;
  if (ch.settings && ch.settings.newValue) current = { ...current, ...ch.settings.newValue };
  for (const n of Object.values(nests)) if (n.refresh) n.refresh();
});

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
  input.placeholder = 'Type a site, like zoom.us or *.okta.com';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Add a site to: ' + spec.title);
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'opt-btn fill';
  addBtn.textContent = 'Add';
  row.append(input, addBtn);
  const quick = document.createElement('div');
  quick.className = 'set-quick';
  const status = document.createElement('div');
  status.className = 'set-desc';
  status.setAttribute('role', 'status');
  const used = document.createElement('div');
  used.className = 'set-desc set-used';
  used.textContent = spec.used;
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
  wrap.refresh = async () => { items = await spec.get(); draw(); };
  wrap.append(title, hint, list, row, quick, status);
  if (spec.extra) wrap.appendChild(spec.extra);
  wrap.appendChild(used);
  bindHover(wrap, spec.id);
  wrap.refresh();
  return wrap;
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

function renderToggles() {
  const box = $('toggles');
  box.textContent = '';
  nests = {};
  links = [];
  for (const [key, title, desc] of TOGGLES) {
    if (GROUP_HEADS[key]) {
      const gh = document.createElement('h2');
      gh.className = 'opt-h';
      if (key === 'keepTipsOpen') gh.id = 'h-tips';
      gh.textContent = GROUP_HEADS[key];
      box.appendChild(gh);
    }
    const label = document.createElement('label');
    label.className = 'set-toggle' + (key === 'hidePrivateTabs' ? ' set-sub' : '');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!current[key];
    input.id = 'opt-' + key;
    input.addEventListener('change', async () => {
      if (key === 'shoulderShield' && input.checked) {
        const list = (current.privateSites || []).filter(shieldValid);
        if (list.length) {
          let ok = false;
          try { ok = await chrome.permissions.request({ origins: list.map(shieldPattern) }); } catch (e) { ok = false; }
          if (!ok) { input.checked = false; announce('Permission not given. The shield stays off'); return; }
        }
      }
      if (key === 'shareNotice' && input.checked) {
        let ok = false;
        try {
          const origins = (await loadList()).flatMap(({ d }) => watchOrigins(d));
          ok = await chrome.permissions.request({ permissions: ['tabs'], origins });
        } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Permission not given. The screen share note stays off'); return; }
        announce('Screen share note on. Reload any call tabs that are already open');
      }
      if (key === 'copyWarn' && input.checked) {
        let ok = false;
        try { ok = await chrome.permissions.request({ origins: ['https://*/*'] }); } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Permission not given. The copy warning stays off'); return; }
        announce('Copy warning on. Reload tabs that are already open');
      }
      if (key === 'hidePrivateTabs' && input.checked) {
        const list = (current.privateSites || []).filter(shieldValid);
        let ok = true;
        if (list.length) { try { ok = await chrome.permissions.request({ origins: list.map(shieldPattern) }); } catch (e) { ok = false; } }
        if (!ok) { input.checked = false; announce('Permission not given. Hiding private tabs stays off'); return; }
      }
      if (key === 'callCheck' && input.checked) {
        let ok = false;
        try { ok = await chrome.permissions.request({ permissions: ['contentSettings'] }); } catch (e) { ok = false; }
        if (!ok) { input.checked = false; announce('Permission not given. Ready for your call check stays off'); return; }
      }
      try {
        current = await saveSettings({ [key]: input.checked });
        announce(`${title} ${input.checked ? 'on' : 'off'}`);
        renderPreview();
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
    if (NEEDS[key]) {
      const need = document.createElement('span');
      need.className = 'set-need';
      need.textContent = NEEDS[key];
      text.append(need);
    }
    const capText = pvCaption(key);
    if (capText) {
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.id = 'cap-' + key;
      sr.textContent = capText;
      text.append(sr);
      input.setAttribute('aria-describedby', 'cap-' + key);
    }
    label.append(input, text);
    box.appendChild(label);
    if (key === 'hidePrivateTabs') {
      const fyi = $('opt-shareNotice');
      const sync = () => { input.disabled = !fyi.checked; label.classList.toggle('is-off', !fyi.checked); };
      fyi.addEventListener('change', sync);
      sync();
    }
    bindHover(label, key);
    if (key === 'hidePrivateTabs') box.appendChild(siteLink('Sites to keep private', 'privateSites', () => current.hidePrivateTabs));
    if (key === 'shareNotice') {
      nests.callSites = siteField({
        id: 'callSites',
        title: 'Sites where I share my screen',
        hint: 'Teams, Meet, Zoom and the like. Add the current site from the popup, or type it here.',
        used: 'Used by Screen share FYI and Ready for your call?',
        valid: siteOk,
        presets: defaultList().map((x) => [x.n, x.d]),
        reset: ['Reset to common sites', () => defaultList().map((x) => x.d)],
        get: async () => (await loadList()).map((x) => x.d),
        commit: async (next) => {
          if (next.length > 30) return 'Up to 30 sites.';
          const saved = await loadList();
          const list = next.map((d) => { const k = saved.find((x) => x.d === d) || defaultList().find((x) => x.d === d); return { d, n: k ? k.n : d }; });
          if (current.shareNotice && list.length) { try { await chrome.permissions.request({ origins: list.flatMap(({ d }) => watchOrigins(d)) }); } catch (e) { /* the note simply skips sites Chrome has not allowed */ } }
          try { await chrome.storage.local.set({ callSiteList: list }); } catch (e) { return 'Could not save.'; }
          return null;
        },
      });
      box.appendChild(nests.callSites);
    }
    if (key === 'callCheck') box.appendChild(siteLink('Sites where I share my screen', 'callSites', () => current.callCheck));
    if (key === 'copyWarn') {
      const lv = document.createElement('div');
      lv.className = 'set-sites';
      lv.setAttribute('role', 'radiogroup');
      lv.setAttribute('aria-label', 'How often to warn');
      const opts = [
        ['all', 'Block every risky copy', 'Most careful. Developer docs ask too.'],
        ['note', 'Block page copies, note on Copy buttons', 'A page copying on its own is blocked. Copy buttons still copy, with a small note.'],
        ['auto', 'Block page copies only', 'Fake CAPTCHAs and fix-it pages. Everything else copies as normal.'],
      ];
      for (const [v, l, d] of opts) {
        const lab = document.createElement('label');
        lab.className = 'set-radio';
        const r = document.createElement('input');
        r.type = 'radio';
        r.name = 'copyWarnLevel';
        r.value = v;
        r.checked = current.copyWarnLevel === v;
        r.disabled = !current.copyWarn;
        r.addEventListener('change', async () => {
          try { current = await saveSettings({ copyWarnLevel: v }); announce(`Warn: ${l}`); } catch (e) { /* ignore */ }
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
      box.appendChild(lv);
      bindHover(lv, 'copyWarn');
      input.addEventListener('change', () => lv.querySelectorAll('input').forEach((x) => { x.disabled = !input.checked; }));
      nests.copyTrusted = siteField({
        id: 'copyTrusted',
        title: 'Sites I trust for copying commands',
        hint: 'No warning when you copy a command here. A page that copies by itself is always checked. The warning can add sites here when you choose Trust.',
        used: 'Used by Warn when I copy a command',
        valid: shieldValid,
        presets: [['GitHub', 'github.com'], ['Microsoft Learn', 'learn.microsoft.com'], ['npm', '*.npmjs.com']],
        reset: ['Clear all', () => []],
        get: async () => current.copyTrusted || [],
        commit: async (next) => {
          if (next.length > 100) return 'Up to 100 sites.';
          try { current = await saveSettings({ copyTrusted: next }); } catch (e) { return 'Could not save.'; }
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
        try { current = await saveSettings({ shieldSeconds: Number(sel.value) }); announce(`Blur after ${sel.options[sel.selectedIndex].text}`); if (hoverKey === 'shieldSeconds') showHover('shieldSeconds'); } catch (e) { /* ignore */ }
      });
      row.append(lab, sel);
      box.appendChild(row);
      bindHover(row, 'shieldSeconds');

      const sync = () => { sel.disabled = !input.checked; };
      input.addEventListener('change', sync);
      sync();

      nests.privateSites = siteField({
        id: 'privateSites',
        title: 'Sites to keep private',
        hint: 'Hidden or blurred when you share or step away. Start with *. to include everything under a site, like *.okta.com.',
        used: 'Used by Hide other private tabs, Blur when I step away and the share note',
        valid: shieldValid,
        presets: [['Gmail', 'mail.google.com'], ['Outlook', 'outlook.office.com'], ['Okta', '*.okta.com']],
        reset: ['Reset to common sites', () => PRIVATE_SITES_DEFAULT.slice()],
        get: async () => current.privateSites || [],
        commit: async (next, old) => {
          if (next.length > 40) return 'Up to 40 sites.';
          if (current.shoulderShield || current.hidePrivateTabs) {
            let ok = true;
            if (next.length) { try { ok = await chrome.permissions.request({ origins: next.map(shieldPattern) }); } catch (e) { ok = false; } }
            if (!ok) return 'Permission not given, so the list was not changed.';
            const dropped = old.filter((x) => !next.includes(x) && shieldValid(x)).map(shieldPattern);
            if (dropped.length) { try { await chrome.permissions.remove({ origins: dropped }); } catch (e) { /* ignore */ } }
          }
          try { current = await saveSettings({ privateSites: next }); } catch (e) { return 'Could not save.'; }
          return null;
        },
      });
      box.appendChild(nests.privateSites);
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

async function renderShortcut() {
  const t = $('shortcut-text');
  try {
    const cmds = await chrome.commands.getAll();
    const c = cmds.find((x) => x.name === '_execute_action');
    t.textContent = c && c.shortcut ? `Open giffgaff Assistant with ${c.shortcut}` : 'No keyboard shortcut is set';
  } catch (e) {
    t.textContent = 'Keyboard shortcut';
  }
}

bindHover($('seg'), 'appearance');
bindHover($('shortcut-btn').parentElement, 'shortcut');
bindHover($('reset-btn').parentElement, 'reset');
$('shortcut-btn').addEventListener('click', () => { chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }); });
$('reset-btn').addEventListener('click', async () => {
  const b = $('reset-btn');
  try { await chrome.storage.local.remove('visits'); b.textContent = 'Done'; announce('Tips will show in full again'); } catch (e) { b.textContent = 'Could not reset'; }
  setTimeout(() => { b.textContent = 'Show tips in full again'; }, 2000);
});

getSettings().then((s) => {
  current = s;
  applyTheme(s.theme);
  renderToggles();
  renderLook();
  renderPreview();
});
renderShortcut();
$('version').textContent = `giffgaff Assistant v${chrome.runtime.getManifest().version}`;
