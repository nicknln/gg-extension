const $ = (id) => document.getElementById(id);
const CF = 'https://speed.cloudflare.com';

const SECTIONS = [
  { id: 'overview', title: 'Overview', caption: 'Browser, IP and location', rows: [['browser', 'Browser'], ['os', 'OS'], ['timezone', 'Timezone'], ['ip', 'Public IP'], ['nsip', 'Netskope IP'], ['isp', 'ISP'], ['location', 'Location']] },
  { id: 'network', title: 'Network', caption: 'Netskope, connection and speed', rows: [['netskope', 'Netskope'], ['connection', 'Connection'], ['down', 'Download'], ['up', 'Upload'], ['latency', 'Latency'], ['jitter', 'Jitter'], ['drift', 'Clock drift']] },
  { id: 'device', title: 'Device', caption: 'Hardware, screen and battery', rows: [['hardware', 'Hardware'], ['gpu', 'GPU'], ['screen', 'Screen'], ['language', 'Language'], ['battery', 'Battery'], ['storage', 'Storage quota'], ['localip', 'Device IP']] },
  { id: 'page', title: 'This page', caption: 'Load timing for this tab', rows: [['pagehost', 'Page'], ['viewport', 'Viewport'], ['connect', 'DNS / TCP / TLS'], ['ttfb', 'Time to first byte']] },
];
const NOT_TESTED = new Set(['down', 'up', 'latency', 'jitter', 'drift']);
const state = {
  down: null, latency: null, notes: {}, ns: null, nsChecked: false,
  chromeStatus: null, chromeDetail: '', chromeKnown: null, chromeFailed: false, // 'ok' | 'warn' | 'bad'
  osStatus: null, osDetail: '',
  checkedAt: 0, speedAt: 0, checking: false,
  stale: { ns: false, browser: false }, // true while a value comes from the last visit and a fresh check is running
};

// ─── UI helpers ───────────────────────────────────────────────────

function build() {
  const root = $('sections');
  for (const s of SECTIONS) {
    const sec = document.createElement('section');
    sec.className = 'section';
    sec.id = 'sec-' + s.id;

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'section-head';
    head.setAttribute('aria-expanded', 'false');
    head.setAttribute('aria-controls', 'body-' + s.id);
    head.setAttribute('aria-labelledby', 'title-' + s.id);
    head.setAttribute('aria-describedby', 'cap-' + s.id);
    const title = document.createElement('span');
    title.className = 'section-title';
    title.id = 'title-' + s.id;
    title.textContent = s.title;
    const right = document.createElement('span');
    right.className = 'section-right';
    const cap = document.createElement('span');
    cap.className = 'section-caption';
    cap.id = 'cap-' + s.id;
    cap.textContent = s.caption;
    const chev = document.createElement('span');
    chev.className = 'section-chev';
    chev.setAttribute('aria-hidden', 'true');
    chev.textContent = '›';
    right.append(cap, chev);
    head.append(title, right);
    head.addEventListener('click', () => setSection(s.id, !sec.classList.contains('open')));

    const body = document.createElement('div');
    body.className = 'section-body';
    body.id = 'body-' + s.id;
    for (const [id, label] of s.rows) {
      const row = document.createElement('dl');
      row.className = 'row';
      const l = document.createElement('dt');
      l.className = 'label';
      l.textContent = label;
      const v = document.createElement('dd');
      v.className = 'value';
      v.id = 'info-' + id;
      v.textContent = NOT_TESTED.has(id) ? 'Not tested' : '…';
      row.append(l, v);
      if (id === 'localip') row.hidden = true; // shown only if Chrome reveals an address
      body.appendChild(row);
      if (id === 'netskope' || id === 'browser' || id === 'os' || id === 'timezone' || id === 'location') {
        const hint = document.createElement('div');
        hint.className = 'hint';
        hint.id = `info-${id}-hint`;
        hint.hidden = true;
        body.appendChild(hint);
      }
    }
    const h2 = document.createElement('h2');
    h2.className = 'section-h';
    h2.appendChild(head);
    sec.append(h2, body);
    root.appendChild(sec);
  }
  openSection('overview');
}

// Sections open and close independently; "Expand all" / "Collapse all" flips every one
function setSection(id, open) {
  const sec = $('sec-' + id);
  sec.classList.toggle('open', open);
  sec.querySelector('.section-head').setAttribute('aria-expanded', String(open));
  updateToggleAll();
}

function openSection(id) { setSection(id, true); }

function updateToggleAll() {
  const allOpen = SECTIONS.every((s) => $('sec-' + s.id).classList.contains('open'));
  const btn = $('toggle-all');
  btn.textContent = allOpen ? 'Collapse all' : 'Expand all';
  btn.setAttribute('aria-label', allOpen ? 'Collapse all sections' : 'Expand all sections');
}

const CAPTION_IDS = new Set(['browser', 'os', 'hardware', 'connect']);

function set(id, text, cls = '') {
  const el = $('info-' + id);
  if (!el) return;
  el.textContent = text;
  el.className = 'value' + (cls ? ' ' + cls : '');
  if (CAPTION_IDS.has(id)) updateCaptions();
}

function announce(text) {
  $('live').textContent = text;
}

// Keep each section header's summary in step with its values
function updateCaptions() {
  const t = (id) => $('info-' + id)?.textContent || '';
  const browser = t('browser').replace(/^Google /, '').replace(/(\d+)[\d.]*$/, '$1');
  const os = t('os').split(' · ')[0];
  const cap = $('cap-overview');
  if (browser && browser !== '…' && os && os !== '…') {
    // Each half takes the colour of its own note; "newer version" notes stay grey
    const part = (text, id) => {
      const span = document.createElement('span');
      span.textContent = text;
      const note = state.notes[id];
      if (note === 'note-bad') span.className = 'status-offline';
      else if (note === 'note-warn') span.className = 'status-warn';
      return span;
    };
    cap.replaceChildren(part(browser, 'browser'), ' · ', part(os, 'os'));
  }
  if (t('hardware') && t('hardware') !== '…') $('cap-device').textContent = t('hardware').replace(/ RAM$/, '');
  if (t('connect') && t('connect') !== '…') $('cap-page').textContent = t('connect');
}

function setFlag(text, cls = '') {
  const f = $('head-flag');
  f.textContent = text;
  f.className = 'flag' + (cls ? ' ' + cls : '');
}

// What needs attention, in order: offline, Netskope, then an out-of-date browser or OS
function problem() {
  if (!navigator.onLine) return 'offline';
  if (state.ns === false) return 'netskope';
  if (state.chromeStatus === 'warn' || state.chromeStatus === 'bad') return 'chrome';
  if (state.osStatus === 'warn' || state.osStatus === 'bad') return 'os';
  return null;
}

// The headline leads with what matters most; the bottom buttons and the checklist follow it
function renderHeadline() {
  const p = problem();
  let text;
  if (p === 'offline') text = "You\u2019re offline";
  else if (p === 'netskope') text = 'Netskope is off';
  else if (p === 'chrome') text = 'Update Chrome';
  else if (p === 'os') text = 'Update macOS';
  else if (state.ns === true) text = 'Ready to work';
  else text = "You\u2019re online";
  // Not shown on screen: the checklist rows carry the detail. It is the page heading for screen readers and goes into Copy details.
  $('head-status').textContent = text;
  renderChecklist();
  renderLast();
}

// The header icon buttons show their state by icon and by name (a label shows on hover and keyboard focus)
function iconState(btn, state, label) {
  btn.dataset.state = state;
  btn.setAttribute('aria-label', label);
  const tip = btn.querySelector('.hb-tip');
  if (tip) tip.textContent = label;
}


