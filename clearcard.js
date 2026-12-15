// The confirm card for right-click "Clear this site". Injected only after the person picks the menu item.
// window.__ggClearAsk(host) shows the card and resolves true for Clear and reload, false otherwise.
// The card is in a closed shadow root and ignores clicks the page makes up (not isTrusted).
(() => {
  if (window.__ggClearAsk) return;
  // Chrome clears cookies for the whole registrable domain. Name it so nobody is surprised.
  const TWO_PART = /\.(co|org|gov|ac|me|ltd|plc|net|sch|nhs)\.uk$|\.(com|net|org|gov|edu)\.au$/;
  const site = (h) => { const p = h.split('.'); return p.slice(TWO_PART.test(h) ? -3 : -2).join('.'); };
  const STYLE = `.scrim{position:fixed;inset:0;background:rgba(0,0,0,.6)}
.c{position:relative;z-index:1;width:440px;max-width:calc(100vw - 32px);box-sizing:border-box;background:var(--surf);color:var(--ink);font:14px/1.45 var(--font);border-top: 4px solid var(--caution);padding:16px 18px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
h2{margin:10px 0 4px;font-size:20px;line-height:1.25;font-weight:500;overflow-wrap:anywhere}p{margin:0 0 8px;color:var(--mut)}b{color:var(--ink);font-weight:500}
.b{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
button{font:inherit;font-weight:500;border:1px solid var(--pri);background:var(--pri);color:var(--pri-ink);padding:0 14px;min-height:36px;cursor:pointer}
button:hover{background:var(--pri-hover);border-color:var(--pri-hover)}
button.g{background:none;color:var(--ink);border-color:var(--sec2);font-weight:500}button.g:hover{background:var(--ink);border-color:var(--ink);color:var(--surf)}
button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}` + ((window.__ggTheme && window.__ggTheme.FLAG_CSS) || '');
  let open = null;
  window.__ggClearAsk = (host) => new Promise((resolve) => {
    if (open) open(false);
    const box = document.createElement('div');
    box.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:flex!important;align-items:center!important;justify-content:center!important';
    if (window.__ggTheme) window.__ggTheme.apply(box);
    const root = box.attachShadow({ mode: 'closed' });
    try { const css = new CSSStyleSheet(); css.replaceSync(STYLE); root.adoptedStyleSheets = [css]; } catch (e) { /* plain text still shows */ }
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const prevFocus = document.activeElement;
    const done = (yes) => {
      open = null;
      box.remove();
      document.removeEventListener('keydown', onKey, true);
      try { if (!yes && prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) { /* ignore */ }
      resolve(yes);
    };
    open = done;
    const btn = (label, cls, yes) => {
      const b = el('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', (e) => { if (e.isTrusted) done(yes); });
      return b;
    };
    const scrim = el('div', 'scrim');
    scrim.addEventListener('click', (e) => { if (e.isTrusted) done(false); });
    const c = el('div', 'c');
    c.setAttribute('role', 'alertdialog');
    c.setAttribute('aria-modal', 'true');
    c.setAttribute('aria-labelledby', 'gg-clear-t');
    if (window.__ggTheme) c.append(window.__ggTheme.flag());
    const t = el('h2', '', `Clear cookies and cache for ${host}?`);
    t.id = 'gg-clear-t';
    const p1 = el('p', '', 'You’ll be signed out of this site, and the page reloads fresh.');
    const p2 = el('p');
    const reg = site(host);
    p2.append('Chrome clears cookies for all of ', el('b', '', reg), reg === host ? '. ' : `, so other ${reg} sign-ins go too. `, 'This can’t be undone.');
    const row = el('div', 'b');
    const go = btn('Clear and reload', '', true);
    const no = btn('Cancel', 'g', false);
    row.append(no, go);
    c.append(t, p1, p2, row);
    root.append(scrim, c);
    const onKey = (e) => { if (e.key === 'Escape' && e.isTrusted) { e.stopPropagation(); done(false); } };
    document.addEventListener('keydown', onKey, true);
    document.documentElement.append(box);
    no.focus(); // the safe choice has focus, so a stray Enter clears nothing
  });
})();
