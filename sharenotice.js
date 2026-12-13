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
    host.style.cssText = 'all:initial!important;position:fixed!important;top:16px!important;right:16px!important;z-index:2147483647!important';
    if (window.__ggTheme) window.__ggTheme.apply(host);
    const root = host.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(`.c{width:320px;box-sizing:border-box;background:var(--surf);color:var(--ink);font:14px/1.45 var(--font);border-left:5px solid var(--caution);border-radius:4px;padding:12px 14px;box-shadow:0 8px 24px #0005}
.c.ok{border-color:var(--link)}h4{margin:0 0 4px;font-size:15px;font-weight:500}p{margin:0 0 6px;color:var(--mut)}
ul{margin:4px 0 8px;padding:0;list-style:none}li{padding:2px 0;word-break:break-all}
button{font:inherit;font-weight:500;background:var(--link);color:#181818;border:2px solid var(--link);border-radius:4px;padding:6px 14px;min-height:36px;cursor:pointer}
button:hover{background:var(--hover-fill);border-color:var(--hover-fill);color:#181818}button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
.b{height:3px;background:var(--track);margin-top:8px;border-radius:2px;overflow:hidden}.b i{display:block;height:100%;background:var(--link);width:100%;animation:d 12s linear forwards}
@keyframes d{to{width:0}}@media (prefers-reduced-motion:reduce){.b{display:none}}`);
    root.adoptedStyleSheets = [css];
    const c = document.createElement('div');
    c.className = 'c' + (count ? '' : ' ok');
    c.setAttribute('role', 'status');
    const h4 = document.createElement('h4');
    const p = document.createElement('p');
    c.append(h4, p);
    if (!count) {
      h4.textContent = 'Checked your tabs';
      p.textContent = 'Nothing private looks open. Happy sharing.';
    } else {
      h4.textContent = count === 1 ? 'FYI: 1 private tab is open' : `FYI: ${count} private tabs are open`;
      p.textContent = `You are sharing your ${what}. Switching to a private tab will show it to everyone. Click the giffgaff Assistant icon in the toolbar to see which tabs.`;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Got it';
    b.addEventListener('click', close);
    const bar = document.createElement('div');
    bar.className = 'b';
    bar.append(document.createElement('i'));
    c.append(b, bar);
    c.addEventListener('mouseenter', () => clearTimeout(timer));
    c.addEventListener('mouseleave', () => { timer = setTimeout(close, 4000); });
    root.append(c);
    document.documentElement.append(host);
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
