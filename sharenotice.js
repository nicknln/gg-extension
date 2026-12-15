// Share notice, extension side. Hears from sharehook.js that a share started, asks the background
// which of your other tabs are on the private-site list, and shows a short FYI card with only a count.
// The site names go to the toolbar popup, because the page can be on the screen you share.
(() => {
  if (window.__giffgaffShareNotice) return;
  window.__giffgaffShareNotice = true;
  let host = null;
  let timer = null;

  let sharing = false;
  let lastCheck = 0;
  const endShare = () => {
    if (!sharing) return;
    sharing = false;
    try { chrome.runtime.sendMessage({ type: 'giffgaff-share-end' }); } catch (err) { /* extension reloaded */ }
  };
  window.addEventListener('pagehide', endShare);

  const close = () => { clearTimeout(timer); if (host) { host.remove(); host = null; } };

  const show = (what, count) => {
    close();
    host = document.createElement('div');
    host.style.cssText = 'all:initial!important';
    if (window.__ggTheme) window.__ggTheme.apply(host);
    const root = host.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(`.c{width:100%;box-sizing:border-box;background:var(--surf);color:var(--ink);font:14px/1.45 var(--font);border-top: 4px solid var(--caution);padding:14px 16px 16px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
.c.ok{border-color:var(--link)}h4{margin:8px 0 4px;font-size:16px;font-weight:500}p{margin:0 0 6px;color:var(--mut)}
ul{margin:4px 0 8px;padding:0;list-style:none}li{padding:2px 0;word-break:break-all}
button{font:inherit;font-weight:500;background:var(--pri);color:var(--pri-ink);border:1px solid var(--pri);padding:0 14px;min-height:36px;cursor:pointer}
button:hover{background:var(--pri-hover);border-color:var(--pri-hover);color:var(--pri-ink)}button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.b{height:3px;background:var(--track);margin-top:8px;overflow:hidden}.b i{display:block;height:100%;background:var(--link);width:100%;animation:d 12s linear forwards}
@keyframes d{to{width:0}}.b.held i{animation-play-state:paused}.c:focus-visible{outline:2px solid var(--ink);outline-offset:2px}@media (prefers-reduced-motion:reduce){.b{display:none}}` + ((window.__ggTheme && window.__ggTheme.FLAG_CSS) || '') + ((window.__ggTheme && window.__ggTheme.CARD_CSS) || ''));
    root.adoptedStyleSheets = [css];
    const c = document.createElement('div');
    c.className = 'c' + (count ? '' : ' ok');
    c.setAttribute('role', 'status');
    const h4 = document.createElement('h4');
    const p = document.createElement('p');
    if (window.__ggTheme) c.append(window.__ggTheme.header('', close, 'Close'));
    c.append(h4, p);
    if (!count) {
      h4.textContent = 'Checked your tabs';
      p.textContent = 'Nothing private looks open. Happy sharing.';
    } else {
      h4.textContent = count === 1 ? 'FYI: 1 private tab is open' : `FYI: ${count} private tabs are open`;
      p.textContent = `You are sharing your ${what}. Switching to a private tab will show it to everyone. Click the giffgaff Assistant icon in the toolbar to see which tabs.`;
    }
    const bar = document.createElement('div');
    bar.className = 'b';
    bar.append(document.createElement('i'));
    c.append(bar);
    // The timer stops while the mouse is over the card or it has keyboard focus (Tab reaches its close
    // button, or the card itself), and Esc closes it
    c.tabIndex = 0;
    c.setAttribute('aria-label', h4.textContent);
    let held = 0;
    const hold = () => { held += 1; clearTimeout(timer); bar.classList.add('held'); };
    const letGo = () => { held = Math.max(0, held - 1); if (!held) { bar.classList.remove('held'); timer = setTimeout(close, 4000); } };
    c.addEventListener('mouseenter', hold);
    c.addEventListener('mouseleave', letGo);
    c.addEventListener('focusin', hold);
    c.addEventListener('focusout', letGo);
    c.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    root.append(c);
    if (window.__ggTheme) window.__ggTheme.join(host); else document.documentElement.append(host);
    timer = setTimeout(close, 12000);
  };

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const d = e.data;
    if (!d || d.source !== 'giffgaff-share') return;
    if (d.ended) { endShare(); return; }
    const surface = ['monitor', 'window', 'browser'].includes(d.surface) ? d.surface : 'unknown';
    if (surface === 'browser') return; // one tab shared: the other tabs stay private
    // One check per share, and not more than one every 5 seconds, so a page repeating the message does nothing
    if (sharing || Date.now() - lastCheck < 5000) return;
    lastCheck = Date.now();
    sharing = true;
    try {
      chrome.runtime.sendMessage({ type: 'giffgaff-share-check' }, (res) => {
        if (chrome.runtime.lastError || !res || !res.ok) return;
        show(surface === 'window' ? 'window' : 'screen', res.count || 0);
      });
    } catch (err) { /* extension reloaded */ }
  });
})();
