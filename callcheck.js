// "Ready for your call?" panel in the popup. Off by default (Settings page).
// Reads camera and microphone permissions for a short list of call sites with chrome.contentSettings,
// which is an optional permission asked for when the setting is switched on.
// Screen sharing is never saved by Chrome (it asks every time), so there is nothing to read.
const callState = { battery: null, cams: null, mics: null, perm: false, def: null, sites: [], list: [], loaded: false };

const csAvailable = () => !!(chrome.contentSettings && chrome.contentSettings.camera && chrome.contentSettings.microphone);

async function csGet(kind, url) {
  try {
    const r = await chrome.contentSettings[kind].get({ primaryUrl: url });
    return r && r.setting ? r.setting : 'ask';
  } catch (e) { return null; }
}

async function loadCall() {
  if (!currentSettings.callCheck) return;
  try { const b = await navigator.getBattery(); callState.battery = { level: Math.round(b.level * 100), charging: b.charging }; } catch (e) { callState.battery = null; }
  try {
    const d = await navigator.mediaDevices.enumerateDevices();
    callState.cams = d.filter((x) => x.kind === 'videoinput').length;
    callState.mics = d.filter((x) => x.kind === 'audioinput').length;
  } catch (e) { callState.cams = callState.mics = null; }
  callState.list = await loadList();
  callState.perm = csAvailable();
  if (callState.perm) {
    callState.def = { cam: await csGet('camera', 'https://example.com/'), mic: await csGet('microphone', 'https://example.com/') };
    callState.sites = await Promise.all(callState.list.map(async ({ d, n }) => ({
      d, n, cam: await csGet('camera', `https://${d}/`), mic: await csGet('microphone', `https://${d}/`),
    })));
  }
  callState.loaded = true;
  renderCall();
}

async function askCallPerm() {
  let ok = false;
  try { ok = await chrome.permissions.request({ permissions: ['contentSettings'] }); } catch (e) { ok = false; }
  if (ok) loadCall();
  else announce('Permission not given. The camera and mic site check stays off.');
}

function openChromePage(url) { try { chrome.tabs.create({ url }); } catch (e) { /* ignore */ } }

function callRows() {
  const rows = [];
  const b = callState.battery;
  if (b) {
    const low = b.level < 20 && !b.charging;
    rows.push({ key: 'c-bat', s: low ? 'bad' : b.level < 40 && !b.charging ? 'warn' : 'ok', label: 'Battery', detail: `${b.level}%${b.charging ? ', charging' : ''}${low ? '. Plug in before your call.' : ''}` });
  }
  const dev = (key, label, n, what) => {
    if (n === null) return { key, s: 'wait', label, detail: 'Checking…' };
    return n > 0 ? { key, s: 'ok', label, detail: n === 1 ? '1 found' : `${n} found` } : { key, s: 'bad', label, detail: `No ${what} found. Check it is plugged in and not turned off.` };
  };
  rows.push(dev('c-cam', 'Camera', callState.cams, 'camera'), dev('c-mic', 'Microphone', callState.mics, 'microphone'));
  if (!callState.perm) {
    rows.push({ key: 'c-perm', s: 'wait', label: 'Camera and mic access', detail: 'Chrome needs your OK to read these settings.', act: { text: 'Allow check', run: askCallPerm } });
  } else if (callState.def) {
    const d = callState.def;
    const blocked = [d.cam === 'block' && 'camera', d.mic === 'block' && 'microphone'].filter(Boolean);
    if (blocked.length) rows.push({ key: 'c-def', s: 'bad', label: 'Chrome default', detail: `Blocks the ${blocked.join(' and ')} for every site.`, act: { text: 'Open', run: () => openChromePage('chrome://settings/content/camera') } });
    else rows.push({ key: 'c-def', s: 'ok', label: 'Chrome default', detail: d.cam === 'allow' && d.mic === 'allow' ? 'Camera and mic allowed for all sites' : 'Sites can ask for camera and mic' });
    const nb = callState.sites.filter((x) => x.cam === 'block' || x.mic === 'block').length;
    const na = callState.sites.filter((x) => x.cam === 'allow' && x.mic === 'allow').length;
    rows.push(!callState.sites.length ? { key: 'c-sites', s: 'ok', label: 'Call sites', detail: 'No sites in your list. Add some in Settings.' } : nb ? { key: 'c-sites', s: 'warn', label: 'Call sites', detail: `${nb} of ${callState.sites.length} blocked. See the list below.` } : { key: 'c-sites', s: 'ok', label: 'Call sites', detail: `${na} allowed, the rest ask when you join` });
  }
  rows.push({ key: 'c-share', s: 'ok', label: 'Screen sharing', detail: "Asks each time you share. Chrome doesn't save this. On a Mac, Chrome also needs Screen Recording in System Settings." });
  if (!navigator.onLine) rows.push({ key: 'c-net', s: 'bad', label: 'Connection', detail: 'Not connected' });
  else if (state.down != null) {
    const slow = state.down < 5;
    rows.push({ key: 'c-net', s: slow ? 'warn' : 'ok', label: 'Connection', detail: `${state.down} Mbps${state.latency != null ? ` · ${state.latency} ms` : ''}${slow ? '. Slow for video.' : ''}` });
  } else rows.push({ key: 'c-net', s: 'none', label: 'Connection', detail: 'Not tested yet', act: { text: 'Run test', run: runTests } });
  return rows;
}

