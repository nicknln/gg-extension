// Service status card. Runs on the sites listed in Settings > Service status (github.com to start with).
// Asks the background when you arrive and every minute while the page is in front; the background decides
// whether that needs a fresh check. Shows one small card while an incident is live, and updates it in place.
(() => {
  if (window.__ggStatusCard) return;
  window.__ggStatusCard = true;
  if (window.top !== window) return;

  let host = null;
  let root = null;
  let lastAsk = 0;
  let closedHere = ''; // the ✕ closes this incident's card on this page only

  const close = () => { if (host) { host.remove(); host = null; root = null; } };

  const build = () => {
    host = document.createElement('div');
    host.style.cssText = 'all:initial!important';
    if (window.__ggTheme) window.__ggTheme.apply(host);
    root = host.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(`.c{width:100%;box-sizing:border-box;background:var(--surf);color:var(--ink);font:14px/1.45 var(--font);border-top: 4px solid var(--caution);padding:14px 16px 16px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
h4{margin:8px 0 4px;font-size:16px;font-weight:500}p{margin:0 0 6px;color:var(--mut)}.t{color:var(--ink)}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:8px}
.go{font:inherit;font-weight:500;background:var(--pri);color:var(--pri-ink);border:1px solid var(--pri);padding:0 14px;min-height:36px;cursor:pointer}
.go:hover{background:var(--pri-hover);border-color:var(--pri-hover)}
.lk{font:inherit;font-size:13px;background:none;border:none;color:var(--mut);text-decoration:underline;cursor:pointer;padding:0 2px}
button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}` + ((window.__ggTheme && window.__ggTheme.FLAG_CSS) || '') + ((window.__ggTheme && window.__ggTheme.CARD_CSS) || ''));
    root.adoptedStyleSheets = [css];
    if (window.__ggTheme && window.__ggTheme.join) window.__ggTheme.join(host); else document.documentElement.append(host);
  };

  const show = (name, inc) => {
    if (!host) build();
    const c = document.createElement('div');
    c.className = 'c';
    c.setAttribute('role', 'status');
    if (window.__ggTheme) c.append(window.__ggTheme.header(location.hostname, () => { closedHere = inc.id; close(); }, 'Close'));
    const h4 = document.createElement('h4');
    h4.textContent = `${name} is having problems`;
    const p1 = document.createElement('p');
    p1.className = 't';
    p1.textContent = inc.title;
    const p2 = document.createElement('p');
    p2.textContent = [inc.label, inc.when].filter(Boolean).join(' · ');
    const p3 = document.createElement('p');
    p3.textContent = inc.text && inc.text.length > 180 ? inc.text.slice(0, 177) + '…' : (inc.text || '');
    const row = document.createElement('div');
    row.className = 'row';
    if (inc.link) {
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'go';
      go.textContent = 'See status';
      go.addEventListener('click', () => { window.open(inc.link, '_blank', 'noopener'); });
      row.append(go);
    }
    const hide = document.createElement('button');
    hide.type = 'button';
    hide.className = 'lk';
    hide.textContent = "Don\u2019t show for this incident";
    hide.addEventListener('click', async () => {
      try {
        const { statusHidden } = await chrome.storage.local.get('statusHidden');
        const list = Array.isArray(statusHidden) ? statusHidden : [];
        await chrome.storage.local.set({ statusHidden: [inc.id, ...list.filter((x) => x !== inc.id)].slice(0, 100) });
      } catch (e) { /* ignore */ }
      close();
    });
    row.append(hide);
    c.append(h4, p1, p2);
    if (p3.textContent) c.append(p3);
    c.append(row);
    root.replaceChildren(c);
  };

  const render = (res) => {
    if (!res || !res.on || !res.card) { close(); return; }
    for (const f of res.feeds || []) {
      const inc = (f.live || []).find((i) => !(res.hidden || []).includes(i.id) && i.id !== closedHere);
      if (inc) { show(f.name, inc); return; }
    }
    close();
  };

  const ask = (arrive) => {
    if (document.visibilityState !== 'visible') return;
    lastAsk = Date.now();
    try {
      chrome.runtime.sendMessage({ type: 'gg-status-site', arrive }, (res) => {
        if (chrome.runtime.lastError) return;
        render(res);
      });
    } catch (e) { /* extension reloaded */ }
  };

  ask(true);
  setInterval(() => ask(false), 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastAsk > 60000) ask(true); });
  try {
    chrome.storage.onChanged.addListener((c, a) => {
      if (a === 'local' && (c.statusCache || c.statusHidden || c.settings)) ask(false);
    });
  } catch (e) { /* extension reloaded */ }
})();
