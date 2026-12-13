// ─── IT tip card ──────────────────────────────────────────────────
// On a listed site, show a small card in the top-right corner. It floats over
// the page (nothing is pushed) inside a shadow root, so site CSS can't touch
// it. Styles go in a constructed stylesheet because strict site CSPs (Okta)
// block <style> tags. A ring counts down to when the card closes itself.

const TIP_SECONDS = 10;
const SLIM_SECONDS = 8;     // slim tip (after repeat visits) closes sooner, but never in a blink
const SLIM_AFTER = 3;       // visits that get the full tip before it goes slim
const HIDE_DAYS = 7;
const RING_LENGTH = 81.68; // 2 * pi * r, r = 13

const TIP_CSS = `
  :host { all: initial; }
  .tip {
    position: fixed; top: 16px; right: 16px; z-index: 2147483647;
    width: 380px; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 12px 14px;
    background: var(--surf, #181818); color: var(--ink, #fff); border-left: 4px solid var(--link, #98e774);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
    font: 500 14px/1.4 var(--font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
  }
  .top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
  .flag {
    padding: 4px 16px 4px 9px; background: #98e774; color: #181818; font-size: 12px; font-weight: 500;
    clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 0 100%);
  }
  .ring {
    position: relative; width: 32px; height: 32px; padding: 0; border: none;
    background: transparent; color: var(--ink, #fff); font: inherit; font-size: 13px; cursor: pointer;
  }
  .ring:hover { color: var(--link, #98e774); }
  .ring:focus-visible { outline: 2px solid var(--link, #98e774); outline-offset: 2px; }
  .ring svg { position: absolute; inset: 0; transform: rotate(-90deg); }
  .ring circle { fill: none; stroke-width: 2; }
  .track { stroke: var(--track, #7a7b74); }
  .arc { stroke: var(--link, #98e774); stroke-dasharray: ${RING_LENGTH}; }
  .num { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 17px; }
  .right { display: flex; align-items: center; gap: 8px; }
  .url {
    display: flex; align-items: flex-start; gap: 5px; margin: -2px 0 8px;
    font-size: 12px; font-weight: 400; color: var(--mut, #b8b8b0); overflow-wrap: anywhere;
  }
  .url svg { width: 13px; height: 13px; flex-shrink: 0; margin-top: 2px; }
  .url circle, .url path { fill: none; stroke: var(--mut, #b8b8b0); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .eta { font-size: 12px; font-weight: 400; color: var(--mut, #b8b8b0); }
  .tip.slim { padding: 8px 12px; }
  .slim .top { margin-bottom: 4px; }
  .slim .url { margin: 0 0 4px; }
  .slim .msg { font-size: 13px; }
  .hide {
    min-height: 28px; padding: 0 6px; border: none; background: none; color: var(--mut, #b8b8b0); font: inherit;
    font-size: 12px; font-weight: 400; text-decoration: underline; cursor: pointer;
  }
  .hide:hover { color: var(--link, #98e774); }
  .hide:focus-visible { color: var(--link, #98e774); outline: 2px solid var(--link, #98e774); outline-offset: 2px; }
  .tip.notice { top: auto; bottom: 16px; }
  .tip.bad { border-left-color: var(--dng-bg, #ff8a80); }
  .tip.warnbox { border-left-color: var(--caution, #ff9f43); }
  .tip.stack { padding: 10px 14px; }
  .stack .top { display: none; }
  .stack .title { margin-top: 0; }
  .title { margin-top: 2px; font-weight: 500; }
  .body { margin-top: 4px; font-size: 13px; font-weight: 400; color: var(--mut, #b8b8b0); }
  .btns { display: flex; gap: 8px; margin-top: 10px; }
  .btn {
    min-height: 32px; padding: 7px 12px; border: none; background: transparent; color: var(--ink, #fff); font: inherit; font-size: 13px;
    font-weight: 500; cursor: pointer; box-shadow: inset 0 0 0 1px var(--line, #5a5b55);
  }
  .btn:hover { background: var(--ghost-hover, #2a2a2a); }
  .btn.pri { background: #98e774; color: #181818; box-shadow: none; }
  .btn.pri:hover { background: #b0f08e; }
  .btn:focus-visible { outline: 2px solid var(--link, #98e774); outline-offset: 2px; }
  .help { margin-top: 6px; font-size: 13px; font-weight: 400; color: var(--mut, #b8b8b0); overflow-wrap: anywhere; }
  .help b { color: var(--ink, #fff); font-weight: 500; white-space: nowrap; }
  .help a { color: var(--link, #98e774); font-weight: 500; text-decoration: underline; }
  .help a:hover { color: var(--ink, #fff); }
  .help a:focus-visible { outline: 2px solid var(--link, #98e774); outline-offset: 2px; }
  .title:focus { outline: none; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (forced-colors: active) {
    .tip { border: 1px solid CanvasText; border-left-width: 4px; background: Canvas; color: CanvasText; }
    .flag { forced-color-adjust: none; background: Highlight; color: HighlightText; }
    .btn { border: 1px solid ButtonText; box-shadow: none; }
    .btn.pri { border-width: 3px; }
    .track { stroke: GrayText; }
    .arc { stroke: Highlight; }
    .url circle, .url path { stroke: CanvasText; }
    .help a { color: LinkText; }
    .hide { color: LinkText; }
    .ring:focus-visible, .btn:focus-visible, .help a:focus-visible, .hide:focus-visible { outline-color: Highlight; }
  }
`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// In the help line, phone numbers are bold and never split across lines, and web addresses
// on an approved site become links (anything else stays plain text).
const PHONE = /\+\d[\d ]{8,}\d/;
const LINK = /https:\/\/[^\s]+/;
const HELP_TOKEN = new RegExp(`${PHONE.source}|${LINK.source}`);