function ago(t) {
  const sec = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.round(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.round(sec / 3600)} h ago`;
  return 'yesterday';
}

function checkRows() {
  const online = navigator.onLine;
  const rows = [];
  rows.push(online ? { key: 'net', s: 'ok', label: 'Internet', detail: 'Connected' } : { key: 'net', s: 'bad', label: 'Internet', detail: 'Not connected' });

  const ns = { key: 'ns', label: 'Netskope', stale: state.stale.ns };
  if (!online) Object.assign(ns, { s: 'wait', detail: 'Waiting for internet', stale: false });
  else if (state.ns === true) Object.assign(ns, { s: 'ok', detail: state.nsDc ? `Connected \u00b7 ${state.nsDc}` : 'Connected' });
  else if (state.ns === false) {
    Object.assign(ns, { s: 'bad', detail: 'Not connected' });
  } else if (state.nsChecked) Object.assign(ns, { s: 'unk', detail: 'Status unavailable', act: { text: 'Try again', run: () => renderNetskope(true) } });
  else Object.assign(ns, { s: 'wait', detail: 'Checking…' });
  rows.push(ns);

  if (state.chromeKnown !== false) {
    const c = { key: 'chrome', label: 'Chrome', stale: state.stale.browser };
    if (state.chromeStatus === 'ok') Object.assign(c, { s: 'ok', detail: state.chromeDetail || 'Up to date' });
    else if (state.chromeStatus === 'warn') Object.assign(c, { s: 'warn', detail: state.chromeDetail || 'Update available' });
    else if (state.chromeStatus === 'bad') Object.assign(c, { s: 'bad', detail: state.chromeDetail || 'Out of date' });
    else if (state.chromeFailed) Object.assign(c, { s: 'unk', detail: "Couldn\u2019t check" });
    else Object.assign(c, { s: 'wait', detail: online ? 'Checking…' : 'Waiting for internet' });
    rows.push(c);
  }
  if (state.mac) {
    const o = { key: 'os', label: 'macOS', stale: state.stale.browser };
    const ver = state.mac;
    if (state.osStatus === 'ok' || state.osStatus === 'warn' || state.osStatus === 'bad') {
      // Status first, then the version, then when it came out (osDetail is the whole line)
      Object.assign(o, { s: state.osStatus, detail: state.osDetail || `Up to date \u00b7 ${ver}` });
    } else Object.assign(o, { s: 'wait', detail: ver });
    rows.push(o);
  }

  const sp = { key: 'speed', label: 'Speed' };
  if (testsRunning) Object.assign(sp, { s: 'wait', detail: 'Testing…' });
  else if (state.down != null) {
    const parts = [`${state.down} Mbps`];
    if (state.latency != null) parts.push(`${state.latency} ms`);
    const old = state.speedAt && Date.now() - state.speedAt > 60000;
    Object.assign(sp, { s: 'ok', detail: parts.join(' · ') + (old ? ` (${ago(state.speedAt)})` : '') });
  } else if (!online) Object.assign(sp, { s: 'wait', detail: 'Needs internet' });
  else Object.assign(sp, { s: 'none', detail: 'Not tested yet \u00b7 press \u25b6 at the top to run' });
  rows.push(sp);
  return rows;
}

function renderChecklist() {
  const rows = checkRows();
  drawRows($('checklist'), rows);
  // The Status heading: how many checks need the person, or all good once none are still checking
  const needs = rows.filter((r) => ['bad', 'warn', 'unk'].includes(r.s)).length;
  const note = $('status-note');
  note.textContent = needs ? `${needs} need${needs === 1 ? 's' : ''} you` : rows.some((r) => r.s === 'wait') ? '' : 'All good';
  note.classList.toggle('needs', needs > 0);
}

function drawRows(list, rows) {
  const focused = document.activeElement && list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  list.textContent = '';
  for (const r of rows) {
    const li = document.createElement('li');
    li.className = 'check' + (r.stale ? ' stale' : '');
    const ic = document.createElement('span');
    ic.className = 'check-ic ' + r.s;
    ic.setAttribute('aria-hidden', 'true');
    ic.textContent = { ok: '\u2713', bad: '\u00d7', warn: '!', unk: '!', none: '', wait: '\u00b7' }[r.s];
    const text = document.createElement('div');
    text.className = 'check-text';
    const label = document.createElement('div');
    label.className = 'check-label';
    label.textContent = r.label;
    const detail = document.createElement('div');
    detail.className = 'check-detail';
    detail.textContent = r.detail;
    text.append(label, detail);
    li.append(ic, text);
    if (r.act) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'check-act' + (r.key === 'ns' && r.s === 'bad' ? ' fill' : '');
      b.dataset.key = r.key;
      b.textContent = r.act.text;
      b.disabled = !!r.act.disabled;
      b.addEventListener('click', r.act.run);
      li.appendChild(b);
    }
    list.appendChild(li);
  }
  if (focused) list.querySelector(`[data-key="${focused}"]`)?.focus();
}

function renderLast() {
  const t = $('last-text');
  if (state.checking) t.textContent = 'Checking\u2026';
  else if (!state.checkedAt) t.textContent = '';
  else t.textContent = state.stale.ns && navigator.onLine ? `Checked ${ago(state.checkedAt)}. Updating\u2026` : `Checked ${ago(state.checkedAt)}`;
}

// The last result is kept, so reopening the popup shows it at once and refreshes behind it
const SNAP_MAX_AGE = 6 * 3600 * 1000;

function saveSnapshot() {
  try {
    chrome.storage.local.set({ lastCheck: {
      t: state.checkedAt, ns: state.ns, chrome: state.chromeStatus, chromeDetail: state.chromeDetail,
      os: state.osStatus, osLine: state.osDetail, down: state.down, latency: state.latency, speedAt: state.speedAt,
    } }).catch(() => {});
  } catch (e) { /* ignore */ }
}

function hydrate(snap) {
  if (!snap || !snap.t || Date.now() - snap.t > SNAP_MAX_AGE) return;
  state.checkedAt = snap.t;
  if (typeof snap.ns === 'boolean') { state.ns = snap.ns; state.stale.ns = true; }
  if (snap.chrome || snap.os) {
    state.chromeStatus = snap.chrome || null;
    state.chromeDetail = snap.chromeDetail || '';
    state.osStatus = snap.os || null;
    state.osDetail = snap.osLine || ''; // osDetail in older snapshots had no version in it: not reused
    state.stale.browser = true;
  }
  if (snap.down != null) { state.down = snap.down; state.latency = snap.latency ?? null; state.speedAt = snap.speedAt || snap.t; }
}

function updateSub() {
  const parts = [];
  if (state.down != null) parts.push(`${state.down} Mbps`);
  if (state.latency != null) parts.push(`${state.latency} ms`);
  renderHeadline();
  $('cap-network').textContent = parts.length ? parts.join(' · ') : 'Netskope, connection and speed';
}

const fmtBytes = (n) => (n / 1e9).toFixed(1) + ' GB';
const ms = (n) => Math.round(n) + ' ms';

// ─── Basic info ───────────────────────────────────────────────────

async function browserAndOs() {
  const u = navigator.userAgentData;
  if (!u) {
    set('browser', navigator.userAgent);
    set('os', navigator.platform || 'Not available');
    return;
  }
  const h = await u.getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'fullVersionList']);
  const list = h.fullVersionList || [];
  const b = list.find((x) => !/not.?a.?brand|chromium/i.test(x.brand)) || list[0];
  set('browser', b ? `${b.brand.replace(/^Google /, '')} ${b.version}` : navigator.userAgent);
  state.chrome = b && /^(Google )?Chrome$/i.test(b.brand) ? b.version : null;
  if (!state.chrome) state.chromeKnown = false;

  let os = u.platform;
  const ver = (h.platformVersion || '').replace(/\.0$/, '');
  if (u.platform === 'Windows') os = parseInt(ver, 10) >= 13 ? 'Windows 11' : 'Windows 10';
  else if (ver) os = `${u.platform} ${ver}`;
  const arch = [h.architecture, h.bitness && `${h.bitness}-bit`].filter(Boolean).join(' ');
  set('os', [os, arch].filter(Boolean).join(' · '));
  state.mac = u.platform === 'macOS' ? ver : null;
  state.chromePlatform = { macOS: 'mac', Windows: 'win64', Linux: 'linux' }[u.platform] || null;
  checkVersions();
}

// ─── Out-of-date checks ───────────────────────────────────────────

const ICONS = {
  // Triangle for warnings, octagon for "no longer supported"
  'note-warn': 'M12 3 22 20H2Z M12 10v4 M12 17v.5',
  'note-newer': 'M12 3 22 20H2Z M12 10v4 M12 17v.5',
  'note-bad': 'M8 2h8l6 6v8l-6 6H8l-6-6V8Z M12 7v6 M12 16.5v.5',
};

function noteIcon(cls) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[cls]);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('stroke-linecap', 'round');
  svg.appendChild(path);
  return svg;
}

function setNote(id, text, cls) {
  const h = $(`info-${id}-hint`);
  h.replaceChildren(noteIcon(cls), text);
  h.className = 'hint ' + cls;
  h.hidden = false;
  state.notes[id] = cls;
  renderHeadline();
  // The value takes the warning colour too ("newer version" stays neutral)
  if (cls === 'note-bad') $(`info-${id}`).classList.add('status-offline');
  else if (cls === 'note-warn') $(`info-${id}`).classList.add('status-warn');
  updateCaptions();
}

// Negative if a is older than b
function cmpVersion(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

// A new major version is listed by Google before Chrome offers it to everyone (staged rollout),
// so being one major behind only counts as "update available" once that version is this old.
const CHROME_GRACE_DAYS = 14;

async function checkChrome() {
  if (!state.chrome || !state.chromePlatform) { state.chromeKnown = false; return; }
  state.chromeKnown = true;
  await cacheReady;
  let latest = cacheGet('giffgaff-chrome-latest2'); // { v: version, since: ms when it first reached stable, or null }
  if (!latest) {
    const base = `https://versionhistory.googleapis.com/v1/chrome/platforms/${state.chromePlatform}/channels/stable/versions`;
    const { body } = await fetchBody(`${base}?pageSize=1`, {}, 'json');
    const v = body?.versions?.[0]?.version;
    if (!/^\d+(\.\d+)+$/.test(v || '')) return;
    let since = null;
    try {
      // The oldest release entry for this version is when it first went out
      const rel = (await fetchBody(`${base}/${v}/releases?orderBy=starttime%20asc&pageSize=1`, {}, 'json')).body;
      const t = Date.parse(rel?.releases?.[0]?.serving?.startTime);
      if (!Number.isNaN(t)) since = t;
    } catch (e) { /* no date: do not raise a warning on a guess */ }
    latest = { v, since };
    cacheSet('giffgaff-chrome-latest2', latest);
  }
  const behind = parseInt(latest.v, 10) - parseInt(state.chrome, 10);
  const ageDays = latest.since ? (Date.now() - latest.since) / 86400000 : null;
  state.chromeStatus = 'ok';
  state.chromeDetail = '';
  if (behind >= 2) {
    setNote('browser', `Out of date. Latest is ${latest.v}`, 'note-bad');
    state.chromeStatus = 'bad';
    state.chromeDetail = `Out of date. Latest is ${latest.v}`;
  } else if (behind === 1 && ageDays !== null && ageDays >= CHROME_GRACE_DAYS) {
    setNote('browser', `Update available (${latest.v})`, 'note-warn');
    state.chromeStatus = 'warn';
    state.chromeDetail = `Update available (${latest.v})`;
  } else if (behind === 1) {
    state.chromeDetail = `Up to date. ${parseInt(latest.v, 10)} is still rolling out`;
  }
}

