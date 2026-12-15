// Copied-command warning, page side. Runs in the page's own world only to catch copies made with the
// clipboard API (navigator.clipboard.writeText / write), which raise no event. It makes no decisions: every
// such copy is held and handed to the extension script (copywarn.js), which checks it in its own world,
// where the page can't change how the check works, and answers. Copies made with Ctrl + C or a Copy button
// that uses execCommand raise a copy event, which copywarn.js checks directly. Nothing is stored or sent.
(() => {
  const GUARD = Symbol.for('gg.h1');
  if (window[GUARD]) return;
  Object.defineProperty(window, GUARD, { value: true });
  let ready = false;
  let seq = 0;
  const waits = new Map();
  const origin = window.location.origin;
  const blocked = () => new DOMException('Copy was blocked', 'NotAllowedError');

  // Hold a copy until the extension script answers: copy as normal, it copied it itself, or blocked.
  const hold = (text, pass) => new Promise((res, rej) => {
    if (!ready) { pass().then(res, rej); return; } // the extension script isn't here: nothing to ask
    const id = ++seq;
    const w = { ack: false, res, rej, pass };
    waits.set(id, w);
    try { window.postMessage({ source: 'giffgaff-copy', id, text: text.slice(0, 50000) }, origin); } catch (e) { waits.delete(id); pass().then(res, rej); return; }
    // No answer at all in 1.5 s: the extension script went away, so copy as normal. If it answered but is
    // still deciding, keep holding; a copy that is never decided is blocked after 2 minutes.
    setTimeout(() => { if (!w.ack && waits.has(id)) { waits.delete(id); pass().then(res, rej); } }, 1500);
    setTimeout(() => { if (waits.has(id)) { waits.delete(id); rej(blocked()); } }, 120000);
  });

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== origin) return;
    const d = e.data;
    if (!d) return;
    if (d.source === 'giffgaff-copy-ready') { ready = true; return; }
    const w = typeof d.id === 'number' ? waits.get(d.id) : null;
    if (!w) return;
    if (d.source === 'giffgaff-copy-ack') w.ack = true;
    else if (d.source === 'giffgaff-copy-result') {
      waits.delete(d.id);
      if (d.pass) w.pass().then(w.res, w.rej); // nothing wrong found: the page's own copy goes ahead
      else if (d.ok) w.res(); // the extension script copied it after you chose to
      else w.rej(blocked());
    }
  });
  try { window.postMessage({ source: 'giffgaff-hook-up' }, origin); } catch (e) { /* ignore */ }

  try {
    const proto = window.Clipboard && window.Clipboard.prototype;
    if (proto && typeof proto.writeText === 'function') {
      const orig = proto.writeText;
      proto.writeText = function (t) {
        const self = this;
        const args = arguments;
        let s = '';
        try { s = String(t); } catch (e) { return orig.apply(self, args); }
        return hold(s, () => orig.apply(self, args));
      };
    }
    if (proto && typeof proto.write === 'function') {
      const origW = proto.write;
      proto.write = function (items) {
        const self = this;
        const args = arguments;
        let texts = [];
        try { for (const it of items || []) if (it && it.types && it.types.includes('text/plain')) texts.push(it.getType('text/plain').then((b) => b.text())); } catch (e) { texts = []; }
        if (!texts.length) return origW.apply(self, args);
        return Promise.all(texts).then((ts) => hold(ts.join('\n'), () => origW.apply(self, args)), () => origW.apply(self, args));
      };
    }
  } catch (e) { /* the page keeps working as normal */ }
})();
