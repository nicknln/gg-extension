// Hover previews for the Settings page: what each setting looks like Off and On.
// Everything here is static markup written in this file (no page or user text goes into it),
// drawn inside a shadow root so it cannot clash with the page styles.
const PV_CSS = `:host{display:block;--lime:#98e774;--mut:#b8b8b0;--line:#333}
.in{background:#101010;color:#fff;border:1px solid #555;border-radius:8px;padding:14px;font:14px/1.5 Rubik,system-ui,Arial,sans-serif}
h3{margin:0 0 2px;font-size:15px}.cap{color:var(--mut);font-size:13px;margin:0 0 10px}
.pair{display:flex;flex-direction:column;gap:10px}
.lab{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin:0 0 3px;color:var(--mut)}
.lab b{display:inline-block;background:#444;color:#fff;border-radius:8px;padding:0 8px;margin-left:6px;font-size:10px}
.cur .lab{color:var(--lime)}.cur .lab b{background:var(--lime);color:#181818}
.cur .frame,.cur .pop{box-shadow:0 0 0 2px var(--lime)}
/* mini browser */
.frame{width:100%;height:170px;background:#fff;border:1px solid #555;border-radius:6px;position:relative;overflow:hidden;color:#222;font-size:10px}
.frame .bar{height:18px;background:#e6e6e6;display:flex;align-items:center;gap:4px;padding:0 6px;border-bottom:1px solid #ccc}
.frame .bar i{width:6px;height:6px;border-radius:50%;background:#bbb;display:block}
.frame .url{flex:1;background:#fff;border-radius:8px;height:11px;margin:0 6px;font-size:7px;color:#777;padding:0 6px;line-height:11px}
.frame .ext{width:12px;height:12px;border-radius:2px;background:#98e774;position:relative;font-size:8px;line-height:12px;text-align:center;color:#181818;font-weight:700}
.frame .ext u{position:absolute;right:-3px;top:-4px;min-width:9px;height:9px;border-radius:5px;background:#ff6b5e;color:#181818;font-size:7px;line-height:9px;text-decoration:none}
.frame .pg{padding:10px 14px;transition:filter .4s}
.frame .pg h4{margin:0 0 6px;font-size:12px}
.frame .fld{height:15px;border:1px solid #bbb;border-radius:2px;margin:0 0 6px;width:150px;padding:0 4px;line-height:14px;color:#888;font-size:8px}
.frame .go{width:50px;height:15px;background:#2b5fd9;border-radius:2px}
.frame .pay{margin-top:8px;font-size:9px;color:#333}
.tip{position:absolute;right:6px;top:24px;width:150px;background:#181818;color:#fff;border-left:3px solid #98e774;padding:5px 7px;font-size:8px;line-height:1.35;box-shadow:0 3px 8px #0006}
.tip .x{position:absolute;right:4px;top:2px;color:#aaa}
.tip .cd{height:2px;background:#98e774;margin-top:4px}
.tip.slim{width:110px}
.tip .lk{color:#98e774;text-decoration:underline}
.tip.bad{border-color:#ff6b5e}.tip.warn{border-color:#ff9f43}
.tip.low{top:auto;bottom:6px}
.tip .b{display:inline-block;background:#98e774;color:#181818;padding:1px 5px;margin-top:3px;font-weight:700}
.cdw{animation:drain 5s linear infinite}
@keyframes drain{from{width:100%}to{width:0}}
.pill{position:absolute;left:0;right:0;top:0;bottom:0;margin:auto;height:fit-content;width:230px;background:#181818;color:#fff;border-left:3px solid #98e774;padding:5px 8px;font-size:8px;text-align:center}
.anim-blur{animation:bl 5s ease-in-out infinite}
@keyframes bl{0%,45%{filter:blur(0)}55%,95%{filter:blur(4px)}100%{filter:blur(0)}}
.anim-pill{animation:pl 5s ease-in-out infinite}
@keyframes pl{0%,45%{opacity:0}55%,95%{opacity:1}100%{opacity:0}}
.ctx{position:absolute;left:70px;top:46px;background:#2b2b2b;color:#fff;border:1px solid #555;border-radius:4px;width:118px;padding:3px 0;font-size:8px;box-shadow:0 3px 8px #0008}
.ctx div{padding:2px 8px;color:#aaa}.ctx div.hl{background:#3d6fd6;color:#fff;display:flex;justify-content:space-between}
.sub2{position:absolute;left:186px;top:68px;background:#2b2b2b;color:#fff;border:1px solid #555;border-radius:4px;width:104px;padding:3px 0;font-size:8px}
.sub2 div{padding:2px 8px}
/* mini popup */
.pop{width:200px;background:#181818;color:#fff;border:1px solid #555;border-radius:4px;padding:8px;font-size:8px;line-height:1.35}
.pop h5{font:500 15px/1.2 Rubik,system-ui,Arial,sans-serif;margin:0 0 4px}
.pop .ck{display:flex;gap:5px;align-items:flex-start;padding:3px 0;border-top:1px solid #333}
.pop .ic{width:9px;height:9px;border-radius:50%;flex:none;margin-top:1px}.ic.ok{background:#98e774}.ic.bad{background:#ff6b5e}.ic.warn{background:#ff9f43}
.pop .ac{margin-left:auto;color:#98e774;text-decoration:underline;flex:none}
.pop.light{background:#fff;color:#181818;border-color:#ccc}.pop.light .ck{border-color:#ddd}
.pops{display:flex;gap:8px}
.pop .disc{border-top:1px solid #333;padding:4px 0;font-weight:700}
.pop .pill2{display:inline-block;background:#ff9f43;color:#181818;border-radius:6px;padding:0 5px;margin-left:4px;font-weight:700}
.kbd{display:inline-block;border:1px solid #888;border-radius:3px;padding:0 4px;font-size:8px}
.note{color:var(--mut);font-size:12px;margin-top:10px}
.tabs{display:flex;gap:3px;margin:20px 6px 0}
.tabs div{flex:1;border:1px solid #ccc;border-bottom:none;border-radius:4px 4px 0 0;padding:2px 5px;font-size:8px;background:#f2f2f2}
.tick{color:#2a8a14;font-weight:700}.cross{color:#c62828;font-weight:700}
.line{height:5px;background:#ddd;border-radius:2px;margin:4px 0;width:70%}
@media (prefers-reduced-motion:reduce){.cdw,.anim-blur,.anim-pill{animation:none}.anim-blur{filter:blur(4px)}}
`;