// When a macOS release came out, short: "today", "3 days ago", "2 weeks ago", then the date ("15 Sept 2025")
function outWhen(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 14) return 'last week';
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  const d = new Date(t);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
// "out 3 days ago", or "out 15 Sept 2025" for older ones
const outPhrase = (iso) => { const w = outWhen(iso); return w ? `out ${w}` : ''; };

async function checkMac() {
  if (!state.mac) return;
  await cacheReady;
  let cycles = cacheGet('giffgaff-macos-cycles3');
  if (!cycles) {
    const { body } = await fetchBody('https://endoflife.date/api/macos.json', {}, 'json');
    if (!Array.isArray(body)) return;
    cycles = body.map((x) => ({ cycle: String(x.cycle), latest: String(x.latest), eol: x.eol, released: x.releaseDate || '', latestOut: x.latestReleaseDate || '' }));
    cacheSet('giffgaff-macos-cycles3', cycles);
  }
  const major = String(parseInt(state.mac, 10));
  const entry = cycles.find((x) => x.cycle === major);
  if (!entry) return;
  const ended = entry.eol === true || (typeof entry.eol === 'string' && Date.parse(entry.eol) < Date.now());
  state.osStatus = 'ok';
  state.osDetail = '';
  if (ended) {
    setNote('os', 'Out of date, no longer supported', 'note-bad');
    state.osStatus = 'bad';
    state.osDetail = `Out of date \u00b7 ${state.mac} \u00b7 no longer supported`;
  } else {
    const newest = Math.max(...cycles.map((x) => parseInt(x.cycle, 10)).filter(Number.isFinite));
    const newerEntry = newest > parseInt(major, 10) ? cycles.find((x) => parseInt(x.cycle, 10) === newest) : null;
    const newer = newerEntry ? `macOS ${newest}` : null;
    const newerOut = newerEntry && outWhen(newerEntry.released) ? `${newer} came out ${outWhen(newerEntry.released)}` : (newer ? `${newer} is also out` : '');
    const latestOut = outPhrase(entry.latestOut);
    if (cmpVersion(state.mac, entry.latest) < 0) {
      setNote('os', `Update to ${entry.latest}${latestOut ? `, ${latestOut}` : ''}${newer ? `. ${newerOut}` : ''}`, 'note-warn');
      state.osStatus = 'warn';
      state.osDetail = `Update available \u00b7 ${state.mac} \u2192 ${entry.latest}${latestOut ? ` \u00b7 ${latestOut}` : ''}`;
    } else {
      // On the newest update: say when it came out ("Up to date · out 3 days ago")
      const mine = cmpVersion(state.mac, entry.latest) === 0 ? latestOut : '';
      state.osDetail = `Up to date \u00b7 ${state.mac}${mine ? ` \u00b7 ${mine}` : ''}${newer ? `\n${newerOut}` : ''}`;
      if (newer) setNote('os', `Newer version available (${newer}${newerEntry.released ? `, ${outPhrase(newerEntry.released)}` : ''})`, 'note-newer');
    }
  }
}

// Any failure here just leaves the rows without a note
async function checkVersions() {
  const results = await Promise.allSettled([checkChrome(), checkMac()]);
  if (results[0].status === 'rejected') { state.chromeFailed = true; logProblem('Chrome version check', results[0].reason); }
  if (results[1].status === 'rejected') logProblem('macOS version check', results[1].reason);
  state.stale.browser = false;
  saveSnapshot();
  renderHeadline();
}

function renderConnection() {
  const c = navigator.connection;
  if (!c) return set('connection', 'Not available');
  const parts = [];
  if (c.type) parts.push(c.type);
  if (c.effectiveType) parts.push(c.effectiveType);
  if (c.downlink != null) parts.push(`${c.downlink} Mbps est.`);
  if (c.rtt != null) parts.push(`${c.rtt} ms RTT`);
  if (c.saveData) parts.push('data saver');
  set('connection', parts.join(' · ') || 'Not available');
}

function renderOnline() {
  const online = navigator.onLine;
  renderHeadline();
  const btn = $('speed-test-btn');
  if (!testsRunning) {
    btn.disabled = !online;
    iconState(btn, online ? 'ready' : 'offline', online ? 'Run all checks' : 'Offline: reconnect to run checks');
  }
  $('offline-hint').hidden = online;
}

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    return String(raw).replace(/^ANGLE \(/, '').replace(/\)$/, '').replace(/ANGLE \w+ Renderer: /, '');
  } catch (e) {
    return 'Not available';
  }
}

async function renderDevice() {
  const mem = navigator.deviceMemory;
  set('hardware', [`${navigator.hardwareConcurrency} threads`, mem && `${mem}${mem >= 8 ? '+' : ''} GB RAM`].filter(Boolean).join(' · '));
  set('gpu', gpuName());
  set('screen', `${screen.width}×${screen.height} @${window.devicePixelRatio}x`);
  set('language', (navigator.languages || [navigator.language]).join(', '));
  try {
    const b = await navigator.getBattery();
    set('battery', `${Math.round(b.level * 100)}% · ${b.charging ? 'charging' : 'on battery'}`);
  } catch (e) {
    set('battery', 'Not available');
  }
  try {
    const est = await navigator.storage.estimate();
    set('storage', fmtBytes(est.quota));
  } catch (e) {
    set('storage', 'Not available');
  }
}

function renderBasics() {
  set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
  renderConnection();
  renderOnline();
}

// ─── Fetch helpers ────────────────────────────────────────────────

// Fetch with a timeout (covers reading the body too) and an HTTP status check.
async function fetchBody(url, opts = {}, read = 'text', timeoutMs = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, cache: 'no-store', signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { res, body: await res[read]() };
  } finally {
    clearTimeout(timer);
  }
}

// Short-lived cache so reopening the popup doesn't re-send the user's IP to the lookup sites each time.
// Kept in session storage (cleared when Chrome closes), read once when the popup opens.
const CACHE_MS = 5 * 60 * 1000;
let CACHE = {};
const cacheReady = chrome.storage.session.get('ggCache').then(({ ggCache }) => { CACHE = ggCache && typeof ggCache === 'object' ? ggCache : {}; }).catch(() => {});
try { ['giffgaff-ipinfo', 'giffgaff-chrome-latest2', 'giffgaff-macos-cycles', 'giffgaff-macos-cycles3', 'giffgaff-netskope'].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* the old localStorage cache, before v1.159 */ }
const cacheSave = () => chrome.storage.session.set({ ggCache: CACHE }).catch(() => {});
function cacheGet(key, ttl = CACHE_MS) {
  const c = CACHE[key];
  return c && Date.now() - c.t < ttl ? c.v : null;
}
function cacheSet(key, v) { CACHE[key] = { t: Date.now(), v }; cacheSave(); }
function cacheDrop(...keys) { for (const k of keys) delete CACHE[k]; cacheSave(); }

// ─── Netskope ─────────────────────────────────────────────────────

// Edit STEERED_PATTERN once you've seen the page's wording while Netskope is on.
const STEERED_PATTERN = /you are using a netskope/i;
// Netskope status flips as soon as the client is toggled, so keep its cache short
const NETSKOPE_CACHE_MS = 5 * 1000;

async function netskopeStatus(fresh = false) {
  if (fresh) {
    cacheDrop('giffgaff-netskope');
  }
  await cacheReady;
  const cached = cacheGet('giffgaff-netskope', NETSKOPE_CACHE_MS);
  if (cached) return cached;
  if (!nsInflight) nsInflight = fetchNetskope().finally(() => { nsInflight = null; });
  return nsInflight;
}

