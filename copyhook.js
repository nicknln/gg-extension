// Copied-command warning, page side. Runs in the page's own world so it sees every copy: the clipboard API,
// a Copy button, execCommand, or your own Ctrl + C. A copy that looks risky is held back here, and the
// extension script (copywarn.js) decides whether to copy it or show the Copy blocked dialog. The rules live
// only inside this closure, so the page cannot read them. Nothing is stored or sent anywhere.
(() => {
  const GUARD = Symbol.for('gg.h1');
  if (window[GUARD]) return;
  Object.defineProperty(window, GUARD, { value: true });
  const PATTERNS = [
    [/\b(ba|z)?sh\s+-c\s+["']?\$\(\s*(\S*\/)?(curl|wget)/i, 'it downloads and runs a script'],
    [/\b(powershell|pwsh)(\.exe)?\s+(-\w|["'])/i, 'PowerShell'],
    [/\bmshta\b|\b(wscript|cscript)\b|\bbitsadmin\b[^\n]{0,4000}(\/transfer|https?:)|\bcertutil\b[^\n]{0,4000}(-urlcache|-decode|https?:)|\brundll32\b[^\n]{0,4000}(javascript:|url\.dll|FileProtocolHandler|mshtml|https?:|\\\\)|\bregsvr32\b[^\n]{0,4000}(\/i[:=]|scrobj|https?:|\/u\b)/i, 'a Windows tool often used in attacks'],
    [/\b(curl|wget)\b[^|\n]{0,4000}\|\s*(sudo\s+)?(ba|z)?sh\b/i, 'it downloads and runs a script'],
    [/\|\s*iex\b|invoke-expression|\biwr\b|\birm\b/i, 'it downloads and runs a script'],
    [/\bosascript\b[^\n]{0,4000}(do\s+shell\s+script|display\s+(dialog|alert)|curl|wget|bash|\bsh\b|administrator\s+privileges)|\bbase64\b\s*(-d|--decode)[^\n]{0,4000}\|\s*(sudo\s+)?(ba|z)?sh\b|\beval\b[^\n]{0,4000}base64/i, 'a macOS script'],
    [/\bcmd(\.exe)?\s*\/c\s+["']?\s*(start|powershell|pwsh|mshta|curl|wget|certutil|bitsadmin|msiexec|regsvr32|rundll32|wscript|cscript)\b/i, 'Command Prompt'],
    [/\bcurl(\.exe)?\b[^\n]{0,4000}(\s-[a-zA-Z]*[oO]\b|--output|\s>\s*\S)[^\n]{0,4000}(&&|;)\s*\S|\bwget\b[^\n]{0,4000}(&&|;)\s*\S/i, 'it downloads a file and then runs it'],
    [/\b(curl|wget)\b[^\n]{0,4000}\|\s*(sudo\s+)?(cmd|python\d?|perl|ruby|php|node)\b/i, 'it downloads and runs a script'],
    [/<\(\s*(\S*\/)?(curl|wget)\b|\beval\b[^\n]{0,4000}\$\(\s*(\S*\/)?(curl|wget)\b/i, 'it downloads and runs a script'],
    [/\bmsiexec\b[^\n]{0,4000}\bhttps?:/i, 'it installs a file from the internet'],
    [/\bfinger\b\s+\S+@|\bnet\s+use\b[^\n]{0,4000}(@ssl|@\d+|davwwwroot|https?:)|\\\\[^\s\\]+@(ssl|\d+)\\/i, 'a Windows network trick used in attacks'],
    [/\bwmic\b[^\n]{0,4000}process\s+call\s+create|\bschtasks\b[^\n]{0,4000}\/create\b|\b(forfiles|conhost|installutil)\b|\bmsbuild\b[^\n]{0,4000}(https?:|%temp%|\\temp\\|\\appdata\\|\.xml\b)|\bstart\s+\/(min|b)\b/i, 'a Windows tool often used in attacks'],
    [/\b(python\d?|node|perl|ruby)\s+-[ce]\b[^\n]{0,4000}(\b(exec|eval)\s*\(|urlopen|child_process|\bsystem\s*\(|__import__)/i, 'it runs code downloaded or built on the spot'],
    [/\bxattr\s+-(c|d|cr)\b|\bchmod\s+\+x\b[^\n]{0,4000}(&&|;)/i, 'it removes a safety check or runs a file'],
    [/\bsudo\s+(-\S+\s+)*(ba|z)?sh\b/i, 'it runs a shell as admin'],
    [/invoke-webrequest|start-process\b[^\n]{0,4000}(\.(exe|bat|cmd|msi|ps1)\b|%temp%|\$env:|\\temp\\|\\appdata\\|https?:|hidden)|-outfile\b|downloadstring|downloadfile|-enc(odedcommand)?\b/i, 'it downloads or hides a script'],
    [/\b(curl|wget)\b[^\n]{0,4000}\.(sh|ps1|cmd|bat|py|pl|vbs|hta|msi)\b/i, 'it fetches a script'],
    [/\b(curl|wget)\b[^\n]{0,4000}\|\s*(sudo\s+)?(env\s+|busybox\s+)?(\S*\/)?(ba|z|da|k|a)?sh\b/i, 'it downloads and runs a script'],
    [/\b(xxd\s+-r|base64\s+(-d|-D|--decode)|openssl\s+enc\s+-d)[^\n]{0,4000}\|\s*(sudo\s+)?(env\s+)?(\S*\/)?(ba|z|da|k|a)?sh\b/i, 'it decodes hidden text and runs it'],
    [/\/dev\/(tcp|udp)\/|\bnc(at)?\b[^\n]{0,300}\s-\w*[ec]\b|\bssh\b[^\n]{0,500}\s-\w*R\s*\d|\b(python\d?|perl|ruby|php|node)\b[^\n]{0,4000}\bsocket\b[^\n]{0,4000}(connect|subprocess|spawn|dup2)/i, 'it opens a remote control connection'],
    [/\bpcalua\b|\bftp\s+-s:|\besentutl\b[^\n]{0,300}\s\/y\b|start-bitstransfer|\bassembly\]\s*::\s*load|\b(set|add)-mppreference\b|\bdisable(realtimemonitoring|antispyware)/i, 'a Windows tool or setting often used in attacks'],
    [/\b(winget|choco|scoop)\s+install\b|\bscoop\s+bucket\s+add\b|\bbrew\s+(tap\b|install\s+\S+\/\S+\/\S+)/i, 'it installs software'],
    [/\b(npm|pnpm|yarn|bun)\s+(i|install|add)\b[^\n]{0,4000}\s(-g|--global)\b|\byarn\s+global\s+add\b|\bnpm\s+(i|install)\b[^\n]{0,4000}(https?:|git\+|github:|\.tgz\b)/i, 'it installs software'],
    [/\bpip3?\s+install\b[^\n]{0,4000}(https?:|git\+|--index-url|--extra-index-url|\s-i\s)/i, 'it installs software from outside the usual place'],
  ];
  const risky = (raw) => {
    // Join continued lines, drop obfuscation characters and squash runs of spaces so padding cannot hide a command.
    const t = raw.replace(/[^\S\n]+/g, ' ').replace(/[\\^`][ \n]{0,20}\n[ \n]{0,20}/g, ' ').replace(/[ \n]{0,20}\n[ \n]{0,20}(\||&&)/g, ' $1').replace(/(\||&&)[ \n]{0,20}\n[ \n]{0,20}/g, '$1 ').replace(/[\^`]/g, '').replace(/\$\{?IFS\}?(%\S*)?/g, ' ').replace(/(\w)(""|'')(?=\w)/g, '$1').replace(/(\w)(""|'')(?=\w)/g, '$1'); for (const [r, n] of PATTERNS) if (r.test(t)) return n; return null; };
  let lastClick = { t: 0, copy: false };
  let busy = 0;
  let ready = false;
  let seq = 0;
  const waits = new Map();
  const origin = window.location.origin;

  const report = (text, src, why) => {
    const id = ++seq;
    try { window.postMessage({ source: 'giffgaff-copy', id, text: text.slice(0, 50000), src, why }, origin); } catch (e) { /* ignore */ }
    return id;
  };
  const selected = () => {
    let t = '';
    try { t = String(window.getSelection() || ''); } catch (e) { /* ignore */ }
    const a = document.activeElement;
    if (!t && a && typeof a.value === 'string' && a.selectionStart != null) t = a.value.slice(a.selectionStart, a.selectionEnd);
    return t;
  };
  // A Copy button was just pressed, or the page copied on its own
  const how = () => (Date.now() - lastClick.t < 2000 && lastClick.copy ? 'button' : 'page');

  // Hold an async copy until the extension script answers.
  const hold = (text, src, why, fallback) => new Promise((res, rej) => {
    const id = report(text, src, why);
    const w = { ack: false, res, rej };
    waits.set(id, w);
    // No answer in 1.5 s. Only copy as normal when the extension script never announced itself (it is missing).
    // If it is there but slow, keep holding and block after a further 5 s rather than let a risky copy through.
    setTimeout(() => {
      if (w.ack || !waits.has(id)) return;
      if (!ready) { waits.delete(id); fallback().then(res, rej); return; }
      setTimeout(() => { if (!w.ack && waits.has(id)) { waits.delete(id); rej(new DOMException('Copy was blocked', 'NotAllowedError')); } }, 5000);
    }, 1500);
    setTimeout(() => { if (waits.has(id)) { waits.delete(id); rej(new DOMException('Copy was blocked', 'NotAllowedError')); } }, 120000);
  });

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== origin) return;
    const d = e.data;
    if (!d) return;
    if (d.source === 'giffgaff-copy-ready') { ready = true; return; }
    const w = typeof d.id === 'number' ? waits.get(d.id) : null;
    if (!w) return;
    if (d.source === 'giffgaff-copy-ack') w.ack = true;
    else if (d.source === 'giffgaff-copy-result') { waits.delete(d.id); if (d.ok) w.res(); else w.rej(new DOMException('Copy was blocked', 'NotAllowedError')); }
  });
  try { window.postMessage({ source: 'giffgaff-hook-up' }, origin); } catch (e) { /* ignore */ }

  document.addEventListener('click', (e) => {
    try {
      const el = e.target && e.target.closest ? e.target.closest('button,[role=button],a,[class*=copy i],[id*=copy i]') : null;
      const cls = el && typeof el.className === 'string' ? el.className : '';
      const label = el ? `${el.getAttribute('aria-label') || ''} ${el.title || ''} ${(el.textContent || '').slice(0, 40)} ${cls} ${el.id || ''}` : '';
      lastClick = { t: Date.now(), copy: /copy/i.test(label) };
    } catch (err) { /* ignore */ }
  }, true);

  try {
    const proto = window.Clipboard && window.Clipboard.prototype;
    if (proto && typeof proto.writeText === 'function') {
      const orig = proto.writeText;
      proto.writeText = function (t) {
        const self = this;
        const args = arguments;
        let why = null;
        let s = '';
        try { s = String(t); why = risky(s); } catch (e) { /* ignore */ }
        if (!why) return orig.apply(self, args);
        return hold(s, how(), why, () => orig.apply(self, args));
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
        const src = how();
        return Promise.all(texts).then((ts) => {
          const s = ts.join('\n');
          const why = risky(s);
          return why ? hold(s, src, why, () => origW.apply(self, args)) : origW.apply(self, args);
        }, () => origW.apply(self, args));
      };
    }
    const origExec = Document.prototype.execCommand;
    Document.prototype.execCommand = function (cmd) {
      if (String(cmd).toLowerCase() !== 'copy' || !ready) return origExec.apply(this, arguments);
      let why = null;
      let s = '';
      try { s = selected(); why = s.trim() ? risky(s) : null; } catch (e) { /* ignore */ }
      if (why) { report(s, how(), why); return false; }
      busy++;
      try { return origExec.apply(this, arguments); } finally { busy--; }
    };
  } catch (e) { /* the page keeps working as normal */ }

  // You press Ctrl + C yourself. If the page swapped the text, that counts as the page copying.
  window.addEventListener('copy', (e) => {
    if (busy || !ready) return;
    try {
      const sel = selected().trim();
      let data = '';
      try { data = e.clipboardData ? e.clipboardData.getData('text/plain') : ''; } catch (err) { /* ignore */ }
      data = (data || sel).trim();
      const why = data ? risky(data) : null;
      if (!why) return;
      e.preventDefault();
      try { e.clipboardData.clearData(); } catch (err) { /* ignore */ }
      report(data, data === sel ? 'manual' : 'page', why);
    } catch (err) { /* ignore */ }
  });
})();
