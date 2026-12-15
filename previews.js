// Hover previews for the Settings page: what each setting looks like Off and On.
// Everything here is static markup written in this file (no page or user text goes into it),
// drawn inside a shadow root so it cannot clash with the page styles.
const PV_CSS = `:host{display:block}
.in{background:var(--raise,#262626);color:var(--fg,#fff);border:1px solid var(--line,#333);padding:14px;font:14px/1.5 Rubik,system-ui,Arial,sans-serif}
h3{margin:0 0 2px;font-size:16px;font-weight:500}.cap{color:var(--muted,#b8b8b0);font-size:13px;margin:0 0 10px}
.pair{display:flex;flex-direction:column;gap:10px}
.lab{font-size:12px;font-weight:700;margin:0 0 3px;color:var(--muted,#b8b8b0)}
.lab b{display:inline-block;background:#98e774;color:#181818;padding:0 8px;margin-left:6px;font-size:12px}
.cur .lab{color:var(--lime-text,#98e774)}
.cur .frame{box-shadow:0 0 0 2px #98e774}
/* mini browser */
.frame{width:100%;height:170px;background:#fff;border:1px solid #555;border-radius:6px;position:relative;overflow:hidden;color:#222;font-size:10px}
.frame .bar{height:18px;background:#e6e6e6;display:flex;align-items:center;gap:4px;padding:0 6px;border-bottom:1px solid #ccc}
.frame .bar i{width:6px;height:6px;border-radius:50%;background:#bbb;display:block}
.frame .url{flex:1;background:#fff;border-radius:8px;height:11px;margin:0 6px;font-size:7px;color:#777;padding:0 6px;line-height:11px}
.frame .ext{width:12px;height:12px;border-radius:2px;background:#98e774;position:relative;font-size:8px;line-height:12px;text-align:center;color:#181818;font-weight:700}
.frame .ext u{position:absolute;right:-3px;top:-4px;min-width:9px;height:9px;border-radius:5px;background:#ff8a80;color:#181818;font-size:7px;line-height:9px;text-decoration:none}
.frame .pg{padding:10px 14px;transition:filter .4s}
.frame .pg h4{margin:0 0 6px;font-size:12px}
.frame .fld{height:15px;border:1px solid #bbb;border-radius:2px;margin:0 0 6px;width:150px;padding:0 4px;line-height:14px;color:#888;font-size:8px}
.frame .go{width:50px;height:15px;background:#2b5fd9;border-radius:2px}
.frame .pay{margin-top:8px;font-size:9px;color:#333}
.tip{position:absolute;right:6px;top:24px;width:150px;background:#181818;color:#fff;border-left:3px solid #98e774;padding:5px 7px;font-size:8px;line-height:1.35;box-shadow:0 3px 8px #0006}
.tip .x{position:absolute;right:4px;top:2px;color:#aaa}
.tip .cd{height:2px;background:#98e774;margin-top:4px}
.tip .lk{color:#98e774;text-decoration:underline}
.tip.bad{border-color:#ff8a80}.tip.warn{border-color:#ff9f43}
.tip.low{top:auto;bottom:6px}
.tip .b{display:inline-block;background:#98e774;color:#181818;padding:1px 5px;margin-top:3px;font-weight:700}
.cdw{animation:drain 5s linear infinite}
@keyframes drain{from{width:100%}to{width:0}}
.pill{position:absolute;left:0;right:0;top:0;bottom:0;margin:auto;height:fit-content;width:230px;background:#181818;color:#fff;border-left:3px solid #98e774;padding:5px 8px;font-size:8px;text-align:left}
.pill .fl{display:inline-block;background:#98e774;color:#181818;font-size:6px;font-weight:700;padding:1px 7px 1px 3px;margin-bottom:3px;clip-path:polygon(0 0,calc(100% - 4px) 0,100% 50%,calc(100% - 4px) 100%,0 100%)}
.pill b{display:block;font-size:9px;font-weight:500}.pill .pb{display:inline-block;margin-top:4px;background:#98e774;color:#181818;padding:1px 5px;font-weight:700}.pill .sb{display:inline-block;margin:4px 0 0 4px;border:1px solid #b8b8b0;padding:0 5px}
.anim-blur{animation:bl 5s ease-in-out infinite}
@keyframes bl{0%,45%{filter:blur(0)}55%,95%{filter:blur(4px)}100%{filter:blur(0)}}
.anim-pill{animation:pl 5s ease-in-out infinite}
@keyframes pl{0%,45%{opacity:0}55%,95%{opacity:1}100%{opacity:0}}
/* mini popup */
.note{color:var(--mut);font-size:12px;margin-top:10px}
.tabs{display:flex;gap:3px;margin:20px 6px 0}
.tabs div{flex:1;border:1px solid #ccc;border-bottom:none;border-radius:4px 4px 0 0;padding:2px 5px;font-size:8px;background:#f2f2f2}
.tick{color:#2a8a14;font-weight:700}.cross{color:#c62828;font-weight:700}
.line{height:5px;background:#ddd;border-radius:2px;margin:4px 0;width:70%}
@media (prefers-reduced-motion:reduce){.cdw,.anim-blur,.anim-pill{animation:none}.anim-blur{filter:blur(4px)}}
`;