function approvedUrl(text) {
  try {
    const u = new URL(text);
    return TIP_SITES.some((s) => new URL(s.url).origin === u.origin) ? u : null;
  } catch (e) {
    return null;
  }
}

function helpLine(text) {
  const line = el('div', 'help');
  let rest = text;
  for (;;) {
    const m = rest.match(HELP_TOKEN);
    if (!m) {
      line.append(rest);
      break;
    }
    line.append(rest.slice(0, m.index));
    if (PHONE.test(m[0])) {
      line.append(el('b', '', m[0].replace(/ /g, '\u00a0')));
    } else {
      const u = approvedUrl(m[0]);
      if (u) {
        const a = el('a', '', `${u.host} \u2197`);
        a.href = u.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        line.append(a);
      } else {
        line.append(m[0]);
      }
    }
    rest = rest.slice(m.index + m[0].length);
  }
  return line;
}

// Small globe icon + the page's real host, so a lookalike address stands out
function urlLine(hostname) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS(NS, 'circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '12');
  circle.setAttribute('r', '9');
  const equator = document.createElementNS(NS, 'path');
  equator.setAttribute('d', 'M3 12h18');
  const meridian = document.createElementNS(NS, 'path');
  meridian.setAttribute('d', 'M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z');
  svg.append(circle, equator, meridian);
  const line = el('div', 'url');
  line.append(svg, el('span', '', hostname));
  return line;
}

// The tip card, so other cards can stack under it. Listeners run when the tip closes.
let tipCard = null;
const tipListeners = [];

function showTip(message, help, opts = {}) {
  const slim = !!opts.slim;
  const total = slim ? SLIM_SECONDS : TIP_SECONDS;
  const host = el('div');
  if (window.__ggTheme) window.__ggTheme.apply(host);
  const shadow = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(TIP_CSS);
  shadow.adoptedStyleSheets = [sheet];

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  const [track, arc] = ['track', 'arc'].map((cls) => {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('class', cls);
    circle.setAttribute('cx', '16');
    circle.setAttribute('cy', '16');
    circle.setAttribute('r', '13');
    return circle;
  });
  svg.append(track, arc);

  const num = el('span', 'num', '×');
  const eta = el('span', 'eta');
  const ring = el('button', 'ring');
  ring.type = 'button';
  ring.append(svg, num);

  const msg = el('div', 'msg', message);
  const top = el('div', 'top');
  const right = el('div', 'right');
  let hideBtn = null;
  if (slim) {
    hideBtn = el('button', 'hide', `Hide ${HIDE_DAYS} days`);
    hideBtn.type = 'button';
    right.append(hideBtn, ring);
  } else {
    right.append(eta, ring);
  }
  top.append(el('span', 'flag', 'giffgaff Assistant'), right);
  const card = el('div', slim ? 'tip slim' : 'tip');
  card.append(top, urlLine(location.hostname), msg);
  if (!slim && help) card.appendChild(helpLine(help));
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'giffgaff Assistant tip');
  // Screen readers announce changes to a live region that already exists, so it is added empty
  // and filled a moment later. First in the page, so it is the first Tab stop.
  const liveRegion = el('div', 'sr');
  liveRegion.setAttribute('role', 'status');
  shadow.append(card, liveRegion);
  document.documentElement.prepend(host);
  setTimeout(() => {
    liveRegion.textContent = `giffgaff Assistant. ${location.hostname}. ${message}${!slim && help ? `. ${help}` : ''}`;
  }, 150);
  tipCard = card;

  // Some sites rewrite <html> or call document.open(), which drops the card.
  // Put it back until it closes itself.
  let closed = false;
  const observer = new MutationObserver(() => {
    if (closed || host.isConnected) return;
    document.documentElement.prepend(host);
    watch();
  });
  const watch = () => {
    observer.disconnect();
    observer.observe(document, { childList: true });
    observer.observe(document.documentElement, { childList: true });
  };
  watch();

  // Countdown: the ring drains and the number shows whole seconds left.
  // Hover or keyboard focus pauses it. With reduced motion the ring steps
  // once a second instead of sweeping.
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let left = total;
  let last = 0;
  let paused = false;
  let raf = 0;

  const paint = () => {
    const keep = live.keepTipsOpen;
    const shown = keep ? -1 : Math.ceil(left);
    const frac = keep ? 1 : (reduceMotion ? shown : left) / total;
    arc.style.strokeDashoffset = String(RING_LENGTH * (1 - frac));
    if (eta.dataset.s !== String(shown)) {
      eta.dataset.s = String(shown);
      eta.textContent = keep ? 'Stays open' : `Closes in ${shown}s`;
      ring.setAttribute('aria-label', keep ? 'Close tip' : `Close tip, closing in ${shown} seconds`);
    }
  };
  const close = () => {
    closed = true;
    observer.disconnect();
    cancelAnimationFrame(raf);
    host.remove();
    tipCard = null;
    tipListeners.forEach((fn) => fn());
  };
  const tick = (now) => {
    if (live.keepTipsOpen) left = total;
    else if (last && !paused) left = Math.max(0, left - (now - last) / 1000);
    last = now;
    paint();
    if (left <= 0) close();
    else raf = requestAnimationFrame(tick);
  };

  const pause = () => { paused = true; };
  const resume = () => { paused = false; last = 0; };
  card.addEventListener('mouseenter', pause);
  card.addEventListener('mouseleave', resume);
  card.addEventListener('focusin', pause);
  card.addEventListener('focusout', resume);
  ring.addEventListener('click', close);
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  if (hideBtn) hideBtn.addEventListener('click', () => { if (opts.onHide) opts.onHide(); close(); });

  paint();
  raf = requestAnimationFrame(tick);
}

