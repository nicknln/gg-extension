// Copied-command warning, extension side. copyhook.js holds back a copy that looks risky and tells this
// script. Here we decide: copy it quietly (a site you trust, or a quiet level) or show the Copy blocked
// dialog. Only this script ever writes a held-back copy to the clipboard. Nothing is stored or sent anywhere.
(() => {
  if (window.__giffgaffCopyWarn) return;
  window.__giffgaffCopyWarn = true;
  // The same rules as copyhook.js (keep the two lists identical). The page never sees this copy, so the reason
  // and the decision come from here, not from the message.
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
  const riskReason = (raw) => {
    // Join continued lines, drop obfuscation characters and squash runs of spaces so padding cannot hide a command.
    const t = raw.replace(/[^\S\n]+/g, ' ').replace(/[\\^`][ \n]{0,20}\n[ \n]{0,20}/g, ' ').replace(/[ \n]{0,20}\n[ \n]{0,20}(\||&&)/g, ' $1').replace(/(\||&&)[ \n]{0,20}\n[ \n]{0,20}/g, '$1 ').replace(/[\^`]/g, '').replace(/\$\{?IFS\}?(%\S*)?/g, ' ').replace(/(\w)(""|'')(?=\w)/g, '$1').replace(/(\w)(""|'')(?=\w)/g, '$1'); for (const [r, n] of PATTERNS) if (r.test(t)) return n; return null; };
  const match = (entry, host) => (entry.startsWith('*.') ? host === entry.slice(2) || host.endsWith(entry.slice(1)) : host === entry);
  let cfg = { copyWarn: false, copyWarnLevel: 'all', copyTrusted: [] };
  const load = () => chrome.storage.local.get('settings').then(({ settings }) => { cfg = { ...cfg, ...(settings || {}) }; }).catch(() => {});
  const loaded = load();
  try { chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.settings) load(); }); } catch (e) { /* ignore */ }

  let host = null;
  const isMac = /mac/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
  const where = isMac ? 'Terminal' : 'Run, PowerShell or Command Prompt';
  let prevFocus = null;
  let trap = null;
  const drop = () => { if (host) { host.remove(); host = null; } };
  const close = () => {
    drop();
    if (trap) { window.removeEventListener('keydown', trap, true); trap = null; }
    if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
    prevFocus = null;
  };
  const writeClip = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } };

  const STYLE = `.c{pointer-events:auto;width:360px;max-width:calc(100vw - 32px);box-sizing:border-box;background:var(--surf);color:var(--ink);font:14px/1.45 var(--font);border-left:5px solid var(--caution);border-radius:8px;padding:16px 18px;box-shadow:0 12px 36px #0006}
.t{position:fixed;right:16px;bottom:16px;width:300px;border-radius:4px;padding:10px 12px;border-left-color:var(--link)}
h4{margin:0 0 4px;font-size:15px;font-weight:500}p{margin:0 0 8px;color:var(--mut)}
code{display:block;background:#000;color:#fff;border-radius:4px;padding:8px 10px;font:13px/1.5 ui-monospace,Menlo,monospace;margin:8px 0 10px;overflow-wrap:break-word;word-break:normal;max-height:96px;overflow:auto;white-space:pre-wrap}
.b{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;align-items:center}button.g{white-space:nowrap}
button{font:inherit;font-weight:500;border:2px solid var(--link);background:var(--link);color:#181818;border-radius:4px;padding:6px 14px;min-height:40px;cursor:pointer}
button:hover{background:var(--hover-fill);border-color:var(--hover-fill);color:#181818}
button.g{background:none;color:var(--sec);border-color:var(--sec)}button.g:hover{background:var(--sec-hover);border-color:var(--sec);color:var(--sec)}
button.leave{background:var(--dng-bg);color:var(--dng-ink);border-color:var(--dng-bg);margin-left:0}button.leave:hover{background:var(--dng-hover);border-color:var(--dng-hover);color:var(--dng-ink)}
button.lk{background:none;border-color:transparent;color:var(--mut);text-decoration:underline;padding:6px 4px;overflow-wrap:anywhere;text-align:left}button.lk:hover{background:none;border-color:transparent;color:var(--ink)}
button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
.scrim{position:fixed;inset:0;background:rgba(0,0,0,.6);pointer-events:auto}
.m{position:relative;z-index:1;width:600px;max-width:calc(100vw - 32px);padding:0;border-left:0;overflow:hidden;border-radius:12px}
.hd{background:#c62828;color:#fff;padding:12px 16px;display:flex;gap:12px;align-items:center;font-weight:500;font-size:16px}
.ico{flex:none;width:32px;height:32px;border-radius:50%;background:#fff;color:#c62828;display:grid;place-items:center;font-size:20px;font-weight:500;line-height:1}
.bd{padding:14px 18px 16px}.wl{font-size:13px;color:var(--caution);margin:8px 0 0}
.cap{font-size:13px;color:var(--mut);margin:10px 0 0}.on{font-size:13px;color:var(--mut);margin:0 0 6px}.on b{color:var(--ink);font-weight:500}
.sep{width:1px;height:28px;background:var(--line);margin:0 4px}`;

  // A click in the first moments after the dialog appears is ignored, so a page cannot time the dialog under its own button
  let armedAt = 0;
  const mk = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.addEventListener('click', () => { if (Date.now() >= armedAt) fn(); }); return b; };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  // The small note for a Copy button at the quiet level.
  const showToast = () => {
    drop();
    host = document.createElement('div');
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:flex!important;align-items:center!important;justify-content:center!important;pointer-events:none!important';
    if (window.__ggTheme) window.__ggTheme.apply(host);
    const root = host.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(STYLE);
    root.adoptedStyleSheets = [css];
    const c = el('div', 'c t');
    c.setAttribute('role', 'status');
    c.setAttribute('aria-label', 'Command copied');
    c.append(el('h4', '', 'Copied a command.'), el('p', '', `Only paste it into ${where} if you trust this page.`));
    const row = el('div', 'b');
    row.append(mk('Got it', 'g', close));
    c.append(row);
    root.append(c);
    document.documentElement.append(host);
    setTimeout(close, 8000);
  };

  // ids of the held-back copies the open dialog is about, so the page hears how it ended
  let pending = [];
  let pendingText = '';
  const post = (m) => { try { window.postMessage({ source: 'giffgaff-copy-' + m.k, ...m }, window.location.origin); } catch (e) { /* ignore */ } };
  const settle = (ok) => { for (const id of pending) post({ k: 'result', id, ok }); pending = []; };
  const dismiss = () => { settle(false); close(); };

  const trustHere = async () => {
    try {
      const { settings } = await chrome.storage.local.get('settings');
      const list = Array.isArray(settings && settings.copyTrusted) ? settings.copyTrusted : [];
      if (!list.includes(location.hostname)) await chrome.storage.local.set({ settings: { ...(settings || {}), copyTrusted: [...list, location.hostname] } });
    } catch (e) { /* ignore */ }
  };

  // The Copy blocked dialog. Nothing risky is on the clipboard unless you press Copy anyway.
  const showBlocked = (text, why, src, copied) => {
    drop();
    host = document.createElement('div');
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:flex!important;align-items:center!important;justify-content:center!important;pointer-events:none!important';
    if (window.__ggTheme) window.__ggTheme.apply(host);
    const root = host.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(STYLE);
    root.adoptedStyleSheets = [css];
    const c = el('div', 'c m');
    c.setAttribute('role', 'alertdialog');
    c.setAttribute('aria-modal', 'true');
    c.setAttribute('aria-labelledby', 'gg-t');
    c.setAttribute('aria-describedby', 'gg-d');
    const hd = el('div', 'hd');
    const ico = el('span', 'ico', '!');
    ico.setAttribute('aria-hidden', 'true');
    const t = el('span', '', copied ? 'Copied anyway. Be careful.' : src === 'page' ? 'Copy blocked: a page tried to trick you' : 'Copy blocked: check this command first');
    t.id = 'gg-t';
    hd.append(ico, t);
    const bd = el('div', 'bd');
    const lead = src === 'page' ? 'A page tried to copy a command you did not ask for' : src === 'button' ? 'You pressed Copy, but this command looks risky' : 'You tried to copy a command that looks risky';
    const d = el('p', '', copied ? `This is the command (${why}). It is on your clipboard. Only paste it into ${where} if you trust this page and know what it does.` : `${lead} (${why}). It was not copied. Only copy it if you trust this page and know what it does.`);
    d.id = 'gg-d';
    // Exactly what Copy will put on the clipboard. Hidden and direction-changing characters are shown as codes.
    const hidden = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\ufff9-\ufffb]/g;
    const shown = text.replace(hidden, (ch) => `\u2039U+${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}\u203a`);
    const code = el('code', '', shown);
    code.tabIndex = 0;
    code.setAttribute('aria-label', 'The command, scroll to read all of it');
    const status = el('p', 'wl', '');
    status.setAttribute('role', 'status');
    const row = el('div', 'b');
    if (!copied) armedAt = Date.now() + 600;
    let first;
    const copyNow = async (after) => {
      if (await writeClip(text)) { settle(true); if (after) await after(); showBlocked(text, why, src, true); } else status.textContent = 'Could not copy it.';
    };
    if (copied) {
      first = mk('Close', '', close);
      row.append(first);
    } else {
      const h = location.hostname;
      const leave = mk('Leave this page', 'leave', () => { settle(false); try { chrome.runtime.sendMessage({ type: 'giffgaff-leave', back: src !== 'page' }); } catch (e) { /* ignore */ } close(); });
      row.append(mk('Copy this once', 'g', () => copyNow()), leave);
      if (src !== 'page') {
        const sep = el('span', 'sep');
        sep.setAttribute('aria-hidden', 'true');
        const trust = mk(`Always allow on ${h}`, 'lk', () => copyNow(trustHere));
        trust.title = `Copy this and stop checking copies on ${h}`;
        row.append(sep, trust);
      }
      first = leave;
    }
    const onl = el('p', 'on', 'On ');
    onl.append(el('b', '', location.hostname));
    const hasHidden = shown !== text;
    const note = hasHidden || shown.length > 300 ? el('p', 'cap', (hasHidden ? 'Hidden characters are shown as codes like \u2039U+200B\u203a. ' : '') + `This is all ${text.length} characters. Scroll to read them.`) : null;
    bd.append(...(copied ? [] : [onl]), d, code, ...(note ? [note] : []), row, status);
    if (!copied) bd.append(el('p', 'cap', src === 'page' ? 'Leave this page closes the tab. Anything unsaved on it is lost.' : 'Leave this page goes back one page, or closes the tab if there is none. Anything unsaved on it is lost.'));
    c.append(hd, bd);
    root.append(el('div', 'scrim'), c);
    document.documentElement.append(host);
    first.focus();
    if (!trap) {
      trap = (e) => {
        if (e.key !== 'Tab' || !host) return;
        const bs = [...root.querySelectorAll('button')];
        if (!bs.length) return;
        const i = bs.indexOf(root.activeElement);
        e.preventDefault();
        bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus();
      };
      window.addEventListener('keydown', trap, true);
    }
  };

  // Copy it for the person without a dialog (a trusted site or a quiet level)
  const letThrough = async (id, text, toast) => {
    const ok = await writeClip(text);
    post({ k: 'result', id, ok });
    if (ok && toast) { prevFocus = document.activeElement; showToast(); }
  };

  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && host) dismiss(); }, true);

  // A page can send any message it likes, so the message is only a request. The reason comes from our own check of the
  // text, and a quiet copy needs a real click or key press just now. Anything else is treated as a page copying by itself.
  const active = () => !!(navigator.userActivation && navigator.userActivation.isActive);
  window.addEventListener('message', async (e) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const d = e.data;
    if (!d) return;
    if (d.source === 'giffgaff-hook-up') { post({ k: 'ready' }); return; }
    if (d.source !== 'giffgaff-copy' || typeof d.text !== 'string' || typeof d.id !== 'number') return;
    post({ k: 'ack', id: d.id });
    await loaded;
    const found = riskReason(d.text);
    const why = found || 'it looks risky';
    const src = found && active() && ['button', 'manual'].includes(d.src) ? d.src : 'page';
    const lvl = cfg.copyWarnLevel;
    // A page that copies on its own is always stopped, even on a site you trust
    const trusted = src !== 'page' && (cfg.copyTrusted || []).some((x) => match(String(x), location.hostname));
    let mode = 'dialog';
    if (!cfg.copyWarn || trusted) mode = 'quiet';
    else if (src === 'button') mode = lvl === 'all' ? 'dialog' : lvl === 'note' ? 'toast' : 'quiet';
    else if (src === 'manual' && lvl !== 'all') mode = 'quiet';
    if (mode !== 'dialog') { letThrough(d.id, d.text, mode === 'toast'); return; }
    if (host && pendingText === d.text) { pending.push(d.id); return; }
    settle(false);
    close();
    prevFocus = document.activeElement;
    pending = [d.id];
    pendingText = d.text;
    showBlocked(d.text, why, src, false);
  });

  load().then(() => post({ k: 'ready' }));
  window.addEventListener('DOMContentLoaded', () => post({ k: 'ready' }));
})();
