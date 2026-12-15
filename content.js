// ─── IT tip card ──────────────────────────────────────────────────
// On a listed site, show a small card in the top-right column. It floats over
// the page (nothing is pushed) inside a shadow root, so site CSS can't touch
// it. Styles go in a constructed stylesheet because strict site CSPs (Okta)
// block <style> tags. A bar along the bottom counts down to when it closes itself.

const TIP_SECONDS = 10;

const TIP_CSS = `
  :host { all: initial; }
  .tip {
    position: relative; width: 100%; box-sizing: border-box; padding: 14px 16px 16px;
    background: var(--surf, #181818); color: var(--ink, #fff); border-top: 4px solid var(--link, #98e774);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    font: 400 14px/1.45 var(--font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
  }
  .ttl, .title { margin: 8px 0 4px; font-size: 16px; font-weight: 500; line-height: 1.3; }
  .msg { font-weight: 500; }
  .bar { height: 3px; background: var(--track, #8a8a83); margin-top: 10px; overflow: hidden; }
  .bar i { display: block; height: 100%; width: 100%; background: var(--link, #98e774); }
  .tip.bad { border-top-color: var(--dng-bg, #ff8a80); }
  .tip.warnbox { border-top-color: var(--caution, #ff9f43); }
  .body { margin-top: 2px; font-size: 13px; color: var(--mut, #b8b8b0); }
  .btns { display: flex; gap: 8px; margin-top: 10px; }
  .btn {
    min-height: 32px; padding: 7px 12px; border: none; background: transparent; color: var(--ink, #fff); font: inherit; font-size: 13px;
    font-weight: 500; cursor: pointer; box-shadow: inset 0 0 0 1px var(--sec2, #b8b8b0);
  }
  .btn:hover { background: var(--ghost-hover, rgba(128,128,128,.16)); }
  .btn.pri { background: #98e774; color: #181818; box-shadow: none; }
  .btn.pri:hover { background: #b0f08e; }
  .btn:focus-visible { outline: 2px solid var(--link, #98e774); outline-offset: 2px; }
  .help { margin-top: 6px; font-size: 13px; color: var(--mut, #b8b8b0); overflow-wrap: anywhere; }
  .help b { color: var(--ink, #fff); font-weight: 500; white-space: nowrap; }
  .help a { color: var(--link, #98e774); font-weight: 500; text-decoration: underline; }
  .help a:hover { color: var(--ink, #fff); }
  .help a:focus-visible { outline: 2px solid var(--link, #98e774); outline-offset: 2px; }
  .title:focus { outline: none; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (forced-colors: active) {
    .tip { border: 1px solid CanvasText; border-top-width: 4px; background: Canvas; color: CanvasText; }
    .flag { forced-color-adjust: none; background: Highlight; color: HighlightText; }
    .btn { border: 1px solid ButtonText; box-shadow: none; }
    .btn.pri { border-width: 3px; }
    .bar { background: GrayText; } .bar i { background: Highlight; }
    .help a { color: LinkText; }
    .btn:focus-visible, .help a:focus-visible { outline-color: Highlight; }
  }
` + ((window.__ggTheme && window.__ggTheme.FLAG_CSS) || '') + ((window.__ggTheme && window.__ggTheme.CARD_CSS) || '');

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

function placeCard(host) {
  if (window.__ggTheme && window.__ggTheme.join) window.__ggTheme.join(host);
  else document.documentElement.prepend(host);
}