let nsInflight = null;
async function fetchNetskope() {
  const { body: html } = await fetchBody('https://notskope.com/');
  // One line per table cell, so adjacent cells can't run together
  const lines = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  const grab = (re) => lines.map((l) => l.match(re)?.[1]).find(Boolean) ?? null;
  // Bold/inline tags split sentences across lines, so match phrases on one flat string
  const text = lines.join(' ');
  let steered = null;
  if (/not steering/i.test(text)) steered = false;
  else if (STEERED_PATTERN.test(text)) steered = true;
  // "data center in London, United Kingdom (LON2)" -> "London (LON2)"
  const dcm = text.match(/data cent(?:er|re) in\s+([^,(]+?)\s*(?:,[^(]*)?\(([A-Z0-9]{2,8})\)/i);
  const result = {
    steered,
    dc: dcm ? `${dcm[1].trim()} (${dcm[2]})` : null,
    ip: grab(/source IP address is\s+(.+)$/i),
    xff: grab(/XFF IP address is\s+(.+)$/i),
  };
  cacheSet('giffgaff-netskope', result);
  return result;
}

// Behind Netskope, the site sees Netskope's address; the XFF header carries your own.
// Without Netskope, the source address is already yours.
const isIp = (v) => {
  v = v || '';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return v.split('.').every((n) => Number(n) <= 255);
  return /^[0-9a-f:.]+$/i.test(v) && v.includes(':') && v.length <= 45;
};
function addresses(r) {
  const src = isIp((r.ip || '').trim()) ? r.ip.trim() : null;
  const first = (r.xff || '').split(',')[0].trim();
  const xff = isIp(first) ? first : null;
  // Behind Netskope with no usable XFF: the source is Netskope's, and your own address is unknown
  if (r.steered === true) return { mine: xff, netskope: src };
  return { mine: src, netskope: null };
}

function renderSites() {
  const body = $('body-page');
  const head = document.createElement('div');
  head.className = 'sub-head';
  head.textContent = `Tip sites (${TIP_SITES.length})`;
  const list = document.createElement('ul');
  list.className = 'site-list';
  list.id = 'site-list';
  for (const s of TIP_SITES) {
    const li = document.createElement('li');
    li.className = 'site';
    li.dataset.url = s.url;
    const host = document.createElement('span');
    host.className = 'site-host';
    host.textContent = s.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const msg = document.createElement('span');
    msg.className = 'site-msg';
    msg.textContent = s.help ? `${s.message} | ${s.help}` : s.message;
    li.append(host, msg);
    list.appendChild(li);
  }
  body.append(head, list);
}

function markCurrentSite(href) {
  const match = TIP_SITES.find((s) => href.startsWith(s.url));
  if (!match) return;
  const li = [...document.querySelectorAll('#site-list .site')].find((x) => x.dataset.url === match.url);
  if (!li) return;
  li.classList.add('current');
  const flag = document.createElement('span');
  flag.className = 'tab-flag';
  flag.textContent = 'This tab';
  li.querySelector('.site-host').appendChild(flag);
  $('site-list').prepend(li);
}

// A failed lookup says what failed and offers a retry
function showRetry(id, message, retry) {
  logProblem(id === 'netskope' ? 'Netskope check' : id === 'location' ? 'Location check' : id, message).then(renderProblems);
  const h = $(`info-${id}-hint`);
  h.className = 'hint';
  h.textContent = `${message} `;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'retry';
  b.textContent = 'Try again';
  b.addEventListener('click', () => { h.textContent = 'Checking…'; retry(); });
  h.appendChild(b);
  h.hidden = false;
}

function setHint(text) {
  const h = $('info-netskope-hint');
  h.textContent = text;
  h.hidden = false;
}

let currentSettings = { ...SETTINGS_DEFAULTS };

async function renderNetskope(fresh = false) {
  try {
    const r = await netskopeStatus(fresh);
    state.ns = r.steered;
    state.nsDc = r.steered === true && r.dc ? r.dc : null;
    state.nsChecked = true;
    state.stale.ns = false;
    state.checkedAt = Date.now();
    if (r.steered === true) {
      set('netskope', r.dc ? `Connected \u00b7 ${r.dc}` : 'Connected', 'status-online');
      setFlag('Connected', 'flag-ok');
      setHint('notskope.com is going through Netskope.');
    } else if (r.steered === false) {
      set('netskope', 'Not connected', 'status-warn');
      setFlag('Not connected', 'flag-warn');
      setHint("This check covers notskope.com only. Other sites may be handled differently.");
    } else {
      set('netskope', 'Not available');
      setFlag('Netskope unknown');
      setHint("The check page gave an answer this extension doesn\u2019t recognise.");
    }
    const a = addresses(r);
    set('ip', a.mine || 'Not available');
    set('nsip', a.netskope || (r.steered === false ? 'Not in use' : 'Not available'));
  } catch (e) {
    state.ns = null;
    state.nsChecked = true;
    state.stale.ns = false;
    set('netskope', 'Not available');
    set('ip', 'Not available');
    set('nsip', 'Not available');
    setFlag('Netskope unavailable');
    showRetry('netskope', "Couldn\u2019t reach notskope.com.", () => renderNetskope(true));
  }
  if (state.ns !== null) saveSnapshot();
  renderHeadline();
}

// Chrome hides local IPs behind random .local names unless the browser is
// configured to allow them, so this often finds nothing.
function localIps(timeout = 2000) {
  return new Promise((resolve) => {
    const ips = new Set();
    let done = false;
    const pc = new RTCPeerConnection({ iceServers: [] });
    const finish = () => {
      if (done) return;
      done = true;
      pc.close();
      resolve([...ips]);
    };
    pc.createDataChannel('x');
    pc.onicecandidate = (e) => {
      if (!e.candidate) return finish();
      const m = e.candidate.candidate.match(/ (\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]{3,}) \d+ typ/i);
      if (m) ips.add(m[1]);
    };
    pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(finish);
    setTimeout(finish, timeout);
  });
}

async function renderLocalIp() {
  try {
    const ips = await localIps();
    if (ips.length) {
      set('localip', ips.join(', '));
      $('info-localip').parentElement.hidden = false;
    }
  } catch (e) {
    // leave the row hidden
  }
}

// ─── ISP (ipinfo.io) ──────────────────────────────────────────────

async function renderIsp() {
  try {
    let mine = null;
    try { mine = addresses(await netskopeStatus()).mine; } catch (e) { /* fall back to the address ipinfo sees */ }
    await cacheReady;
    const c = cacheGet('giffgaff-ipinfo');
    let d = c && c.d && c.for === mine ? c.d : null;
    if (!d) {
      const url = mine ? `https://ipinfo.io/${encodeURIComponent(mine)}/json` : 'https://ipinfo.io/json';
      d = (await fetchBody(url, {}, 'json')).body;
      cacheSet('giffgaff-ipinfo', { for: mine, d });
    }
    $('info-location-hint').hidden = true;
    const org = d.org || 'Not available';
    set('isp', /netskope/i.test(org) ? `${org} (Netskope egress)` : org);
    set('location', [d.city, d.region, d.country].filter(Boolean).join(', ') || 'Not available');
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (d.timezone && d.timezone !== tz) {
      const h = $('info-timezone-hint');
      h.textContent = `IP says ${d.timezone}`;
      h.hidden = false;
    }
  } catch (e) {
    set('isp', 'Not available');
    set('location', 'Not available');
    showRetry('location', "Couldn\u2019t reach ipinfo.io.", () => {
      cacheDrop('giffgaff-ipinfo');
      renderIsp();
    });
  }
}

// ─── Active tab (via content.js) ──────────────────────────────────

// Runs inside the active tab (allowed by activeTab when the popup is opened from the toolbar icon)
function pageInfo() {
  const n = performance.getEntriesByType('navigation')[0];
  let nav = null;
  if (n) {
    const tls = n.secureConnectionStart > 0 ? n.connectEnd - n.secureConnectionStart : 0;
    nav = {
      dns: n.domainLookupEnd - n.domainLookupStart,
      tcp: n.connectEnd - n.connectStart - tls,
      tls,
      ttfb: n.responseStart - n.requestStart,
    };
  }
  return { host: location.hostname, href: location.href, vw: innerWidth, vh: innerHeight, nav };
}

async function renderPage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result: r }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageInfo });
    set('pagehost', r.host);
    if (r.href) markCurrentSite(r.href);
    set('viewport', `${r.vw}×${r.vh}`);
    if (!r.nav) {
      set('connect', 'Not available');
      set('ttfb', 'Not available');
      return;
    }
    const { dns, tcp, tls, ttfb } = r.nav;
    set('connect', dns + tcp + tls === 0 ? 'Connection reused' : `${Math.round(dns)} / ${Math.round(tcp)} / ${Math.round(tls)} ms`);
    set('ttfb', ms(ttfb));
  } catch (e) {
    for (const id of ['pagehost', 'viewport', 'connect', 'ttfb']) set(id, 'Not available on this page');
  }
}

// ─── Tests ────────────────────────────────────────────────────────

const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

async function latencyAndDrift() {
  const times = [];
  let serverMs = null;
  let localAtReply = null;
  for (let i = 0; i < 9; i++) {
    const t = performance.now();
    const { res: r } = await fetchBody(`${CF}/__down?bytes=0`, {}, 'arrayBuffer', 10000);
    const rtt = performance.now() - t;
    if (i > 0) times.push(rtt); // first request pays connection setup
    const d = r.headers.get('date');
    if (d) {
      serverMs = Date.parse(d);
      localAtReply = Date.now() - rtt / 2;
    }
  }
  const jitter = times.slice(1).reduce((s, v, i) => s + Math.abs(v - times[i]), 0) / (times.length - 1);
  state.latency = Math.round(median(times));
  set('latency', ms(state.latency));
  set('jitter', ms(jitter));
  if (serverMs != null) {
    // Date header has 1 s resolution, so add 0.5 s to the server time
    const drift = Math.round((localAtReply - (serverMs + 500)) / 1000);
    const txt = drift === 0 ? 'In sync' : `${drift > 0 ? '+' : ''}${drift} s (${drift > 0 ? 'ahead' : 'behind'})`;
    set('drift', txt, Math.abs(drift) >= 30 ? 'status-offline' : Math.abs(drift) >= 5 ? 'status-warn' : 'status-online');
  } else {
    set('drift', 'Not available');
  }
}

// Reads the 10 MB as it arrives, so the speed so far can be shown while it downloads (the warp Easter egg uses it)
async function download(onLive) {
  const bytes = 10_000_000;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const t = performance.now();
    const res = await fetch(`${CF}/__down?bytes=${bytes}`, { cache: 'no-store', signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.byteLength;
      const secs = (performance.now() - t) / 1000;
      if (onLive && secs > 0.05) onLive((got * 8) / secs / 1e6);
    }
    state.down = ((got * 8) / ((performance.now() - t) / 1000) / 1e6).toFixed(1);
    set('down', `${state.down} Mbps`);
  } finally {
    clearTimeout(timer);
  }
}