function renderCall() {
  const wrap = $('call-wrap');
  if (!wrap) return;
  wrap.hidden = !currentSettings.callCheck;
  if (wrap.hidden) return;
  const rows = callRows();
  const issues = rows.filter((r) => r.s === 'bad' || r.s === 'warn').length;
  const waiting = !callState.loaded;
  $('call-sum').textContent = waiting ? '' : issues ? `${issues} to check` : 'Ready';
  $('call-sum').className = 'call-sum ' + (waiting ? '' : issues ? 'warn' : 'ok');
  if ($('call-toggle').getAttribute('aria-expanded') !== 'true') return;
  drawRows($('call-list'), rows);
  const box = $('call-sites');
  box.textContent = '';
  if (callState.perm) {
    const h = document.createElement('h3');
    h.className = 'call-h';
    h.textContent = 'Sites that can use camera and mic';
    const ul = document.createElement('ul');
    ul.className = 'sitelist';
    for (const s of callState.sites) {
      const li = document.createElement('li');
      const t = document.createElement('div');
      t.className = 'site-text';
      const n = document.createElement('div');
      n.textContent = s.n;
      const d = document.createElement('div');
      d.className = 'check-detail' + (s.cam === 'block' || s.mic === 'block' ? ' bad-text' : '');
      const word = (v) => ({ allow: 'allowed', block: 'blocked', ask: 'asks' }[v] || 'unknown');
      d.textContent = `${s.d} · Camera ${word(s.cam)} · Mic ${word(s.mic)}`;
      t.append(n, d);
      li.append(t);
      if (s.cam === 'block' || s.mic === 'block') {
        const f = document.createElement('button');
        f.type = 'button';
        f.className = 'check-act';
        f.textContent = 'Fix';
        f.setAttribute('aria-label', `Fix ${s.n}`);
        f.addEventListener('click', () => openChromePage('chrome://settings/content/siteDetails?site=' + encodeURIComponent('https://' + s.d)));
        li.append(f);
      }
      ul.append(li);
    }
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'retry site-reset';
    edit.textContent = 'Change this list in Settings';
    edit.addEventListener('click', () => { chrome.runtime.openOptionsPage(); });
    const note = document.createElement('div');
    note.className = 'check-detail';
    note.textContent = 'Chrome cannot list every site you have allowed, so this checks only the sites above. See all of them: chrome://settings/content/camera';
    box.append(h, ul, edit);
    box.append(note);
  }
}

function initCall() {
  $('call-toggle').addEventListener('click', () => {
    const open = $('call-toggle').getAttribute('aria-expanded') !== 'true';
    $('call-toggle').setAttribute('aria-expanded', String(open));
    $('call').hidden = !open;
    if (open) { renderCall(); $('call').scrollIntoView({ block: 'nearest' }); }
  });
  renderCall();
  loadCall();
}
