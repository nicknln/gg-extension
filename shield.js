// Shoulder-surf shield. Registered by background.js only for the sites listed in Settings
// (and only once Chrome has been told it may run there). Blurs the page after a chosen time without
// mouse, keys, scrolling or touch. Any activity shows it again, or in "click" mode only a click, key or touch. It only knows "active" or "idle"
// and never reads what is on the page. The blur is set on <body>, so nothing else is touched.
(() => {
  // Skip if a live copy already runs here. A copy left over from before the extension was
  // updated or reloaded can't reach Chrome any more, so a new copy takes over and the old one stops.
  if (typeof window.__giffgaffShield === 'function' && window.__giffgaffShield()) return;
  const alive = () => { try { return !!chrome.runtime.id; } catch (e) { return false; } };
  window.__giffgaffShield = alive;
  const DEFAULTS = { shoulderShield: false, shieldSeconds: 30, shieldLift: 'move' };
  // In 'click' mode these show the page again. A mouse move or a scroll does not.
  const LIFT_ON_CLICK = new Set(['mousedown', 'keydown', 'touchstart', 'pointerdown']);
  const EVENTS = ['mousemove', 'mousedown', 'keydown', 'wheel', 'scroll', 'touchstart', 'pointerdown'];
  let cfg = { ...DEFAULTS };
  let last = Date.now();
  let timer = null;
  let blurred = false;
  let prev = null;
  let pill = null;

  const ms = () => Math.min(600, Math.max(5, Number(cfg.shieldSeconds) || 30)) * 1000;

  const hide = () => {
    const b = document.body;
    if (!b || blurred) return;
    prev = [b.style.getPropertyValue('filter'), b.style.getPropertyPriority('filter')];
    b.style.setProperty('filter', 'blur(20px)', 'important');
    blurred = true;
    const host = document.createElement('div');
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:flex!important;align-items:center!important;justify-content:center!important;pointer-events:none!important';
    const root = host.attachShadow({ mode: 'closed' });
    // The same card as every other giffgaff Assistant card, so it can't be mistaken for the page
    if (window.__ggTheme) window.__ggTheme.apply(host);
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`.n{box-sizing:border-box;width:min(480px,calc(100vw - 40px));background:var(--surf);color:var(--ink);font:14px/1.45 var(--font);padding:16px 20px 20px;border-top: 4px solid var(--link);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.n h2{margin:8px 0 4px;font-size:20px;font-weight:500;line-height:1.25}.n p{margin:0;font-size:13px;color:var(--mut)}` + ((window.__ggTheme && window.__ggTheme.FLAG_CSS) || '') + ((window.__ggTheme && window.__ggTheme.CARD_CSS) || ''));
      root.adoptedStyleSheets = [sheet];
    } catch (e) { /* plain text still shows */ }
    const note = document.createElement('div');
    note.className = 'n';
    note.setAttribute('role', 'status');
    const title = document.createElement('h2');
    title.textContent = 'Hidden while you were away';
    const body = document.createElement('p');
    body.textContent = cfg.shieldLift === 'click' ? 'Click or press a key to show this page.' : 'Move the mouse or press a key to show this page.';
    if (window.__ggTheme) note.append(window.__ggTheme.header('')); // never name a private page to a passer-by
    note.append(title, body);
    root.append(note);
    pill = host;
    document.documentElement.append(host);
  };

  const show = () => {
    if (!blurred) return;
    const b = document.body;
    if (b) {
      if (prev && prev[0]) b.style.setProperty('filter', prev[0], prev[1]);
      else b.style.removeProperty('filter');
    }
    if (pill) { pill.remove(); pill = null; }
    blurred = false;
  };

  // No polling: one timer, set for when the page would next be due to blur. Activity only moves "last"; when
  // the timer fires early it simply waits for the rest of the time.
  let running = false;
  const schedule = () => {
    clearTimeout(timer);
    timer = null;
    if (!running || blurred) return;
    timer = setTimeout(check, Math.max(250, ms() - (Date.now() - last)));
  };
  const check = () => {
    timer = null;
    if (!alive()) { stop(); return; }
    if (document.visibilityState !== 'visible') return; // waits for the tab to be shown again (below)
    if (Date.now() - last >= ms()) hide(); else schedule();
  };
  const onVisible = () => { if (document.visibilityState === 'visible' && running && !blurred && !timer) schedule(); };
  const activity = (e) => {
    if (blurred && cfg.shieldLift === 'click' && !LIFT_ON_CLICK.has(e.type)) return;
    last = Date.now();
    if (blurred) { show(); schedule(); }
  };

  const start = () => {
    if (running) { schedule(); return; } // the blur time may have changed
    running = true;
    last = Date.now();
    for (const ev of EVENTS) document.addEventListener(ev, activity, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisible);
    schedule();
  };
  const stop = () => {
    if (!running) return;
    running = false;
    clearTimeout(timer);
    timer = null;
    for (const ev of EVENTS) document.removeEventListener(ev, activity, true);
    document.removeEventListener('visibilitychange', onVisible);
    show();
  };
  const refresh = () => { if (cfg.shoulderShield) start(); else stop(); };

  try {
    chrome.storage.local.get('settings').then(({ settings }) => { cfg = { ...DEFAULTS, ...(settings || {}) }; refresh(); });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.settings) return;
      cfg = { ...DEFAULTS, ...(changes.settings.newValue || {}) };
      refresh();
    });
  } catch (e) { /* extension reloaded: leave the page as it is */ }
})();