async function upload() {
  const bytes = 5_000_000;
  const t = performance.now();
  await fetchBody(`${CF}/__up`, { method: 'POST', body: new Uint8Array(bytes) }, 'arrayBuffer', 30000);
  state.up = ((bytes * 8) / ((performance.now() - t) / 1000) / 1e6).toFixed(1);
  set('up', `${state.up} Mbps`);
}

let testsRunning = false;

// hooks (optional, for the warp Easter egg): phase(name) as each test starts, live(mbps) during the download
async function runTests(hooks = {}) {
  const phase = hooks.phase || (() => {});
  const btn = $('speed-test-btn');
  testsRunning = true;
  btn.disabled = true;
  iconState(btn, 'busy', 'Checking\u2026');
  renderHeadline();
  for (const id of NOT_TESTED) set(id, 'Testing…');
  const got = { latency: null, down: null, up: null }; // this run's results only
  try {
    phase('ping');
    await latencyAndDrift();
    got.latency = state.latency;
  } catch (e) {
    ['latency', 'jitter', 'drift'].forEach((x) => set(x, 'Test failed'));
  }
  try {
    phase('down');
    await download(hooks.live);
    got.down = state.down;
  } catch (e) {
    set('down', 'Test failed');
  }
  try {
    phase('up');
    await upload();
    got.up = state.up;
  } catch (e) {
    set('up', 'Test failed');
  }
  if (state.down != null) state.speedAt = Date.now();
  testsRunning = false;
  updateSub();
  saveSnapshot();
  announce(state.down != null ? `Tests finished. Download ${state.down} megabits per second.` : 'Some checks couldn\u2019t finish. Press \u25b6 at the top to try again.');
  btn.disabled = !navigator.onLine;
  iconState(btn, navigator.onLine ? 'ready' : 'offline', navigator.onLine ? 'Run all checks' : 'Offline: reconnect to run checks');
  return got;
}

// ─── Recent problems (last 50, this Chrome session) ────────────
async function loadProblems() {
  try { const { ggProblems } = await chrome.storage.session.get('ggProblems'); return Array.isArray(ggProblems) ? ggProblems : []; } catch (e) { return []; }
}
const problemLine = (p) => `${new Date(p.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} ${p.where}: ${p.msg}`;
let problemsCache = [];
async function renderProblems() {
  const list = await loadProblems();
  problemsCache = list;
  const ul = $('problems-list');
  ul.textContent = '';
  $('problems-n').textContent = list.length ? `(${list.length})` : '';
  $('problems-copy').hidden = !list.length;
  $('problems-clear').hidden = !list.length;
  if (!list.length) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = 'Nothing has gone wrong since Chrome opened.';
    ul.append(li);
    return;
  }
  for (const p of list) {
    const li = document.createElement('li');
    const tm = document.createElement('time');
    tm.dateTime = new Date(p.t).toISOString();
    tm.textContent = new Date(p.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    li.append(tm, `${p.where}: ${p.msg}`);
    ul.append(li);
  }
}
$('problems-copy').addEventListener('click', async () => {
  const list = await loadProblems();
  try { await navigator.clipboard.writeText(['giffgaff Assistant: recent problems', ...list.map(problemLine)].join('\n')); announce('Problems copied'); $('problems-copy').textContent = 'Copied'; } catch (e) { announce('Couldn\u2019t copy. Select the text and press Ctrl+C.'); }
  setTimeout(() => { $('problems-copy').textContent = 'Copy for IT'; }, 2000);
});
$('problems-clear').addEventListener('click', async () => {
  try { await chrome.storage.session.remove('ggProblems'); } catch (e) { /* ignore */ }
  announce('Problems cleared');
  renderProblems();
  $('problems-h').focus();
});
renderProblems();

// ─── Copy details ─────────────────────────────────────────────────

function detailsText() {
  const lines = [
    `giffgaff Assistant v${chrome.runtime.getManifest().version}`,
    $('head-status').textContent,
    `Netskope: ${$('head-flag').textContent}`,
    '',
  ];
  for (const s of SECTIONS) {
    lines.push(`[${s.title}]`);
    for (const [id, label] of s.rows) {
      if ($('info-' + id).parentElement.hidden) continue;
      const note = $(`info-${id}-hint`);
      const extra = note && !note.hidden && ['browser', 'os', 'timezone'].includes(id) ? ` (${note.textContent})` : '';
      lines.push(`${label}: ${$('info-' + id).textContent}${extra}`);
    }
    lines.push('');
  }
  if (problemsCache.length) lines.push('[Recent problems]', ...problemsCache.slice(0, 10).map(problemLine), '');
  return lines.join('\n').trim();
}

async function copyDetails() {
  const btn = $('copy-btn');
  try {
    await navigator.clipboard.writeText(detailsText());
    iconState(btn, 'done', 'Copied');
    announce('Details copied to clipboard');
  } catch (e) {
    iconState(btn, 'idle', 'Couldn\u2019t copy');
    announce('Couldn\u2019t copy. Select the text and press Ctrl+C.');
  }
  setTimeout(() => { iconState(btn, 'idle', 'Copy details for IT'); }, 2000);
}

// ─── Init ─────────────────────────────────────────────────────────

function checkAgain() {
  state.checking = true;
  renderLast();
  cacheDrop('giffgaff-ipinfo', 'giffgaff-chrome-latest2', 'giffgaff-macos-cycles3');
  return Promise.allSettled([renderNetskope(true), renderIsp(), checkVersions()]).then(() => {
    state.checking = false;
    renderHeadline();
    announce('Checks updated');
  });
}

// ---- While you share: which private tabs are open (shown here, never on the shared page) ----
async function renderShare() {
  const box = $('share-card');
  let v = null;
  try { v = (await chrome.storage.session.get('ggShareNames')).ggShareNames; } catch (e) { /* ignore */ }
  if (!v || !Array.isArray(v.hosts) || !v.hosts.length || Date.now() - v.t > 12 * 3600 * 1000) { box.hidden = true; return; }
  box.textContent = '';
  const head = document.createElement('div');
  head.className = 'sc-h';
  head.textContent = 'You are sharing. Private sites open in other tabs:';
  const ul = document.createElement('ul');
  ul.className = 'sc-list';
  for (const h of v.hosts) { const li = document.createElement('li'); li.textContent = h; ul.append(li); }
  if (v.more) { const li = document.createElement('li'); li.textContent = `and ${v.more} more`; ul.append(li); }
  const note = document.createElement('div');
  note.className = 'sc-h';
  note.textContent = 'Switching to them shows them to everyone.';
  box.append(head, ul, note);
  box.hidden = false;
}

// ---- This site: add it as a sharing site or a private site with one tap ----
async function renderThisSite() {
  const box = $('site-card');
  let tab = null;
  try { [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); } catch (e) { /* no tab */ }
  let host = '';
  try { const u = new URL((tab && tab.url) || ''); if (u.protocol === 'https:') host = u.hostname; } catch (e) { /* not a web page */ }
  if (!host || !shieldValid(host)) { box.hidden = true; return; }
  const st = await siteState(host);
  box.textContent = '';
  const head = document.createElement('div');
  head.className = 'sc-h';
  head.append('This site: ');
  const hb = document.createElement('b');
  hb.textContent = host;
  head.append(hb);
  box.append(head);
  // Okta sign-in guard: why the password box is (or isn't) blocked here. The guard sets a red × on the tab
  // when it has actually blocked a sign-in form, so that is the source of truth for "blocked".
  const gs = await getSettings();
  let blockedHere = false;
  try { const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); blockedHere = tab && (await chrome.action.getBadgeText({ tabId: tab.id })) === '\u00d7'; } catch (e) { /* ignore */ }
  const ol = gs.oktaGuard ? await window.__ggOkta.read() : null;
  const okHere = !!ol && ol.all.has(host);
  if (ol && (blockedHere || (okHere && isOktaHost(host)))) {
    const ok = !blockedHere;
    const r = document.createElement('div');
    r.className = 'sc-row';
    const ic = document.createElement('span');
    ic.className = 'check-ic ' + (ok ? 'ok' : 'bad');
    ic.setAttribute('aria-hidden', 'true');
    ic.textContent = ok ? '✓' : '×';
    const t = document.createElement('span');
    t.className = 'sc-txt';
    t.append(ok ? 'Okta sign-in approved' : 'Okta sign-in blocked');
    const sm = document.createElement('small');
    // Say who decided, so the wording matches what Settings lets you do
    const why = ol.twins.includes(host) ? 'Approved by IT (admin console). This page can take your password.' : 'Approved by IT. This page can take your password.';
    sm.textContent = ok ? why : 'Not on the approved list. Only IT can add pages.';
    t.append(sm);
    r.append(ic, t);
    box.append(r);
    box.classList.toggle('is-blocked', !ok);
  } else box.classList.remove('is-blocked');
  // Which Settings entry covers this site when it is not listed by its own name
  const coveredBy = async (kind) => {
    if (kind === 'watch') return ((await loadList()).find(({ d }) => host.endsWith('.' + d)) || {}).d || '';
    return (((await getSettings())[listKey[kind]]) || []).find((e) => shieldValid(e) && shareMatch(e, host)) || '';
  };
  const what = { watch: 'sites you share on', hide: 'sites hidden while you share', blur: 'sites to blur' };
  const row = async (kind, title, sub, on, exact) => {
    const r = document.createElement('div');
    r.className = 'sc-row';
    // State is the round icon on the left (as in the checks above); the right side is always one button
    const ic = document.createElement('span');
    ic.className = 'check-ic ' + (on ? 'ok' : 'off');
    ic.setAttribute('aria-hidden', 'true');
    ic.textContent = on ? '\u2713' : '';
    const t = document.createElement('span');
    t.className = 'sc-txt';
    t.append(title);
    const sm = document.createElement('small');
    sm.textContent = on ? `On for this site. ${sub}` : sub;
    if (on && !exact) {
      const by = await coveredBy(kind);
      sm.textContent = by ? `On through ${by} in Settings.` : `On through Settings. ${sub}`;
    }
    t.append(sm);
    r.append(ic, t);
    if (on) {
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'sc-btn sc-rm';
      rm.textContent = 'Remove';
      if (exact) {
        rm.setAttribute('aria-label', `Remove ${host} from ${what[kind]}`);
        rm.addEventListener('click', async () => { await uncommitSite(kind, host); announce('Removed'); renderThisSite(); });
      } else {
        rm.disabled = true;
        rm.title = 'Change this in Settings';
      }
      r.append(rm);
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-btn sc-add';
      b.textContent = 'Add';
      b.setAttribute('aria-label', `Add ${host} to ${what[kind]}`);
      b.addEventListener('click', () => addThisSite(kind, host, b));
      r.append(b);
    }
    return r;
  };
  box.append(await row('watch', 'Name my private tabs when I share here', 'Lists your other private tabs when you share from this site', st.watch, st.watchExact));
  box.append(await row('hide', 'Hide this site while I share', 'Hidden in other tabs, and named in the share note', st.hide, st.hideExact));
  box.append(await row('blur', 'Blur this site when I step away', 'Blurs the page after a while without mouse or keys', st.blur, st.blurExact));
  box.hidden = false;
}