/* ---------- scene helpers ---------- */
const login=(extra='',cls='')=>`<div class="pg ${cls}"><h4>Sign in</h4><div class="fld">sam@giffgaff.com</div><div class="fld">••••••••••</div><div class="go"></div>${extra}</div>`;
const bar=(badge)=>`<div class="bar"><i></i><i></i><i></i><div class="url">https://ggauth.okta-emea.com/oauth2/…</div><div class="ext">g${badge?`<u>${badge}</u>`:''}</div></div>`;
const frame=(inner,badge)=>`<div class="frame">${bar(badge)}${inner}</div>`;
const tip=(o={})=>`<div class="tip ${o.cls||''}">${o.x?'<span class="x">✕</span>':''}${o.html||'<b>giffgaff IT.</b> Sign in with your work email. Never share your code.'}${o.cd?`<div class="cd ${o.cd==='anim'?'cdw':''}" style="${o.cd==='anim'?'':'width:'+o.cd}"></div>`:''}${o.foot||''}</div>`;
const pop=(rows,o={})=>`<div class="pop ${o.light?'light':''}"><h5>${o.head||'Ready to work'}</h5>${rows.map(r=>`<div class="ck"><span class="ic ${r[0]}"></span><div><b>${r[1]}</b><div style="opacity:.75">${r[2]}</div></div>${r[3]?`<span class="ac">${r[3]}</span>`:''}</div>`).join('')}${o.extra||''}</div>`;
const base=[['ok','Internet','Connected'],['ok','Netskope','Connected'],['ok','Chrome','Up to date']];
/* ---------- the settings ---------- */
const PV_ALL=[
{k:'keepTipsOpen',t:'Keep tips open until I close them',
 cap:'The tip card on a login page normally closes after about 10 seconds. With this on, it stays until you press Close or Escape.',
 off:()=>frame(login(tip({cd:'anim',foot:'<div style="opacity:.7;margin-top:2px">Closes in a few seconds</div>'})),''),
 on:()=>frame(login(tip({x:1,foot:'<div style="opacity:.7;margin-top:2px">Stays open</div>'})),'')},
{k:'connectionWatch',t:'Connection alerts',
 cap:'When your Wi-Fi drops while you are on a login page you get a banner, and the toolbar icon shows a red cross. Shown here: you just went offline.',
 off:()=>frame(login('<div class="pay" style="color:#999">(nothing tells you why the page is not loading)</div>'),''),
 on:()=>frame(login(tip({cls:'bad low',html:"<b>You're offline.</b><br>Reconnect to Wi-Fi, then try again."})),'×')},
{k:'smartRepeat',t:'Slimmer tips after a few visits',
 cap:'The first three visits show the full tip. From the fourth visit it shrinks to a short line, and has a link to hide it for 7 days.',
 off:()=>frame(login(tip({x:1,cd:'60%'})),''),
 on:()=>frame(login(tip({cls:'slim',html:'<b>giffgaff IT.</b> Work email only.',foot:'<div class="lk" style="margin-top:2px">Hide for 7 days</div>'})),'')},
{k:'capsWarning',t:'Caps Lock warning',
 cap:'Typing a password with Caps Lock on is the commonest reason for a lockout. A small card appears while you type in the password box.',
 off:()=>frame(login('<div class="pay" style="color:#999">Password rejected. Why?</div>'),''),
 on:()=>frame(login(tip({cls:'warn',html:'<b>Caps Lock is on.</b> Passwords are case sensitive.'})),'')},
{k:'callCheck',t:'Ready for your call?',
 cap:'A new section in the toolbar popup. It checks battery, camera, microphone, Chrome\'s camera and mic settings for your call sites, and screen sharing.',
 off:()=>pop(base,{head:'Ready to work'}),
 on:()=>pop(base,{head:'Ready to work',extra:`<div class="disc">▾ Ready for your call? <span class="pill2">1 to check</span></div><div class="ck"><span class="ic ok"></span><div><b>Camera and microphone</b><div style="opacity:.75">Both found</div></div></div><div class="ck"><span class="ic warn"></span><div><b>Call sites</b><div style="opacity:.75">Teams: camera blocked</div></div><span class="ac">Fix</span></div><div class="ck"><span class="ic ok"></span><div><b>Screen sharing</b><div style="opacity:.75">Asks each time you share</div></div></div>`})},
{k:'hidePrivateTabs',t:'Hide other private tabs while I share',
 cap:'While you share your screen or a window, private-site tabs you are not on show "Private" with no icon, so their names do not appear in your tab strip. They go back to normal when the share ends.',
 off:()=>frame('<div style="display:flex;gap:3px;font-size:10px"><div style="background:#fff;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Zoom</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Inbox (12) Gmail</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Okta</div></div>',''),
 on:()=>frame('<div style="display:flex;gap:3px;font-size:10px"><div style="background:#fff;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">Zoom</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">● Private</div><div style="background:#ccc;color:#222;padding:5px 8px;border-radius:6px 6px 0 0">● Private</div></div>','')},
{k:'copyWarn',t:'Warn when I copy a command',
 cap:'Some fake pages copy a command to your clipboard and tell you to paste it into Run or Terminal. A risky command is blocked before it reaches your clipboard, and you choose whether to copy it. It checks the text on the page and never stores or sends it.',
 off:()=>frame('<div class="pg"><h4>Verify you are human</h4><div class="line"></div><div class="pay">Step 1: press Win + R. Step 2: press Ctrl + V.</div></div>',''),
 on:()=>frame('<div class="pg"><h4>Verify you are human</h4><div class="line"></div><div class="pay">Step 1: press Win + R. Step 2: press Ctrl + V.</div></div><div class="pill" style="top:0;bottom:0;margin:auto;height:fit-content;width:200px;border-left-color:#ff9f43">Copy blocked. Check this command first.</div>','')},
{k:'shoulderShield',t:'Blur when I step away',
 cap:'On a train or in a cafe? After a short time with no mouse or keys, the page blurs. Move the mouse and it comes straight back. It never reads the page.',
 off:()=>frame(login('<div class="pay">Payroll: net pay £2,481.20</div>'),''),
 on:()=>frame(login('<div class="pay">Payroll: net pay £2,481.20</div>','anim-blur')+'<div class="pill anim-pill">Hidden while you were away. Move the mouse or press a key.</div>','')},
{k:'shareNotice',t:'Screen share FYI',
 cap:'When you start sharing your screen or a window in Teams, Meet, Zoom and the like, a short note names any private sites open in other tabs. It fades after 12 seconds. Sharing a single tab shows nothing.',
 off:()=>frame(`<div class="pg"><h4>Team stand-up</h4><div class="line"></div><div class="line"></div><div class="pay">You are sharing your screen.</div></div>`,''),
 on:()=>frame(`<div class="pg"><h4>Team stand-up</h4><div class="line"></div><div class="line"></div><div class="pay">You are sharing your screen.</div></div>`+tip({cls:'warn',html:'<b>FYI: others can see your other tabs.</b><br>mail.google.com<br>foo.okta.com<br>Switching to them shows them to everyone.',cd:'anim'}),'')},
];
/* ---------- previews for sub-controls ---------- */
const PV_SUB={
 shieldSeconds:{t:'Blur after',cap:'How long with no mouse or keys before the page blurs. Shorter is safer in public; longer is less annoying at your desk.',html:(cur)=>`<div style="background:#1b1b1b;padding:12px;border-radius:6px"><div style="display:flex;justify-content:space-between;font-size:11px;color:#b8b8b0"><span>You stop typing</span><span>Page blurs</span></div><div style="height:6px;background:#333;border-radius:3px;margin:6px 0"><i id="tl" style="display:block;height:6px;width:100%;border-radius:3px;background:#98e774"></i></div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${['10 seconds','15 seconds','30 seconds','1 minute','2 minutes','5 minutes'].map((x,i)=>`<span style="border:1px solid ${[10,15,30,60,120,300][i]==cur?'#98e774':'#555'};color:${[10,15,30,60,120,300][i]==cur?'#98e774':'#ddd'};border-radius:10px;padding:0 8px;font-size:11px">${x}</span>`).join('')}</div></div>`},
 privateSites:{t:'Sites to keep private',cap:'Used by two features. The shield only blurs these sites, and Chrome asks you to allow access to them. The screen share note names any of these sites open in your other tabs, by site name only, never the page title.',html:()=>`<div style="background:#fff;color:#222;padding:8px;border-radius:6px"><div class="tabs" style="margin-top:0"><div>mail.google.com <span class="tick">✓ shield</span></div><div>foo.okta.com <span class="tick">✓ shield</span></div><div>news.example.org <span class="cross">✗ not listed</span></div></div><div style="border:1px solid #ccc;height:60px;border-radius:0 0 4px 4px;padding:6px;font-size:10px;color:#777">Only the first two tabs blur when you are away.</div></div>`},
 callSites:{t:'Sites where I share my screen',cap:'These are the sites listed in the popup\'s call check. Chrome has no way to list every site you have allowed, so it checks this list.',html:()=>pop([['ok','Microsoft Teams','teams.microsoft.com · Camera asks · Mic asks'],['warn','Zoom','zoom.us · Camera blocked · Mic asks','Fix'],['ok','Google Meet','meet.google.com · Camera allowed · Mic allowed']],{head:'Call sites'})},
 appearance:{t:'Appearance',cap:'Chooses how the toolbar popup looks. System follows your Mac.',html:()=>`<div class="pops">${pop(base,{head:'Dark'})}${pop(base,{head:'Light',light:true})}</div>`},
 shortcut:{t:'Keyboard shortcut',cap:'Open the popup without the mouse.',html:()=>`<div style="background:#1b1b1b;padding:14px;border-radius:6px;display:flex;gap:14px;align-items:center"><div><span class="kbd">Alt</span> + <span class="kbd">Shift</span> + <span class="kbd">G</span></div><div style="font-size:12px;color:#b8b8b0">opens giffgaff Assistant. You can change the keys in Chrome's shortcut page.</div></div>`},
 reset:{t:'Show tips in full again',cap:'After a few visits tips shrink. This puts every site back to the full tip.',html:()=>`<div style="display:flex;gap:10px;align-items:center">${frame(login(tip({cls:'slim',html:'<b>giffgaff IT.</b> Work email only.',foot:'<div class="lk">Hide for 7 days</div>'})),'').replace('width:372px','')}<div style="font-size:20px">→</div>${frame(login(tip({x:1,cd:'60%'})),'')}</div>`}
};

const PV_SETTINGS = PV_ALL.filter((x) => x.k);

function pvHtml(key, cur) {
  const s = PV_SETTINGS.find((x) => x.k === key);
  if (s) {
    const on = !!cur;
    return `<h3>${s.t}</h3><p class="cap">${s.cap}</p><div class="pair"><div class="${!on ? 'cur' : ''}"><div class="lab">Off${!on ? '<b>your choice</b>' : ''}</div>${s.off()}</div><div class="${on ? 'cur' : ''}"><div class="lab">On${on ? '<b>your choice</b>' : ''}</div>${s.on()}</div></div>`;
  }
  const p = PV_SUB[key];
  return p ? `<h3>${p.t}</h3><p class="cap">${p.cap}</p>${p.html(cur)}` : '';
}
function pvCaption(key) {
  const s = PV_SETTINGS.find((x) => x.k === key) || PV_SUB[key];
  return s ? s.cap : '';
}
