const $ = (id) => document.getElementById(id);
const CF = 'https://speed.cloudflare.com';

const SECTIONS = [
  { id: 'overview', title: 'Overview', caption: 'Browser, IP and location', rows: [['browser', 'Browser'], ['os', 'OS'], ['timezone', 'Timezone'], ['ip', 'Public IP'], ['isp', 'ISP'], ['location', 'Location']] },
  { id: 'network', title: 'Network', caption: 'Netskope, connection and speed', rows: [['netskope', 'Netskope'], ['xff', 'Forwarded-for IP'], ['connection', 'Connection'], ['down', 'Download'], ['up', 'Upload'], ['latency', 'Latency'], ['jitter', 'Jitter'], ['drift', 'Clock drift']] },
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
  if (p === 'offline') text = "You're offline";
  else if (p === 'netskope') text = 'Netskope is off';
  else if (p === 'chrome') text = 'Update Chrome';
  else if (p === 'os') text = 'Update macOS';
  else if (state.ns === true) text = 'Ready to work';
  else text = "You're online";
  // Not shown on screen: the checklist rows carry the detail. It is the page heading for screen readers and goes into Copy details.
  $('head-status').textContent = text;
  renderChecklist();
  renderActions();
  renderLast();
}

// Run all checks leads when all is well
function renderActions() {
  const bad = problem() !== null;
  $('speed-test-btn').classList.toggle('primary', !bad);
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
  else if (state.ns === true) Object.assign(ns, { s: 'ok', detail: 'Connected' });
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
    else if (state.chromeFailed) Object.assign(c, { s: 'unk', detail: "Couldn't check" });
    else Object.assign(c, { s: 'wait', detail: online ? 'Checking…' : 'Waiting for internet' });
    rows.push(c);
  }
  if (state.mac) {
    const o = { key: 'os', label: 'macOS', stale: state.stale.browser };
    const ver = state.mac;
    if (state.osStatus === 'ok' || state.osStatus === 'warn' || state.osStatus === 'bad') {
      Object.assign(o, { s: state.osStatus, detail: `${ver}. ${state.osDetail || 'Up to date'}` });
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
  else Object.assign(sp, { s: 'none', detail: 'Not tested yet', act: { text: 'Run', run: runTests } });
  rows.push(sp);
  return rows;
}

function renderChecklist() {
  drawRows($('checklist'), checkRows());
  if (typeof renderCall === 'function') renderCall();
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
      os: state.osStatus, osDetail: state.osDetail, down: state.down, latency: state.latency, speedAt: state.speedAt,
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
    state.osDetail = snap.osDetail || '';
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

async function checkMac() {
  if (!state.mac) return;
  let cycles = cacheGet('giffgaff-macos-cycles');
  if (!cycles) {
    const { body } = await fetchBody('https://endoflife.date/api/macos.json', {}, 'json');
    if (!Array.isArray(body)) return;
    cycles = body.map((x) => ({ cycle: String(x.cycle), latest: String(x.latest), eol: x.eol }));
    cacheSet('giffgaff-macos-cycles', cycles);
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
    state.osDetail = 'Out of date, no longer supported';
  } else {
    const newest = Math.max(...cycles.map((x) => parseInt(x.cycle, 10)).filter(Number.isFinite));
    const newer = newest > parseInt(major, 10) ? `macOS ${newest}` : null;
    if (cmpVersion(state.mac, entry.latest) < 0) {
      setNote('os', `Update available (${entry.latest})${newer ? `. ${newer} is also out` : ''}`, 'note-warn');
      state.osStatus = 'warn';
      state.osDetail = `Update available (${entry.latest})`;
    } else if (newer) {
      setNote('os', `Newer version available (${newer})`, 'note-newer');
      state.osDetail = `Up to date. ${newer} is also out`;
    }
  }
}

// Any failure here just leaves the rows without a note
async function checkVersions() {
  const results = await Promise.allSettled([checkChrome(), checkMac()]);
  if (results[0].status === 'rejected') state.chromeFailed = true;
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
    btn.textContent = online ? 'Run all checks' : 'Offline';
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

// Short-lived cache so reopening the popup doesn't re-send the user's IP to
// the lookup sites each time. Lives in this extension's own localStorage.
const CACHE_MS = 5 * 60 * 1000;
function cacheGet(key, ttl = CACHE_MS) {
  try {
    const c = JSON.parse(localStorage.getItem(key));
    return c && Date.now() - c.t < ttl ? c.v : null;
  } catch (e) { return null; }
}
function cacheSet(key, v) {
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* ignore */ }
}

// ─── Netskope ─────────────────────────────────────────────────────

// Edit STEERED_PATTERN once you've seen the page's wording while Netskope is on.
const STEERED_PATTERN = /you are using a netskope/i;
// Netskope status flips as soon as the client is toggled, so keep its cache short
const NETSKOPE_CACHE_MS = 5 * 1000;

async function netskopeStatus(fresh = false) {
  if (fresh) {
    try { localStorage.removeItem('giffgaff-netskope'); } catch (e) { /* ignore */ }
  }
  const cached = cacheGet('giffgaff-netskope', NETSKOPE_CACHE_MS);
  if (cached) return cached;
  const { body: html } = await fetchBody('https://notskope.com/');
  // One line per table cell, so adjacent cells can't run together
  const lines = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  const grab = (re) => lines.map((l) => l.match(re)?.[1]).find(Boolean) ?? null;
  const text = lines.join('\n');
  let steered = null;
  if (/not steering/i.test(text)) steered = false;
  else if (STEERED_PATTERN.test(text)) steered = true;
  const result = {
    steered,
    ip: grab(/source IP address is\s+(.+)$/i),
    xff: grab(/XFF IP address is\s+(.+)$/i),
  };
  cacheSet('giffgaff-netskope', result);
  return result;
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
    state.nsChecked = true;
    state.stale.ns = false;
    state.checkedAt = Date.now();
    if (r.steered === true) {
      set('netskope', 'Connected', 'status-online');
      setFlag('Connected', 'flag-ok');
      setHint('notskope.com is going through Netskope.');
    } else if (r.steered === false) {
      set('netskope', 'Not connected', 'status-warn');
      setFlag('Not connected', 'flag-warn');
      setHint("This check covers notskope.com only. Other sites may be handled differently.");
    } else {
      set('netskope', 'Not available');
      setFlag('Netskope unknown');
      setHint("The check page gave an answer this extension doesn't recognise.");
    }
    set('ip', r.ip || 'Not available');
    set('xff', r.xff ? r.xff.replace(/^not set$/i, 'Not set') : 'Not available');
  } catch (e) {
    state.ns = null;
    state.nsChecked = true;
    state.stale.ns = false;
    set('netskope', 'Not available');
    set('ip', 'Not available');
    set('xff', 'Not available');
    setFlag('Netskope unavailable');
    showRetry('netskope', "Couldn't reach notskope.com.", () => renderNetskope(true));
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
    let d = cacheGet('giffgaff-ipinfo');
    if (!d) {
      d = (await fetchBody('https://ipinfo.io/json', {}, 'json')).body;
      cacheSet('giffgaff-ipinfo', d);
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
    showRetry('location', "Couldn't reach ipinfo.io.", () => {
      try { localStorage.removeItem('giffgaff-ipinfo'); } catch (err) { /* ignore */ }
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

async function download() {
  const bytes = 10_000_000;
  const t = performance.now();
  const { body: buf } = await fetchBody(`${CF}/__down?bytes=${bytes}`, {}, 'arrayBuffer', 30000);
  state.down = ((buf.byteLength * 8) / ((performance.now() - t) / 1000) / 1e6).toFixed(1);
  set('down', `${state.down} Mbps`);
}

async function upload() {
  const bytes = 5_000_000;
  const t = performance.now();
  await fetchBody(`${CF}/__up`, { method: 'POST', body: new Uint8Array(bytes) }, 'arrayBuffer', 30000);
  set('up', `${((bytes * 8) / ((performance.now() - t) / 1000) / 1e6).toFixed(1)} Mbps`);
}

let testsRunning = false;

async function runTests() {
  const btn = $('speed-test-btn');
  testsRunning = true;
  btn.disabled = true;
  btn.textContent = 'Testing…';
  renderHeadline();
  for (const id of NOT_TESTED) set(id, 'Testing…');
  try {
    await latencyAndDrift();
  } catch (e) {
    ['latency', 'jitter', 'drift'].forEach((x) => set(x, 'Test failed'));
  }
  try {
    await download();
  } catch (e) {
    set('down', 'Test failed');
  }
  try {
    await upload();
  } catch (e) {
    set('up', 'Test failed');
  }
  if (state.down != null) state.speedAt = Date.now();
  testsRunning = false;
  updateSub();
  saveSnapshot();
  announce(state.down != null ? `Tests finished. Download ${state.down} megabits per second.` : 'Tests finished with errors.');
  btn.disabled = !navigator.onLine;
  btn.textContent = navigator.onLine ? 'Run all checks' : 'Offline';
}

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
  return lines.join('\n').trim();
}

async function copyDetails() {
  const btn = $('copy-btn');
  try {
    await navigator.clipboard.writeText(detailsText());
    btn.textContent = 'Copied';
    announce('Details copied to clipboard');
  } catch (e) {
    btn.textContent = 'Copy failed';
    announce('Copy failed');
  }
  setTimeout(() => { btn.textContent = 'Copy details'; }, 2000);
}

// ─── Init ─────────────────────────────────────────────────────────

function checkAgain() {
  state.checking = true;
  renderLast();
  try { ['giffgaff-ipinfo', 'giffgaff-chrome-latest2', 'giffgaff-macos-cycles'].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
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
  const row = (kind, title, sub, on, exact) => {
    const r = document.createElement('div');
    r.className = 'sc-row';
    const t = document.createElement('span');
    t.append(title);
    const sm = document.createElement('small');
    sm.textContent = sub;
    t.append(sm);
    r.append(t);
    if (on) {
      const w = document.createElement('span');
      const d = document.createElement('span');
      d.className = 'sc-done';
      d.textContent = exact ? '\u2713 Added' : '\u2713 Covered';
      w.append(d);
      if (exact) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'sc-rm';
        rm.textContent = 'Remove';
        rm.addEventListener('click', async () => { await uncommitSite(kind, host); announce('Removed'); renderThisSite(); });
        w.append(' ', rm);
      }
      r.append(w);
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-add';
      b.textContent = 'Add';
      b.addEventListener('click', () => addThisSite(kind, host, b));
      r.append(b);
    }
    return r;
  };
  box.append(row('watch', 'Watch for screen sharing', 'Shows the FYI note when you share here', st.watch, st.watchExact));
  box.append(row('private', 'Keep this site private', 'Shield blur, share note and tab hiding use it', st.priv, st.privExact));
  box.hidden = false;
}

async function addThisSite(kind, host, btn) {
  btn.disabled = true;
  try {
    const s = await getSettings();
    let ask = null;
    if (kind === 'watch') ask = { permissions: ['tabs'], origins: watchOrigins(host) };
    else if (s.shoulderShield || s.hidePrivateTabs) ask = { origins: [shieldPattern(host)] };
    if (ask) {
      // Chrome's prompt can close this popup. The background finishes the add if it does.
      try { await chrome.storage.session.set({ ggPending: { kind, host, t: Date.now() } }); } catch (e) { /* ignore */ }
      let ok = false;
      try { ok = await chrome.permissions.request(ask); } catch (e) { ok = false; }
      if (!ok) { try { await chrome.storage.session.remove('ggPending'); } catch (e) { /* ignore */ } announce('Permission not given. Nothing was added'); btn.disabled = false; return; }
    }
    await commitSite(kind, host);
    try { await chrome.storage.session.remove('ggPending'); } catch (e) { /* ignore */ }
    announce(kind === 'watch' ? 'Watching this site for screen sharing' : 'This site is now private');
  } catch (e) { btn.disabled = false; return; }
  renderThisSite();
}

async function init() {
  let store = {};
  try { store = await chrome.storage.local.get(['settings', 'lastCheck']); } catch (e) { /* defaults */ }
  currentSettings = { ...SETTINGS_DEFAULTS, ...(store.settings || {}) };
  applyTheme(currentSettings.theme);
  hydrate(store.lastCheck);
  build();
  renderSites();
  renderBasics();
  renderHeadline();
  initCall();
  renderThisSite();
  browserAndOs();
  renderDevice();
  renderNetskope();
  renderLocalIp();
  renderIsp();
  renderPage();
}

window.addEventListener('online', () => { renderBasics(); announce("You're back online"); });
window.addEventListener('offline', () => { renderBasics(); announce("You're offline. Reconnect to Wi-Fi."); });
navigator.connection?.addEventListener('change', renderBasics);
// One button re-runs everything: the connection checks and the speed test
$('speed-test-btn').addEventListener('click', () => { checkAgain(); runTests(); });
$('copy-btn').addEventListener('click', copyDetails);
$('gear-btn').addEventListener('click', () => { chrome.runtime.openOptionsPage(); });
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
