// Okta sign-in guard. Runs on Okta's own domains (okta.com, okta-emea.com, oktapreview.com) once turned on. It only acts on a page showing Okta's sign-in form
// (the sign-in widget), so other Okta-run pages such as support.okta.com are left alone. On such a page that
// is not approved (see oktalist.js), password boxes can't be typed in, pasted into or filled, and the form
// can't be sent with a password. It never reads what is on the page beyond finding the form and password
// boxes, and it stores nothing.
(() => {
  if (window.__ggOktaGuard) return;
  window.__ggOktaGuard = true;
  if (window.top !== window) return;

  const host = location.hostname;
  let blocking = false;
  let list = null;
  let candidate = false; // guard on, page not approved: block as soon as Okta's sign-in form shows
  let waiter = null;
  // Okta's sign-in widget, in its classic and Identity Engine versions
  const WIDGET = '#okta-sign-in, [data-se="o-form"]';
  const hasWidget = () => !!document.querySelector(WIDGET);
  let cardHost = null;
  let cardHidden = false;
  let observer = null;
  let sweep = null;
  let autofillStyle = null;

  const isPw = (el) => el instanceof HTMLInputElement && (el.type === 'password' || el.dataset.ggOktaLocked === '1');

  const lock = (el) => {
    if (el.dataset.ggOktaLocked === '1') return;
    el.dataset.ggOktaLocked = '1';
    el.dataset.ggOktaPh = el.getAttribute('placeholder') ?? '\u0000';
    el.dataset.ggOktaRo = el.readOnly ? '1' : '0';
    el.readOnly = true;
    el.value = '';
    el.setAttribute('placeholder', 'Blocked by giffgaff Assistant');
    el.setAttribute('aria-describedby', 'gg-okta-guard-note');
    el.style.setProperty('outline', '3px solid #ff8a80', 'important');
    el.style.setProperty('cursor', 'not-allowed', 'important');
  };
  const unlock = (el) => {
    if (el.dataset.ggOktaLocked !== '1') return;
    el.readOnly = el.dataset.ggOktaRo === '1';
    if (el.dataset.ggOktaPh === '\u0000') el.removeAttribute('placeholder'); else el.setAttribute('placeholder', el.dataset.ggOktaPh);
    el.removeAttribute('aria-describedby');
    el.style.removeProperty('outline');
    el.style.removeProperty('cursor');
    delete el.dataset.ggOktaLocked; delete el.dataset.ggOktaPh; delete el.dataset.ggOktaRo;
  };
  const lockAll = () => document.querySelectorAll('input[type=password]').forEach(lock);
  const clearValues = () => document.querySelectorAll('input[data-gg-okta-locked="1"]').forEach((el) => { if (el.value) el.value = ''; });

  // Capture phase on the whole page, so the sign-in form's own code never sees a password
  const stop = (e) => {
    if (!blocking) return;
    const t = e.target;
    if (e.type === 'submit') {
      if (t instanceof HTMLFormElement && t.querySelector('input[data-gg-okta-locked="1"], input[type=password]')) { e.preventDefault(); e.stopImmediatePropagation(); showCard(true); }
      return;
    }
    if (!isPw(t)) return;
    if (e.type === 'input' || e.type === 'change') { t.value = ''; e.stopImmediatePropagation(); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'focusin') t.blur();
    showCard(true);
  };
  ['focusin', 'keydown', 'beforeinput', 'paste', 'drop', 'input', 'change', 'submit'].forEach((type) => document.addEventListener(type, stop, true));

  function showCard(force) {
    if (force) cardHidden = false;
    if (cardHidden || !document.documentElement) return;
    if (cardHost) return;
    cardHost = document.createElement('div');
    cardHost.style.cssText = 'all:initial!important;position:fixed!important;top:50%!important;left:50%!important;transform:translate(-50%,-50%)!important;z-index:2147483647!important';
    if (window.__ggTheme) window.__ggTheme.apply(cardHost);
    const root = cardHost.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(`.c{width:min(480px,calc(100vw - 32px));box-sizing:border-box;background:var(--surf);color:var(--ink);font:14px/1.45 var(--font);border-top: 4px solid var(--dng-bg);padding:16px 20px 20px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
h4{margin:8px 0 4px;font-size:20px;font-weight:500;line-height:1.25}p{margin:0 0 12px;color:var(--mut)}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.go{font:inherit;font-weight:500;background:var(--pri);color:var(--pri-ink);border:1px solid var(--pri);padding:0 14px;min-height:36px;cursor:pointer}
.go:hover{background:var(--pri-hover);border-color:var(--pri-hover)}
.sec{font:inherit;font-weight:500;background:none;color:var(--ink);border:1px solid var(--mut);padding:0 14px;min-height:36px;cursor:pointer}
.sec:hover{background:var(--ink);color:var(--surf)}
.foot{margin-top:10px}.lnk{font:inherit;font-size:13px;background:none;border:0;padding:0;color:var(--mut);text-decoration:underline;cursor:pointer}.lnk:hover{color:var(--ink)}
button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}` + ((window.__ggTheme && window.__ggTheme.FLAG_CSS) || '') + ((window.__ggTheme && window.__ggTheme.CARD_CSS) || ''));
    root.adoptedStyleSheets = [css];
    const c = document.createElement('div');
    c.className = 'c';
    c.id = 'gg-okta-guard-note';
    c.setAttribute('role', 'alert');
    if (window.__ggTheme) c.append(window.__ggTheme.header(host)); // stopping card: no ✕, you choose an action
    const h4 = document.createElement('h4');
    h4.textContent = 'Not an approved sign-in page';
    const p = document.createElement('p');
    p.textContent = onOkta(host)
      ? "This Okta page isn\u2019t on giffgaff\u2019s approved list, so the password box is blocked."
      : "This page shows Okta\u2019s sign-in form but isn\u2019t on giffgaff\u2019s approved list, so the password box is blocked.";
    const row = document.createElement('div');
    row.className = 'row';
    const real = list && list.home;
    if (real) {
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'go';
      go.textContent = `Go to ${real}`;
      go.addEventListener('click', () => { location.href = `https://${real}/`; });
      row.append(go);
    }
    // Report: an email to IT with the address, so a real page can be approved and a fake one taken down
    const rep = document.createElement('button');
    rep.type = 'button';
    rep.className = 'sec';
    rep.textContent = 'Report';
    rep.addEventListener('click', () => {
      const subject = `Okta sign-in page to check: ${host}`;
      const body = `giffgaff Assistant blocked the password box on this page:\n${location.origin}${location.pathname}\n\nIs it real? (Add anything you know about how you got here.)`;
      const to = (list && list.reportEmail) || '';
      window.open(`mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, '_blank');
      rep.textContent = 'Email opened';
    });
    row.append(rep);
    const hide = document.createElement('button');
    hide.type = 'button';
    hide.className = 'lnk';
    hide.textContent = 'Hide this card';
    hide.addEventListener('click', () => { cardHidden = true; removeCard(); });
    const foot = document.createElement('div');
    foot.className = 'foot';
    foot.append(hide);
    c.append(h4, p, row, foot);
    root.append(c);
    document.documentElement.append(cardHost);
  }
  function removeCard() { if (cardHost) { cardHost.remove(); cardHost = null; } }

  function start() {
    lockAll();
    showCard(false);
    if (!observer) {
      // The sign-in form is drawn after the page loads, and can be redrawn at any step
      observer = new MutationObserver(lockAll);
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type'] });
    }
    // Password managers can fill a box without any key press. Chrome's own autofill starts a CSS animation on
    // the box, so catch that at once; anything else is caught by a slow check, only while the tab is visible.
    if (!autofillStyle) {
      autofillStyle = document.createElement('style');
      autofillStyle.textContent = '@keyframes gg-okta-af{from{opacity:1}to{opacity:1}}input[data-gg-okta-locked="1"]:-webkit-autofill{animation:gg-okta-af 1ms}';
      (document.head || document.documentElement).append(autofillStyle);
      document.addEventListener('animationstart', onAutofill, true);
    }
    if (!sweep) sweep = setInterval(() => { if (document.visibilityState === 'visible') clearValues(); }, 2000);
  }
  function onAutofill(e) { if (e.animationName === 'gg-okta-af') clearValues(); }
  function stopAll() {
    if (observer) { observer.disconnect(); observer = null; }
    if (sweep) { clearInterval(sweep); sweep = null; }
    if (autofillStyle) { autofillStyle.remove(); autofillStyle = null; document.removeEventListener('animationstart', onAutofill, true); }
    document.querySelectorAll('input[data-gg-okta-locked="1"]').forEach(unlock);
    removeCard();
  }

  const { onOkta } = window.__ggOkta;

  function setBlocking(next) {
    if (next === blocking) return;
    blocking = next;
    removeCard();
    if (blocking) start(); else stopAll();
    // Red × on the toolbar icon while this page is blocked
    try { chrome.runtime.sendMessage({ type: 'giffgaff-okta-blocked', blocked: blocking }).catch(() => {}); } catch (e) { /* extension reloaded */ }
  }
  // Okta draws its sign-in form after the page loads: wait for it, then block
  function watchForWidget() {
    if (hasWidget()) { setBlocking(true); return; }
    if (waiter) return;
    waiter = new MutationObserver(() => { if (candidate && hasWidget()) { waiter.disconnect(); waiter = null; setBlocking(true); } });
    waiter.observe(document.documentElement, { childList: true, subtree: true });
  }

  async function load() {
    let s;
    try { s = (await chrome.storage.local.get('settings')).settings || {}; } catch (e) { return; }
    list = await window.__ggOkta.read();
    candidate = s.oktaGuard !== false && onOkta(host) && !list.all.has(host);
    if (!candidate) {
      if (waiter) { waiter.disconnect(); waiter = null; }
      setBlocking(false);
      return;
    }
    if (blocking) { removeCard(); showCard(false); return; } // list changed: redraw the card's "Go to"
    watchForWidget();
  }
  if (document.documentElement) load(); else document.addEventListener('DOMContentLoaded', load, { once: true });
  try { chrome.storage.onChanged.addListener((c, a) => { if ((a === 'local' && (c.settings || c.oktaTipHosts)) || a === 'managed') load(); }); } catch (e) { /* extension reloaded */ }
})();