// ─── Notices (offline banner) ────────────────────
// Small cards bottom-right, built the same way as the tip: closed shadow root, constructed stylesheet.

const notices = {};
const noticeOrder = []; // bottom-right notices, oldest first. Caps Lock sits under the tip instead.

// Stack bottom-right notices upward, newest at the bottom, 8px apart, so none hides another
function layoutNotices() {
  let offset = 16;
  for (let i = noticeOrder.length - 1; i >= 0; i--) {
    const n = notices[noticeOrder[i]];
    if (!n) continue;
    n.card.style.top = 'auto';
    n.card.style.bottom = `${offset}px`;
    offset += n.card.offsetHeight + 8;
  }
}

function openNotice(key, kind) {
  if (notices[key]) notices[key].remove();
  const host = el('div');
  if (window.__ggTheme) window.__ggTheme.apply(host);
  const shadow = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(TIP_CSS);
  shadow.adoptedStyleSheets = [sheet];
  const card = el('div', `tip notice ${kind}`.trim());
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', 'giffgaff Assistant');
  // Empty live region first, filled by fillNotice, so screen readers announce it
  const liveRegion = el('div', 'sr');
  liveRegion.setAttribute('role', 'status');
  card.liveRegion = liveRegion;
  shadow.append(card, liveRegion);
  document.documentElement.prepend(host);
  const stacked = /\bstack\b/.test(kind);
  const api = {
    card,
    remove() {
      host.remove();
      delete notices[key];
      const at = noticeOrder.indexOf(key);
      if (at >= 0) noticeOrder.splice(at, 1);
      layoutNotices();
    },
  };
  notices[key] = api;
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.remove(); });
  if (!stacked) noticeOrder.push(key);
  return api;
}

function fillNotice(card, title, body, buttons = [], opts = {}) {
  card.textContent = '';
  const top = el('div', 'top');
  top.append(el('span', 'flag', 'giffgaff Assistant'));
  const heading = el('div', 'title', title);
  heading.tabIndex = -1;
  card.append(top, heading);
  if (body) card.append(el('div', 'body', body));
  if (buttons.length) {
    const row = el('div', 'btns');
    for (const [label, primary, onClick] of buttons) {
      const b = el('button', primary ? 'btn pri' : 'btn', label);
      b.type = 'button';
      b.addEventListener('click', onClick);
      row.appendChild(b);
    }
    card.appendChild(row);
  }
  layoutNotices();
  // A step change replaces the button that had focus, so focus moves to the new heading
  if (opts.focus) heading.focus();
  const text = body ? `${title}. ${body}` : title;
  if (card.liveRegion) {
    card.liveRegion.textContent = '';
    setTimeout(() => { card.liveRegion.textContent = text; }, 150);
  }
}