function showTip(message, help) {
  const total = TIP_SECONDS;
  const host = el('div');
  if (window.__ggTheme) window.__ggTheme.apply(host);
  const shadow = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(TIP_CSS);
  shadow.adoptedStyleSheets = [sheet];

  // Header: flag, the page's real host (so a lookalike address stands out), and the close button
  const hd = window.__ggTheme ? window.__ggTheme.header(location.hostname, () => close(), 'Close tip') : el('div');
  const x = hd.querySelector('.x');
  const card = el('div', 'tip');
  card.append(hd);
  card.append(el('div', 'ttl', 'How to sign in'));
  card.append(el('div', 'msg', message));
  if (help) card.appendChild(helpLine(help));
  // Time left, as a bar that empties, like the screen share card
  const bar = el('div', 'bar');
  const fill = el('i');
  bar.append(fill);
  bar.setAttribute('aria-hidden', 'true');
  card.append(bar);
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'giffgaff Assistant tip');
  // Screen readers announce changes to a live region that already exists, so it is added empty
  // and filled a moment later.
  const liveRegion = el('div', 'sr');
  liveRegion.setAttribute('role', 'status');
  shadow.append(card, liveRegion);
  placeCard(host);
  setTimeout(() => {
    liveRegion.textContent = `giffgaff Assistant. ${location.hostname}. ${message}${help ? `. ${help}` : ''}`;
  }, 150);

  // Some sites rewrite <html> or call document.open(), which drops the card.
  // Put it back until it closes itself.
  let closed = false;
  const observer = new MutationObserver(() => {
    if (closed || host.isConnected) return;
    placeCard(host);
    watch();
  });
  const watch = () => {
    observer.disconnect();
    observer.observe(document, { childList: true });
    observer.observe(document.documentElement, { childList: true });
  };
  watch();

  // Countdown: the bar empties. Hover or keyboard focus pauses it. With reduced motion
  // it steps once a second instead of sliding.
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let left = total;
  let last = 0;
  let paused = false;
  let raf = 0;
  let said = '';

  const paint = () => {
    const shown = Math.ceil(left);
    const frac = (reduceMotion ? shown : left) / total;
    fill.style.width = `${Math.max(0, frac) * 100}%`;
    const label = `Close tip, closing in ${shown} seconds`;
    if (x && said !== label) { said = label; x.setAttribute('aria-label', label); }
  };
  function close() {
    if (closed) return;
    closed = true;
    observer.disconnect();
    cancelAnimationFrame(raf);
    host.remove();
  }
  const tick = (now) => {
    if (last && !paused) left = Math.max(0, left - (now - last) / 1000);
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
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  paint();
  raf = requestAnimationFrame(tick);
}

// ─── Notices (offline, Caps Lock) ────────────────
// Telling cards in the same top-right column as the tip, built the same way.

const notices = {};

function openNotice(key, kind) {
  if (notices[key]) notices[key].remove();
  const host = el('div');
  if (window.__ggTheme) window.__ggTheme.apply(host);
  const shadow = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(TIP_CSS);
  shadow.adoptedStyleSheets = [sheet];
  const card = el('div', `tip ${kind}`.trim());
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', 'giffgaff Assistant');
  // Empty live region first, filled by fillNotice, so screen readers announce it
  const liveRegion = el('div', 'sr');
  liveRegion.setAttribute('role', 'status');
  card.liveRegion = liveRegion;
  shadow.append(card, liveRegion);
  placeCard(host);
  const api = {
    card,
    remove() {
      host.remove();
      if (notices[key] === api) delete notices[key]; // else an older card: a newer one has taken its place
    },
  };
  card.closeCard = () => api.remove();
  notices[key] = api;
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.remove(); });
  return api;
}

function fillNotice(card, title, body, buttons = [], opts = {}) {
  card.textContent = '';
  const top = window.__ggTheme ? window.__ggTheme.header('', card.closeCard, 'Close') : el('div');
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
  let backTimer = null;
  const apply = (online) => {
    if (!live.connectionWatch) return;
    send(online);
    clearTimeout(backTimer);
    if (!online) {
      const n = openNotice('conn', 'warnbox'); // a heads-up, so orange: red means something was blocked
      fillNotice(n.card, "You\u2019re offline", "Check your Wi-Fi. This goes away when you\u2019re back online.");
    } else if (notices.conn) {
      const n = openNotice('conn', '');
      fillNotice(n.card, 'Back online', '');
      backTimer = setTimeout(() => n.remove(), 2500);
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

// Caps Lock warning: a telling card in the top-right column
function watchCaps() {
  let n = null;
  const show = (on) => {
    if (on && !n) {
      n = openNotice('caps', 'warnbox');
      fillNotice(n.card, 'Caps Lock is on', 'Passwords are case sensitive.');
    } else if (!on && n) {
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
  return { refresh() { if (!live.capsWarning) show(false); } };
}

function applyLiveSettings() {
  if (connCtl) connCtl.refresh();
  if (capsCtl) capsCtl.refresh();
}

async function run(site) {
  await ensureDefaults();
  const settings = await getSettings();
  Object.assign(live, settings);
  showTip(site.message, site.help);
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
