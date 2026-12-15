// Shared look for the on-page cards (tip card, copy dialog, share note, shield note).
// One font (Rubik, from cardfont.css, which the background inserts into a page only when a card is about to
// show, so pages without a card never load it), one set of colour roles, and the same
// Light and Dark choice as Settings. Each card reads these as CSS variables.
(() => {
  if (window.__ggTheme) return;
  const FAMILY = "'GG Rubik', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const DARK = '--surf:#181818;--ink:#ffffff;--mut:#b8b8b0;--link:#98e774;--line:#3a3a3a;--track:#8a8a83;--sec:#98e774;--sec-hover:rgba(128,128,128,.16);--caution:#ff9f43;--dng-bg:#ff8a80;--dng-ink:#181818;--dng-hover:#ffb3ab;--hover-fill:#b0f08e;--ghost-hover:rgba(128,128,128,.16);--pri:#98e774;--pri-ink:#181818;--pri-hover:#b0f08e;--bad:#ff8a80;--sec2:#b8b8b0;--code-bg:#262626;';
  const LIGHT = '--surf:#ffffff;--ink:#181818;--mut:#5f5f58;--link:#28660e;--line:#dcdcd4;--track:#8a8a83;--sec:#28660e;--sec-hover:rgba(128,128,128,.16);--caution:#a65200;--dng-bg:#c62828;--dng-ink:#ffffff;--dng-hover:#a31f1f;--hover-fill:#b0f08e;--ghost-hover:rgba(128,128,128,.16);--pri:#98e774;--pri-ink:#181818;--pri-hover:#b0f08e;--bad:#c62828;--sec2:#5f5f58;--code-bg:#f1f1ec;';
  let mode = 'system';
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  const load = () => { try { chrome.storage.local.get('settings').then(({ settings }) => { mode = (settings && settings.theme) || 'system'; }).catch(() => {}); } catch (e) { /* ignore */ } };
  load();
  try { chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.settings) load(); }); } catch (e) { /* ignore */ }
  const isLight = () => mode === 'light' || (mode === 'system' && !!mq && mq.matches);
  // Ask once per page. Until it arrives (or if it can't), cards use the system font.
  let fontAsked = false;
  const ensureFont = () => {
    if (fontAsked) return;
    fontAsked = true;
    // Sign-in tip pages always show a card, so they get the font with their content script already
    try { if ([...document.fonts].some((f) => f.family.includes('GG Rubik'))) return; } catch (e) { /* ask anyway */ }
    try { chrome.runtime.sendMessage({ type: 'giffgaff-font' }).catch(() => {}); } catch (e) { /* extension reloaded */ }
  };
  // Put the variables on a card's host element, then it and everything inside it can use them
  const apply = (host) => { ensureFont(); host.style.cssText += `;${isLight() ? LIGHT : DARK}--font:${FAMILY};`; };
  // The giffgaff Assistant flag, for any card's shadow root. Every on-page card carries it.
  const FLAG_CSS = ".flag{display:inline-block;flex-shrink:0;white-space:nowrap;padding:4px 16px 4px 9px;background:#98e774;color:#181818;font:500 12px/1.4 var(--font);clip-path:polygon(0 0,calc(100% - 8px) 0,100% 50%,calc(100% - 8px) 100%,0 100%)}@media (forced-colors:active){.flag{forced-color-adjust:none;background:Highlight;color:HighlightText}}";
  const flag = () => { const f = document.createElement('span'); f.className = 'flag'; f.textContent = 'giffgaff Assistant'; return f; };
  // Two kinds of card. Telling cards (tip, offline, Caps Lock, service status, screen share FYI) stack in
  // one column in the top right, 360px wide, 16px title, round close. Stopping cards (Okta guard, copy
  // warning, shield) sit in the centre, 480px wide, 20px title. Every card has a 4px top edge whose colour
  // means one thing: lime = tip, orange = heads-up, red = blocked.
  const CARD_CSS = ".hd{display:flex;align-items:center;gap:8px}"
    + ".hd .site{flex:1;min-width:0;text-align:right;font:400 12px/1.3 var(--font);color:var(--mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"
    + ".hd .x{flex:none;width:32px;height:32px;display:grid;place-items:center;margin:0;padding:0;background:none;border:0;border-radius:50%;color:var(--mut);font:400 14px/1 var(--font);cursor:pointer}"
    + ".hd .x:hover{background:var(--ghost-hover);color:var(--ink)}.hd .x:focus-visible{outline:2px solid var(--link);outline-offset:2px}"
    + "@media (forced-colors:active){.hd .x{border:1px solid ButtonText;color:ButtonText}}";
  // Header row: flag, then the page's site name on the right (optional), then the close button (optional)
  const header = (site, onClose, closeLabel) => {
    const hd = document.createElement('div');
    hd.className = 'hd';
    hd.append(flag());
    const s = document.createElement('span');
    s.className = 'site';
    s.textContent = site || '';
    hd.append(s);
    if (onClose) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'x';
      x.textContent = '✕';
      x.setAttribute('aria-label', closeLabel || 'Close');
      x.addEventListener('click', onClose);
      hd.append(x);
    }
    return hd;
  };
  // The top-right column every telling card joins, newest on top
  const stack = () => {
    let s = document.getElementById('gg-assistant-stack');
    if (!s) {
      s = document.createElement('div');
      s.id = 'gg-assistant-stack';
      s.style.cssText = 'all:initial!important;position:fixed!important;top:16px!important;right:16px!important;z-index:2147483647!important;display:flex!important;flex-direction:column!important;gap:8px!important;width:max-content!important;min-width:min(360px,calc(100vw - 32px))!important;max-width:min(560px,calc(100vw - 32px))!important;pointer-events:none!important';
    }
    // First in the page, so a keyboard or screen reader user meets the tip before the sign-in form
    if (!s.isConnected) (document.body || document.documentElement).prepend(s);
    return s;
  };
  const join = (host) => {
    host.style.setProperty('display', 'block', 'important');
    host.style.setProperty('pointer-events', 'auto', 'important');
    stack().prepend(host);
  };
  window.__ggTheme = { apply, FLAG_CSS, flag, CARD_CSS, header, stack, join };
})();
