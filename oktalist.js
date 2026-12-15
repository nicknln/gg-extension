// Approved Okta sign-in pages, from two places (both set by IT):
//   IT:    Google Admin console › Devices › Chrome › Apps & extensions › giffgaff Assistant › Policy for extensions
//          ({"oktaApproved": ["ggauth.okta-emea.com"], "reportEmail": "..."}). Chrome hands it over as managed
//          storage; nobody can remove these on the laptop.
//   Tips:  every Okta page that gets a login tip (the background writes these to storage as oktaTipHosts),
//          so the tip and the guard never disagree.
// Each approved address also approves its admin console: ggauth.okta-emea.com covers ggauth-admin.okta-emea.com.
// Safe to load more than once on a page (the guard, the popup and Settings use it).
(() => {
  const g = typeof self !== 'undefined' ? self : window;
  if (g.__ggOkta) return;
  const DOMAINS = ['okta.com', 'okta-emea.com', 'oktapreview.com'];
  const DEFAULT = ['ggauth.okta-emea.com', 'ggauth.oktapreview.com'];
  const onOkta = (h) => DOMAINS.some((d) => h === d || h.endsWith('.' + d));
  const hostOk = (v) => typeof v === 'string' && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v);
  const emailOk = (v) => typeof v === 'string' && /^[^\s@<>"]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v);
  // ggauth.okta-emea.com -> ggauth-admin.okta-emea.com (Okta names every org's admin console this way)
  const adminTwin = (h) => { const i = h.indexOf('.'); return i > 0 && !h.slice(0, i).endsWith('-admin') ? `${h.slice(0, i)}-admin${h.slice(i)}` : ''; };
  const clean = (a) => [...new Set((Array.isArray(a) ? a : []).map((v) => String(v).trim().toLowerCase()).filter(hostOk))];

  async function read() {
    let m = {};
    let local = {};
    try { m = (await chrome.storage.managed.get(['oktaApproved', 'reportEmail'])) || {}; } catch (e) { /* no managed settings here */ }
    try { local = await chrome.storage.local.get('oktaTipHosts'); } catch (e) { /* ignore */ }
    const it = clean(m.oktaApproved);
    const tips = clean(local.oktaTipHosts).filter((h) => !it.includes(h));
    // Only IT decides: there is no list of the person's own
    const base = [...it, ...tips];
    const twins = base.map(adminTwin).filter((h) => h && !base.includes(h));
    return {
      it, tips, twins,
      all: new Set([...base, ...twins]),
      // Where "Go to" sends you: IT's first page, else giffgaff's own
      home: it[0] || (tips.includes(DEFAULT[0]) ? DEFAULT[0] : base[0] || ''),
      reportEmail: emailOk(m.reportEmail) ? m.reportEmail : '',
    };
  }
  g.__ggOkta = { onOkta, read };
})();