async function addThisSite(kind, host, btn) {
  btn.disabled = true;
  try {
    const s = await getSettings();
    let ask = null;
    if (kind === 'watch') ask = { permissions: ['tabs'], origins: watchOrigins(host) };
    else if ((kind === 'blur' && s.shoulderShield) || (kind === 'hide' && s.hidePrivateTabs)) ask = { origins: [shieldPattern(host)] };
    if (ask) {
      // Chrome's prompt can close this popup. The background finishes the add if it does.
      try { await chrome.storage.session.set({ ggPending: { kind, host, t: Date.now() } }); } catch (e) { /* ignore */ }
      let ok = false;
      try { ok = await chrome.permissions.request(ask); } catch (e) { ok = false; }
      if (!ok) { try { await chrome.storage.session.remove('ggPending'); } catch (e) { /* ignore */ } announce('Chrome access wasn\u2019t given, so nothing was added.'); btn.disabled = false; return; }
    }
    await commitSite(kind, host);
    try { await chrome.storage.session.remove('ggPending'); } catch (e) { /* ignore */ }
    announce(kind === 'watch' ? `Your private tabs will be named when you share on ${host}` : kind === 'hide' ? `${host} is now hidden while you share` : `${host} is now blurred when you step away`);
  } catch (e) { btn.disabled = false; return; }
  renderThisSite();
}

