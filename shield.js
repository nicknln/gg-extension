// Shoulder-surf shield. Registered by background.js only for the sites listed in Settings
// (and only once Chrome has been told it may run there). Blurs the page after a chosen time without
// mouse, keys, scrolling or touch; any activity shows it again. It only knows "active" or "idle"
// and never reads what is on the page. The blur is set on <body>, so nothing else is touched.
(() => {
  if (window.__giffgaffShield) return;
  window.__giffgaffShield = true;
  const DEFAULTS = { shoulderShield: false, shieldSeconds: 30 };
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
    b.style.setProperty('filter', 'blur(10px)', 'important');
    blurred = true;
    const host = document.createElement('div');
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:flex!important;align-items:center!important;justify-content:center!important;pointer-events:none!important';
    const root = host.attachShadow({ mode: 'closed' });
    const note = document.createElement('div');
    note.setAttribute('role', 'status');
    note.textContent = 'Hidden while you were away. Move the mouse or press a key.';
    note.style.cssText = 'max-width:min(420px,calc(100vw - 40px));background:var(--surf);color:var(--ink);font:14px/1.4 var(--font);padding:10px 16px;border-radius:4px;border-left:4px solid var(--link);box-shadow:0 4px 16px #0006';
    if (window.__ggTheme) window.__ggTheme.apply(host);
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

  const activity = () => { last = Date.now(); if (blurred) show(); };
  const tick = () => { if (document.visibilityState === 'visible' && Date.now() - last >= ms()) hide(); };

  const start = () => {
    if (timer) return;
    last = Date.now();
    for (const ev of EVENTS) document.addEventListener(ev, activity, { capture: true, passive: true });
    timer = setInterval(tick, 1000);
  };
  const stop = () => {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    for (const ev of EVENTS) document.removeEventListener(ev, activity, true);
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