// Settings, kept current while the page is open (the popup's toggles act at once)
const live = { ...SETTINGS_DEFAULTS };
let connCtl = null;
let capsCtl = null;

// Connection watch: banner while offline, brief "Back online", and the toolbar badge follows
function watchConnection() {
  const send = (online) => chrome.runtime.sendMessage({ type: 'giffgaff-connection', online }).catch(() => {});
  const apply = (online) => {
    if (!live.connectionWatch) return;
    send(online);
    if (!online) {
      const n = openNotice('conn', 'bad');
      fillNotice(n.card, "You're offline", "Check your Wi-Fi. This goes away when you're back online.");
    } else if (notices.conn) {
      const n = openNotice('conn', '');
      fillNotice(n.card, 'Back online', '');
      setTimeout(() => n.remove(), 2500);
    }
  };
  window.addEventListener('offline', () => apply(false));
  window.addEventListener('online', () => apply(true));
  return {
    // Called when the setting changes
    refresh() {
      if (!live.connectionWatch) {
        if (notices.conn) notices.conn.remove();
        send(true); // badge back to the plain tick
      } else if (!navigator.onLine) {
        apply(false);
      }
    },
    start() { if (!navigator.onLine) apply(false); },
  };
}

// Caps Lock warning: a second card top-right, stacked under the tip (or in the corner once the tip is gone)
function watchCaps() {
  let n = null;
  const place = () => {
    if (!n) return;
    const top = tipCard && tipCard.isConnected ? tipCard.getBoundingClientRect().bottom + 8 : 16;
    n.card.style.top = `${top}px`;
    n.card.style.bottom = 'auto';
  };
  tipListeners.push(place);
  const show = (on) => {
    if (on && !n) {
      n = openNotice('caps', 'warnbox stack');
      fillNotice(n.card, 'Caps Lock is on', 'Passwords are case sensitive.');
      place();
    } else if (on) {
      place();
    } else if (n) {
      n.remove();
      n = null;
    }
  };
  const isPassword = (t) => t instanceof HTMLInputElement && t.type === 'password';
  const check = (e) => {
    if (live.capsWarning && isPassword(e.target) && typeof e.getModifierState === 'function') show(e.getModifierState('CapsLock'));
  };
  document.addEventListener('keydown', check, true);
  document.addEventListener('keyup', check, true);
  document.addEventListener('focusout', (e) => { if (isPassword(e.target)) show(false); }, true);
  window.addEventListener('resize', place);
  return { refresh() { if (!live.capsWarning) show(false); } };
}

// ─── Smart repeat ─────────────────────────────────────────────────
// Per-site visit count. If a tip's wording changes the count starts again, so changed tips show in full.

function fingerprint(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h);
}

async function countVisit(site) {
  const { visits = {} } = await chrome.storage.local.get('visits');
  const h = fingerprint(`${site.message}|${site.help || ''}`);
  let v = visits[site.url];
  if (!v || v.h !== h) v = { n: 0, h, until: 0 };
  v.n += 1;
  visits[site.url] = v;
  await chrome.storage.local.set({ visits });
  return v;
}

async function hideSite(site) {
  try {
    const { visits = {} } = await chrome.storage.local.get('visits');
    if (visits[site.url]) visits[site.url].until = Date.now() + HIDE_DAYS * 24 * 60 * 60 * 1000;
    await chrome.storage.local.set({ visits });
  } catch (e) { /* ignore */ }
}

function applyLiveSettings() {
  if (connCtl) connCtl.refresh();
  if (capsCtl) capsCtl.refresh();
}

async function run(site) {
  const settings = await getSettings();
  Object.assign(live, settings);
  const opts = {};
  let show = true;
  if (settings.smartRepeat) {
    try {
      const v = await countVisit(site);
      if (v.until > Date.now()) show = false;
      else if (v.n > SLIM_AFTER) opts.slim = true;
      opts.onHide = () => hideSite(site);
    } catch (e) { /* storage unavailable: show the full tip */ }
  }
  if (show) showTip(site.message, site.help, opts);
  connCtl = watchConnection();
  capsCtl = watchCaps();
  connCtl.start();
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.settings) return;
      Object.assign(live, SETTINGS_DEFAULTS, changes.settings.newValue || {});
      applyLiveSettings();
    });
  } catch (e) { /* ignore */ }
}

// Guard lives in the content script's own JS world, so a page can't pre-empt it by creating an element
if (!window.__giffgaffTipShown) {
  window.__giffgaffTipShown = true;
  const site = TIP_SITES.find((s) => location.href.startsWith(s.url));
  if (site) {
    chrome.runtime.sendMessage({ type: 'giffgaff-site-match' }).catch(() => {});
    run(site);
  }
}