// ---- Service status: a section using the same icons as the checks ----
const agoText = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m === 1 ? '1 min ago' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};
let statusOpenedByUser = null; // null until the person opens or closes the section themselves
// 12:40, or "14 Dec, 12:40" when it isn't today
function clockText(t) {
  const d = new Date(t);
  const hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? hm : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${hm}`;
}

async function renderStatus() {
  const wrap = $('status-wrap');
  if (!currentSettings.serviceStatus) { wrap.hidden = true; return; }
  let host = '';
  try { const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); const u = new URL((tab && tab.url) || ''); if (u.protocol === 'https:') host = u.hostname; } catch (e) { /* not a web page */ }
  let res = null;
  try { res = await chrome.runtime.sendMessage({ type: 'gg-status-popup', host }); } catch (e) { /* background asleep */ }
  if (!res || !res.on) { wrap.hidden = true; return; }
  const feeds = (res.feeds || []).filter((f) => f.here || f.live.length || f.stale);
  if (!feeds.length) { wrap.hidden = true; return; }
  const incidents = feeds.reduce((n, f) => n + f.live.length, 0);
  const unreachable = feeds.filter((f) => f.stale).length;
  const sum = $('status-sum');
  sum.textContent = incidents ? (incidents === 1 ? '1 incident' : `${incidents} incidents`) : unreachable ? 'Can\u2019t check' : 'No issues';
  sum.className = 'sec-sum ' + (incidents ? 'warn' : unreachable ? 'unk' : 'ok');
  const list = $('status-list');
  list.textContent = '';
  for (const f of feeds) {
    const live = f.live[0];
    const li = document.createElement('li');
    li.className = 'check st-check';
    const ic = document.createElement('span');
    const s = live ? 'warn' : f.stale ? 'unk' : 'ok';
    ic.className = 'check-ic ' + s;
    ic.setAttribute('aria-hidden', 'true');
    ic.textContent = s === 'ok' ? '\u2713' : '!';
    const text = document.createElement('div');
    text.className = 'check-text';
    const label = document.createElement('div');
    label.className = 'check-label';
    label.textContent = f.name;
    const detail = document.createElement('div');
    detail.className = 'check-detail';
    detail.textContent = live ? live.title + (f.live.length > 1 ? ` (+${f.live.length - 1} more)` : '')
      : f.stale ? `Can\u2019t reach ${f.name}\u2019s status feed since ${clockText(f.failSince)}.` : 'No issues';
    text.append(label, detail);
    if (live) {
      const u = live.updates[0] || live;
      const upd = document.createElement('div');
      upd.className = 'check-detail st-upd';
      const b = document.createElement('b');
      b.textContent = u.label;
      upd.append(b, ` ${u.when}${u.text ? ' \u00b7 ' + (u.text.length > 120 ? u.text.slice(0, 117) + '\u2026' : u.text) : ''}`);
      text.append(upd);
      if (f.here) {
        const why = document.createElement('div');
        why.className = 'check-detail';
        why.textContent = `If ${f.name} isn\u2019t working for you, this is probably why.`;
        text.append(why);
      }
    } else if (f.stale && f.lastKnown.length) {
      const k = f.lastKnown[0];
      const u = (k.updates && k.updates[0]) || k;
      const last = document.createElement('div');
      last.className = 'check-detail';
      last.textContent = `Last known: ${k.title}${u.label ? ` (${u.label}${u.when ? ', ' + u.when : ''})` : ''}. It may be over.`;
      text.append(last);
    } else if (f.lastDone) {
      const last = document.createElement('div');
      last.className = 'check-detail';
      last.textContent = `Last incident: ${f.lastDone.title}`;
      text.append(last);
    }
    // "Checked" only when it's getting old, so it isn't repeated under every list
    if (f.t && Date.now() - f.t > 5 * 60000) {
      const ck = document.createElement('div');
      ck.className = 'check-detail';
      ck.textContent = `Checked ${agoText(f.t)}${f.error ? ' \u00b7 ' + f.error : ''}`;
      text.append(ck);
    }
    li.append(ic, text);
    if (live && live.link) {
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'check-act';
      go.textContent = 'See status';
      go.setAttribute('aria-label', `See ${f.name} status`);
      go.addEventListener('click', () => { chrome.tabs.create({ url: live.link }); window.close(); });
      li.append(go);
    }
    list.append(li);
  }
  // Opens by itself during an incident, unless the person has opened or closed it
  const open = statusOpenedByUser ?? incidents > 0;
  $('status-toggle').setAttribute('aria-expanded', String(open));
  $('status-sec').hidden = !open;
  wrap.hidden = false;
}

async function init() {
  let store = {};
  await ensureDefaults();
  try { store = await chrome.storage.local.get(['settings', 'lastCheck']); } catch (e) { /* defaults */ }
  currentSettings = { ...SETTINGS_DEFAULTS, ...(store.settings || {}) };
  applyTheme(currentSettings.theme);
  hydrate(store.lastCheck);
  build();
  renderSites();
  renderBasics();
  renderHeadline();
  renderThisSite();
  renderStatus();
  browserAndOs();
  renderDevice();
  renderNetskope();
  renderLocalIp();
  renderIsp();
  renderPage();
}

window.addEventListener('online', () => { renderBasics(); announce("You\u2019re back online."); });
window.addEventListener('offline', () => { renderBasics(); announce("You\u2019re offline. Reconnect to Wi-Fi."); });
navigator.connection?.addEventListener('change', renderBasics);
// One button re-runs everything: the connection checks and the speed test
$('speed-test-btn').addEventListener('click', () => { checkAgain(); runTests(); });
$('copy-btn').addEventListener('click', copyDetails);
$('gear-btn').addEventListener('click', () => { chrome.runtime.openOptionsPage(); });
$('status-toggle').addEventListener('click', () => {
  const open = $('status-toggle').getAttribute('aria-expanded') !== 'true';
  statusOpenedByUser = open;
  $('status-toggle').setAttribute('aria-expanded', String(open));
  $('status-sec').hidden = !open;
});

$('details-toggle').addEventListener('click', () => {
  const open = $('details-toggle').getAttribute('aria-expanded') !== 'true';
  $('details-toggle').setAttribute('aria-expanded', String(open));
  $('details').hidden = !open;
  if (open) $('details').scrollIntoView({ block: 'nearest' });
});
$('toggle-all').addEventListener('click', () => {
  const open = !SECTIONS.every((s) => $('sec-' + s.id).classList.contains('open'));
  SECTIONS.forEach((s) => setSection(s.id, open));
});
setInterval(() => { renderLast(); renderChecklist(); }, 30000);
renderShare();
init();

// ─── Protection: each protection is a switch and one sentence ────────────────────────────────────
// The sentence holds the settings: a green word opens a short menu, a count ("8 sites") opens that list.
// Each protection folds to a one-line summary, and the popup remembers which are open.
// A setting is saved first and Chrome is asked for any access after, so if Chrome's prompt closes this
// popup the choice still stands: the background turns the feature on as soon as access is given, and the
// row shows "Needs Chrome access" until then.
const PROT = [
  ['oktaGuard', 'Block unapproved Okta sign-in pages'],
  ['shareNotice', 'Name private tabs when I share'],
  ['shoulderShield', 'Blur when I step away'],
  ['clearSite', '“Clear this site” on the right-click menu'],
];
const BLUR_TIMES = [[10, '10 seconds'], [15, '15 seconds'], [30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [300, '5 minutes']];
const LIFTS = [['move', 'move the mouse'], ['click', 'click or press a key']];
const CLEAR_ALL = { cookies: true, cache: true, cacheStorage: true, localStorage: true, indexedDB: true, serviceWorkers: true, fileSystems: true };
const CLEAR_CACHE = { cache: true, cacheStorage: true };
let protOpts = new Set(); // which protections are unfolded
let protEdit = ''; // which site list is open under its sentence: 'okta', 'watch', 'hide' or 'blur'

// What Chrome must allow for each one to work
async function protAsk(key, s) {
  if (key === 'oktaGuard') return { origins: oktaPatterns() };
  if (key === 'shareNotice') return { permissions: ['tabs'], origins: (await loadList()).flatMap(({ d }) => watchOrigins(d)) };
  if (key === 'hidePrivateTabs') return { origins: (s.shareHideSites || []).filter(shieldValid).map(shieldPattern) };
  if (key === 'shoulderShield') return { origins: (s.privateSites || []).filter(shieldValid).map(shieldPattern) };
  if (key === 'clearSite') return { permissions: ['browsingData'] };
  return {};
}
const protEmpty = (a) => !(a.origins && a.origins.length) && !(a.permissions && a.permissions.length);
async function protHas(key, s) {
  const a = await protAsk(key, s);
  if (protEmpty(a)) return true;
  try { return await chrome.permissions.contains(a); } catch (e) { return false; }
}
async function protRequest(key, s) {
  const a = await protAsk(key, s);
  if (protEmpty(a)) return true;
  try { return await chrome.permissions.request(a); } catch (e) { logProblem('Protection: ' + key, e); return false; }
}
// Turn a protection on or off
async function protFlip(key, title, next, focusId) {
  try { await saveSettings({ [key]: next }); } catch (e) { logProblem('Protection: ' + key, e); announce('Couldn’t save. Try again.'); return; }
  if (next && !(await protRequest(key, await getSettings()))) {
    try { await saveSettings({ [key]: false }); } catch (e) { /* ignore */ }
    announce(`Chrome access wasn’t given, so ${title} stays off.`);
    renderProtection(focusId || key);
    return;
  }
  announce(`${title} ${next ? 'on' : 'off'}`);
  renderProtection(focusId || key);
}

// Small builders
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
function protSwitch(id, labelId, on, onFlip) {
  const sw = btn('prot-sw');
  sw.id = id;
  sw.setAttribute('role', 'switch');
  sw.setAttribute('aria-checked', String(on));
  sw.setAttribute('aria-labelledby', labelId);
  sw.addEventListener('click', onFlip);
  return sw;
}
const blurTime = (secs) => (secs >= 60 ? `${Math.round(secs / 60)} minute${secs >= 120 ? 's' : ''}` : `${secs} seconds`);
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

// A green word in a sentence. kind 'menu' opens a short menu; 'list' and 'ro' (read-only) open a site list.
function protWord(id, text, kind, onOpen) {
  const b = btn('pw' + (kind === 'ro' ? ' pw-ro' : ''), text);
  b.id = 'pw-' + id;
  // A menu word opens a menu; a count opens the site list under the sentence (a plain expand/collapse)
  if (kind === 'menu') b.setAttribute('aria-haspopup', 'menu');
  else b.setAttribute('aria-controls', 'pe-' + id);
  b.setAttribute('aria-expanded', String(kind !== 'menu' && protEdit === id));
  b.addEventListener('click', (ev) => { ev.stopPropagation(); onOpen(b); });
  return b;
}
// The short menu under a green word: the current choice is ticked; arrows move, Esc closes
function protMenu(word, label, options, current, onPick) {
  protMenuClose();
  const m = el('div', 'pm');
  m.id = 'prot-menu';
  m.setAttribute('role', 'menu');
  m.setAttribute('aria-label', label);
  m.append(el('div', 'pm-h', label));
  for (const [v, l] of options) {
    const it = btn('pm-it', l);
    it.setAttribute('role', 'menuitemradio');
    it.setAttribute('aria-checked', String(v === current));
    it.addEventListener('click', async (ev) => { ev.stopPropagation(); protMenuClose(); await onPick(v, l); });
    m.append(it);
  }
  m.addEventListener('keydown', (ev) => {
    const items = [...m.querySelectorAll('.pm-it')];
    const i = items.indexOf(document.activeElement);
    if (ev.key === 'Escape') { ev.preventDefault(); protMenuClose(); word.focus(); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (ev.key === 'Tab') protMenuClose();
  });
  const host = $('prot-sec');
  host.append(m);
  const hr = host.getBoundingClientRect();
  const wr = word.getBoundingClientRect();
  m.style.top = `${wr.bottom - hr.top + 4}px`;
  m.style.left = `${Math.max(4, Math.min(wr.left - hr.left, host.clientWidth - m.offsetWidth - 4))}px`;
  word.setAttribute('aria-expanded', 'true');
  (m.querySelector('[aria-checked="true"]') || m.querySelector('.pm-it')).focus();
}
function protMenuClose() {
  const m = $('prot-menu');
  if (!m) return;
  m.remove();
  document.querySelectorAll('.pw[aria-haspopup="menu"][aria-expanded="true"]').forEach((w) => w.setAttribute('aria-expanded', 'false'));
}
document.addEventListener('click', (ev) => { if (!ev.target.closest('#prot-menu')) protMenuClose(); });

// Open or close a site list under its sentence
function protToggleEdit(id) {
  protEdit = protEdit === id ? '' : id;
  renderProtection(protEdit ? `pe-done-${id}` : `pw-${id}`);
}

// The full site list under a sentence: remove, add this site, or type one in
function protList(kind, label, list, here, readOnly) {
  const box = el('div', 'pe');
  box.id = 'pe-' + kind;
  const head = el('div', 'pe-h');
  const t = el('span', 'pe-t', label + ' ');
  t.append(el('span', 'pe-n', String(list.length)));
  const done = btn('pe-done', 'Done');
  done.id = 'pe-done-' + kind;
  done.addEventListener('click', () => protToggleEdit(kind));
  head.append(t, done);
  box.append(head);
  if (readOnly) box.append(el('p', 'pe-note', 'Set by IT. You can’t change this list.'));
  const ul = el('ul', 'pe-list');
  for (const d of list) {
    const li = el('li', '', d);
    if (!readOnly) {
      const x = btn('pe-x', '✕');
      x.setAttribute('aria-label', `Remove ${d}`);
      x.addEventListener('click', async () => {
        try { await uncommitSite(kind, d); announce(`Removed ${d}`); } catch (e) { logProblem('Protection: remove site', e); }
        renderProtection(`pe-done-${kind}`);
      });
      li.append(x);
    }
    ul.append(li);
  }
  if (list.length) box.append(ul);
  else box.append(el('p', 'pe-note', 'No sites yet.'));
  if (readOnly) return box;
  if (here && !list.includes(here)) {
    const add = btn('pe-add', `+ Add ${here}`);
    add.addEventListener('click', () => addThisSite(kind, here, add));
    box.append(add);
  }
  const form = el('form', 'pe-form');
  const input = el('input');
  input.type = 'text';
  input.placeholder = 'Add a site, e.g. example.com';
  input.setAttribute('aria-label', `Add a site to ${label}`);
  input.autocomplete = 'off';
  input.spellcheck = false;
  const go = el('button', 'pe-go', 'Add');
  go.type = 'submit';
  form.append(input, go);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    let v = cleanSite(input.value);
    if (kind === 'watch') v = v.replace(/^\*\./, '');
    if (!shieldValid(v)) { announce('Type a site like example.com'); input.focus(); return; }
    if (list.includes(v)) { announce(`${v} is already on the list`); return; }
    addThisSite(kind, v, go);
  });
  box.append(form);
  return box;
}

// The one-line summary shown when a protection is folded
function protSummary(key, s, n) {
  if (key === 'oktaGuard') return `${many(n.okta, 'page', 'pages')}, set by IT`;
  if (key === 'shareNotice') return `${many(n.watch, 'meeting site', 'meeting sites')} · ${s.hidePrivateTabs ? `hide ${many(n.hide, 'site', 'sites')}` : 'show names'}`;
  if (key === 'shoulderShield') return `${many(n.blur, 'site', 'sites')} · ${blurTime(s.shieldSeconds)} · ${(s.shieldLift || 'move') === 'move' ? 'mouse' : 'click or key'}`;
  return 'Right-click a page to clear it';
}

// The sentence for each protection, with its green words
function protSentence(key, s, n) {
  const p = el('p', 'ps');
  const w = (...parts) => p.append(...parts);
  if (key === 'oktaGuard') {
    w('Only let me type my Okta password on ', protWord('okta', `${many(n.okta, 'approved page', 'approved pages')}`, 'ro', () => protToggleEdit('okta')), ' set by IT.');
  } else if (key === 'shareNotice') {
    w('When I share on ', protWord('watch', many(n.watch, 'meeting site', 'meeting sites'), 'list', () => protToggleEdit('watch')), ', list my other private tabs and ');
    w(protWord('hidemode', s.hidePrivateTabs ? 'hide the names' : 'show the names', 'menu', (b) => protMenu(b, 'Private tab names', [[true, 'hide the names'], [false, 'show the names']], !!s.hidePrivateTabs,
      (v) => (v === !!s.hidePrivateTabs ? renderProtection('pw-hidemode') : protFlip('hidePrivateTabs', 'Hide private tab names', v, 'pw-hidemode')))));
    if (s.hidePrivateTabs) w(' of ', protWord('hide', many(n.hide, 'site', 'sites'), 'list', () => protToggleEdit('hide')));
    w('.');
  } else if (key === 'shoulderShield') {
    w('Blur ', protWord('blur', many(n.blur, 'site', 'sites'), 'list', () => protToggleEdit('blur')), ' after ');
    w(protWord('after', blurTime(s.shieldSeconds), 'menu', (b) => protMenu(b, 'Blur after', BLUR_TIMES, s.shieldSeconds, async (v, l) => {
      try { await saveSettings({ shieldSeconds: v }); announce(`Blur after ${l}`); } catch (e) { logProblem('Protection: blur time', e); }
      renderProtection('pw-after');
    })), ' of no activity. Show the page again when I ');
    const lift = s.shieldLift || 'move';
    w(protWord('lift', (LIFTS.find(([v]) => v === lift) || LIFTS[0])[1], 'menu', (b) => protMenu(b, 'Show the page again when I', LIFTS, lift, async (v, l) => {
      try { await saveSettings({ shieldLift: v }); announce(`Show the page again when I ${l}`); } catch (e) { logProblem('Protection: blur lift', e); }
      renderProtection('pw-lift');
    })), '.');
  } else if (key === 'clearSite') {
    w('Add “Clear this site” to the right-click menu. It clears the site’s cookies and cache, then reloads it.');
  }
  return p;
}

// Clear the current site now, without the right-click menu
function protClearNow(here, tabId) {
  const box = el('div', 'pc-now');
  const go = async (what) => {
    try { await chrome.browsingData.remove({ origins: [new URL(`https://${here}`).origin] }, what); chrome.tabs.reload(tabId, { bypassCache: true }).catch(() => {}); announce(`Cleared ${here}`); window.close(); } catch (e) { logProblem('Clear this site', e); announce('Couldn’t clear this site. Try the right-click menu.'); }
  };
  const all = btn('pe-add', `Clear ${here} now`);
  const cache = btn('pe-add', 'Cache only');
  const row = el('div', 'pc-btns');
  row.append(all, cache);
  const ask = el('div', 'pc-confirm');
  ask.hidden = true;
  ask.append(el('p', '', `Clear cookies and cache for ${here}? You’ll be signed out of it. This can’t be undone.`));
  const no = btn('pc-no', 'Cancel');
  const yes = btn('pc-yes', 'Clear and reload');
  const ab = el('div', 'pc-btns');
  ab.append(no, yes);
  ask.append(ab);
  all.addEventListener('click', () => { ask.hidden = false; row.hidden = true; no.focus(); });
  cache.addEventListener('click', () => go(CLEAR_CACHE));
  no.addEventListener('click', () => { ask.hidden = true; row.hidden = false; all.focus(); });
  yes.addEventListener('click', () => go(CLEAR_ALL));
  box.append(row, ask);
  return box;
}