/* ---------- scene helpers ---------- */
const login=(extra='',cls='')=>`<div class="pg ${cls}"><h4>Sign in</h4><div class="fld">sam@giffgaff.com</div><div class="fld">••••••••••</div><div class="go"></div>${extra}</div>`;
const bar=(badge,url)=>`<div class="bar"><i></i><i></i><i></i><div class="url">${url||'https://ggauth.okta-emea.com/oauth2/…'}</div><div class="ext">g${badge?`<u>${badge}</u>`:''}</div></div>`;
const frame=(inner,badge,url)=>`<div class="frame">${bar(badge,url)}${inner}</div>`;
const tip=(o={})=>`<div class="tip ${o.cls||''}"${o.mid?' style="left:50%;right:auto;top:50%;transform:translate(-50%,-50%);width:190px;border-left-width:3px"':''}>${o.x?'<span class="x">✕</span>':''}${o.html||'<b>giffgaff IT.</b> Sign in with your work email. Never share your code.'}${o.cd?`<div class="cd ${o.cd==='anim'?'cdw':''}" style="${o.cd==='anim'?'':'width:'+o.cd}"></div>`:''}${o.foot||''}</div>`;
/* ---------- the settings ---------- */
const PV_ALL=[
{k:'connectionWatch',t:'Warn me when I go offline',
 cap:'When your Wi-Fi drops while you are on a login page you get a banner, and the toolbar icon shows a red cross. Shown here: you just went offline.',
 off:()=>frame(login('<div class="pay" style="color:#999">(nothing tells you why the page is not loading)</div>'),''),
 on:()=>frame(login(tip({cls:'bad low',html:"<b>You\u2019re offline.</b><br>Reconnect to Wi-Fi, then try again."})),'×')},
{k:'capsWarning',t:'Warn me about Caps Lock',
 cap:'Typing a password with Caps Lock on is the commonest reason for a lockout. A small card appears while you type in the password box.',
 off:()=>frame(login('<div class="pay" style="color:#999">Password rejected. Why?</div>'),''),
 on:()=>frame(login(tip({cls:'warn',html:'<b>Caps Lock is on.</b> Passwords are case sensitive.'})),'')},
{k:'hidePrivateTabs',t:'Hide other private tabs while I share',
 cap:'While you share your screen or a window, private-site tabs you are not on show "Private" with no icon, so their names do not appear in your tab strip. They go back to normal when the share ends.',
 off:()=>frame('<div style="display:flex;gap:3px;font-size:10px"><div style="background:#fff;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Zoom</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Inbox (12) Gmail</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Okta</div></div>',''),
 on:()=>frame('<div style="display:flex;gap:3px;font-size:10px"><div style="background:#fff;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Zoom</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">● Private</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">● Private</div></div>','')},
{k:'copyWarn',t:'Warn me before I copy a command',
 cap:'Some fake pages copy a command to your clipboard and tell you to paste it into Run or Terminal. A risky command is blocked before it reaches your clipboard, and you choose whether to copy it. It checks the text on the page and never stores or sends it.',
 off:()=>frame('<div class="pg"><h4>Verify you are human</h4><div class="line"></div><div class="pay">Step 1: press Win + R. Step 2: press Ctrl + V.</div></div>',''),
 on:()=>frame('<div class="pg"><h4>Verify you are human</h4><div class="line"></div><div class="pay">Step 1: press Win + R. Step 2: press Ctrl + V.</div></div><div class="pill" style="top:0;bottom:0;margin:auto;height:fit-content;width:200px;border-left-color:#ff8a80"><span class="fl">giffgaff Assistant</span><b>Copy blocked: check this command first</b><span class="pb">Leave this page</span><span class="sb">Copy anyway</span></div>','')},
{k:'shoulderShield',t:'Blur when I step away',
 cap:'On a train or in a cafe? After a short time with no mouse or keys, the page blurs. Move the mouse and it comes straight back. It never reads the page.',
 off:()=>frame(login('<div class="pay">Payroll: net pay £2,481.20</div>'),''),
 on:()=>frame(login('<div class="pay">Payroll: net pay £2,481.20</div>','anim-blur')+'<div class="pill anim-pill"><span class="fl">giffgaff Assistant</span><b>Hidden while you were away</b>Move the mouse or press a key to show this page.</div>','')},
{k:'oktaGuard',t:'Block unapproved Okta sign-in pages',
 cap:'Okta hosts every company\'s sign-in on okta.com, okta-emea.com and oktapreview.com, so a page can look exactly like ours. Only the approved addresses can take your password; on any other Okta sign-in page the password box is blocked.',
 off:()=>frame(login('<div class="pay" style="color:#999">(looks just like the real one)</div>'),'','https://evil-corp.okta.com/…'),
 on:()=>frame(`<div class="pg"><h4>Sign in</h4><div class="fld">sam@giffgaff.com</div><div class="fld" style="background:#181818;color:#fff;border-left:3px solid #ff8a80">Blocked by giffgaff Assistant</div><div class="go" style="opacity:.4"></div></div>`+tip({cls:'bad',mid:true,html:'<b>Not an approved sign-in page.</b><br>evil-corp.okta.com isn\'t on giffgaff\'s list, so the password box is blocked.'}),'','https://evil-corp.okta.com/…')},
{k:'serviceStatus',t:'Show service outages',
 cap:'Answers "is it me or is it GitHub?". The extension reads the site\'s public status feed. During an outage the popup shows the latest update and, if you choose, a small card appears on the site. You hear about each incident once.',
 off:()=>frame('<div class="pg"><h4>Actions · giffgaff/app</h4><div class="pay">deploy-prod #1182 · Queued…</div><div class="pay" style="color:#999">(is it me, or is it GitHub?)</div></div>','','https://github.com/giffgaff/app/actions'),
 on:()=>frame('<div class="pg"><h4>Actions · giffgaff/app</h4><div class="pay">deploy-prod #1182 · Queued…</div></div>'+tip({cls:'warn',html:'<b>GitHub is having problems</b><br>Incident with Actions<br>Monitoring · Dec 14, 11:40 UTC'}),'!','https://github.com/giffgaff/app/actions')},
{k:'shareNotice',t:'Name private tabs when I share',
 cap:'When you start sharing your screen or a window in Teams, Meet, Zoom and the like, a short note names any private sites open in other tabs. It fades after 12 seconds. Sharing a single tab shows nothing.',
 off:()=>frame(`<div class="pg"><h4>Team stand-up</h4><div class="line"></div><div class="line"></div><div class="pay">You are sharing your screen.</div></div>`,''),
 on:()=>frame(`<div class="pg"><h4>Team stand-up</h4><div class="line"></div><div class="line"></div><div class="pay">You are sharing your screen.</div></div>`+tip({cls:'warn',html:'<b>FYI: others can see your other tabs.</b><br>mail.google.com<br>foo.okta.com<br>Switching to them shows them to everyone.',cd:'anim'}),'')},
{k:'clearSite',t:'Add \u201cClear this site\u201d to the right-click menu',
 cap:'Stuck in a sign-in loop, or a page that won\u2019t update? Right-click the page, choose giffgaff Assistant, then Clear cookies and cache for this site. You confirm first. Only that site is cleared, then the page reloads.',
 off:()=>frame('<div class="pg"><h4>This page isn\u2019t working</h4><div class="pay">login.microsoftonline.com redirected you too many times.</div><div class="pay" style="color:#999">ERR_TOO_MANY_REDIRECTS</div></div>','','https://login.microsoftonline.com/'),
 on:()=>frame('<div class="pg"><h4>This page isn\u2019t working</h4><div class="pay">login.microsoftonline.com redirected you too many times.</div></div><div class="pill" style="width:210px"><span class="fl">giffgaff Assistant</span><b>Clear cookies and cache for login.microsoftonline.com?</b>You\u2019ll be signed out of this site.</div>','','https://login.microsoftonline.com/')},
{k:'omniBookmarks',t:'Add my company\u2019s bookmarks to the address bar shortcut',
 cap:'Type gg in the address bar, then a site name, to open a sign-in page or company site. With this on, the bookmarks your company manages are in the list too, and stay up to date when IT changes them. Your own bookmarks are never read.',
 off:()=>frame('<div class="pg"><h4>Address bar</h4><div class="pay">gg okta</div><div class="pay" style="color:#999">Okta, Microsoft 365 and the other sign-in sites only</div></div>','','gg okta'),
 on:()=>frame('<div class="pg"><h4>Address bar</h4><div class="pay">gg okta</div><div class="pay">Okta \u2014 ggauth.okta-emea.com</div><div class="pay">Okta admin \u2014 Company bookmarks</div></div>','','gg okta')},
];

const PV_SETTINGS = PV_ALL.filter((x) => x.k);

function pvHtml(key, cur) {
  const s = PV_SETTINGS.find((x) => x.k === key);
  if (s) {
    const on = !!cur;
    return `<h3>${s.t}</h3><p class="cap">${s.cap}</p><div class="pair"><div class="${!on ? 'cur' : ''}"><div class="lab">Off${!on ? '<b>your choice</b>' : ''}</div>${s.off()}</div><div class="${on ? 'cur' : ''}"><div class="lab">On${on ? '<b>your choice</b>' : ''}</div>${s.on()}</div></div>`;
  }
  return '';
}
function pvTitle(key) {
  const s = PV_SETTINGS.find((x) => x.k === key);
  return s ? s.t : '';
}
function pvCaption(key) {
  const s = PV_SETTINGS.find((x) => x.k === key);
  return s ? s.cap : '';
}
