// The toolbar icon's status mark. Chrome's own badge is a wide pill that covers half of the 16px icon,
// so instead the icon is drawn a little smaller with a small round mark in its bottom-right corner:
// ✓ green = approved sign-in page, ! orange = heads-up, × red = blocked here.
const MARKS = { ok: '#98e774', warn: '#ff9f43', bad: '#ff8a80' };
const ICON_PATHS = { 16: 'icons/icon16.png', 32: 'icons/icon32.png' };
const markCache = {};

async function markedIcon(kind) {
  if (markCache[kind]) return markCache[kind];
  const out = {};
  for (const size of [16, 32]) {
    const src = await createImageBitmap(await (await fetch(chrome.runtime.getURL(`icons/icon32.png`))).blob());
    const c = new OffscreenCanvas(size, size);
    const g = c.getContext('2d');
    const u = size / 16;
    // The icon, 14/16 of full size, in the top-left
    g.drawImage(src, 0, 0, 14 * u, 14 * u);
    // The mark: a 7px circle (at 16px) with a clear ring around it, so it stands apart from the icon
    const cx = 12.4 * u;
    const cy = 12.4 * u;
    const r = 3.6 * u;
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(cx, cy, r + 1 * u, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = MARKS[kind];
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    // The symbol, drawn as strokes so it stays crisp at 16px
    g.strokeStyle = '#181818';
    g.fillStyle = '#181818';
    g.lineWidth = 1.3 * u;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    if (kind === 'ok') { g.moveTo(cx - 1.8 * u, cy + 0.1 * u); g.lineTo(cx - 0.5 * u, cy + 1.4 * u); g.lineTo(cx + 1.8 * u, cy - 1.2 * u); g.stroke(); }
    else if (kind === 'bad') { const d = 1.35 * u; g.moveTo(cx - d, cy - d); g.lineTo(cx + d, cy + d); g.moveTo(cx + d, cy - d); g.lineTo(cx - d, cy + d); g.stroke(); }
    else { g.moveTo(cx, cy - 2 * u); g.lineTo(cx, cy + 0.3 * u); g.stroke(); g.beginPath(); g.arc(cx, cy + 1.7 * u, 0.7 * u, 0, Math.PI * 2); g.fill(); }
    out[size] = g.getImageData(0, 0, size, size);
  }
  markCache[kind] = out;
  return out;
}

// Show a mark on one tab (tabId), or on every tab (no tabId). kind null takes the tab's own mark away,
// so it shows the every-tab mark again (the service status ! if there is one), or the plain icon.
let allTabsMark = null;
async function setMark(kind, tabId) {
  const t = tabId == null ? {} : { tabId };
  if (tabId == null) allTabsMark = kind;
  const show = kind || allTabsMark;
  try {
    // Clears any badge text an older version left
    await chrome.action.setBadgeText({ ...t, text: tabId == null ? '' : null });
    if (show) await chrome.action.setIcon({ ...t, imageData: await markedIcon(show) });
    else await chrome.action.setIcon({ ...t, path: ICON_PATHS });
  } catch (e) { /* the tab closed */ }
}