// Two redraws can overlap (opening the popup also saves settings, which asks for another redraw). Each
// builds its own list and only the newest one is put on screen, so rows are never added twice.
let protRun = 0;
async function renderProtection(focusId) {
  const run = ++protRun;
  const s = await getSettings();
  let here = '';
  let tabId = null;
  try { const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); const u = new URL((tab && tab.url) || ''); if (/^https?:$/.test(u.protocol)) { here = u.hostname; tabId = tab.id; } } catch (e) { /* no tab */ }
  const ol = await window.__ggOkta.read();
  const lists = {
    okta: [...new Set([...ol.it, ...ol.tips, ...ol.twins])].sort(),
    watch: (await loadList()).map(({ d }) => d),
    hide: s.shareHideSites || [],
    blur: s.privateSites || [],
  };
  const n = Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length]));
  const owner = { okta: 'oktaGuard', watch: 'shareNotice', hide: 'shareNotice', blur: 'shoulderShield' };
  if (protEdit && (!protOpts.has(owner[protEdit]) || (protEdit === 'hide' && !s.hidePrivateTabs))) protEdit = '';
  const frag = document.createDocumentFragment();
  for (const [key, title] of PROT) {
    const isOn = !!s[key];
    const has = isOn ? await protHas(key, s) : true;
    const open = protOpts.has(key);
    const li = el('li', isOn ? '' : 'prot-off');
    const top = el('div', 'prot-row');
    // The name and, under it, the one-line summary; pressing either opens or closes the sentence
    const fold = btn('prot-fold');
    fold.id = 'prot-f-' + key;
    fold.setAttribute('aria-expanded', String(open));
    fold.setAttribute('aria-controls', 'prot-b-' + key);
    const t = el('span', 'prot-t', title);
    t.id = 'prot-t-' + key;
    const sub = el('span', 'prot-sum1', open ? 'Hide settings' : protSummary(key, s, n));
    const caret = el('span', 'prot-caret');
    caret.setAttribute('aria-hidden', 'true');
    sub.append(caret);
    fold.append(t, sub);
    fold.addEventListener('click', () => {
      if (protOpts.has(key)) protOpts.delete(key); else protOpts.add(key);
      chrome.storage.local.set({ protOptsOpen: [...protOpts] }).catch(() => {});
      renderProtection(fold.id);
    });
    top.append(fold, protSwitch('prot-sw-' + key, t.id, isOn, () => protFlip(key, title, !isOn)));
    li.append(top);
    const body = el('div', 'prot-b');
    body.id = 'prot-b-' + key;
    if (isOn && !has) {
      const d = el('p', 'prot-need', 'Needs Chrome access. ');
      const again = btn('prot-again', 'Give access');
      again.addEventListener('click', async () => { await protRequest(key, await getSettings()); renderProtection(); });
      d.append(again);
      body.append(d);
    }
    if (open) {
      body.append(protSentence(key, s, n));
      const editHere = { oktaGuard: ['okta'], shareNotice: ['watch', 'hide'], shoulderShield: ['blur'] }[key] || [];
      const labels = { okta: 'Approved sign-in pages', watch: 'Meeting sites', hide: 'Sites to hide', blur: 'Sites to blur' };
      if (editHere.includes(protEdit)) body.append(protList(protEdit, labels[protEdit], lists[protEdit], here, protEdit === 'okta'));
      if (key === 'clearSite' && isOn && here && tabId != null) body.append(protClearNow(here, tabId));
    }
    li.append(body);
    frag.append(li);
  }
  if (run !== protRun) return; // a newer redraw started while this one waited
  protMenuClose();
  $('prot-list').replaceChildren(frag);
  $('prot-sum').textContent = `${PROT.filter(([k]) => s[k]).length} of ${PROT.length} on`;
  $('prot-all').textContent = protOpts.size ? 'Collapse all' : 'Expand all';
  if (focusId) { const b = $(focusId) || $('prot-sw-' + focusId); if (b) b.focus(); }
}
// Open the first time with every protection folded; after that, as the person left it
(async () => {
  let open = true;
  try {
    const { protOpen, protOptsOpen } = await chrome.storage.local.get(['protOpen', 'protOptsOpen']);
    if (typeof protOpen === 'boolean') open = protOpen;
    if (Array.isArray(protOptsOpen)) protOpts = new Set(protOptsOpen.filter((k) => PROT.some(([p]) => p === k)));
  } catch (e) { /* ignore */ }
  $('prot-toggle').setAttribute('aria-expanded', String(open));
  $('prot-sec').hidden = !open;
  renderProtection();
})();
$('prot-toggle').addEventListener('click', () => {
  const open = $('prot-toggle').getAttribute('aria-expanded') !== 'true';
  $('prot-toggle').setAttribute('aria-expanded', String(open));
  $('prot-sec').hidden = !open;
  chrome.storage.local.set({ protOpen: open }).catch(() => {});
});
$('prot-all').addEventListener('click', () => {
  protOpts = protOpts.size ? new Set() : new Set(PROT.map(([k]) => k));
  protEdit = '';
  chrome.storage.local.set({ protOptsOpen: [...protOpts] }).catch(() => {});
  renderProtection('prot-all');
});
$('prot-more').addEventListener('click', () => { chrome.runtime.openOptionsPage(); window.close(); });
$('pop-ver').textContent = `v${chrome.runtime.getManifest().version}`;
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.settings || ch.callSiteList)) renderProtection(); });
