// Service status: read a site's public status feed and work out whether an incident is live.
// Built for Statuspage-style feeds (RSS, like https://www.githubstatus.com/history.rss), with Atom as a fallback.
// Plain functions only, so the background worker (which has no DOMParser) and the tests can both use them.

// An incident whose newest update has one of these labels is over (or, for Scheduled, not started yet)
const STATUS_DONE = /^(resolved|completed|postmortem|scheduled)$/i;
// Incidents are only treated as live if the feed touched them in the last 3 days
const STATUS_MAX_AGE = 3 * 24 * 3600 * 1000;

const statusFeedOk = (u) => {
  try { const x = new URL(String(u).trim()); return x.protocol === 'https:' && /\.[a-z]{2,}$/i.test(x.hostname) && !x.username && !x.password; } catch (e) { return false; }
};
const statusFeedPattern = (u) => { const x = new URL(u); return `${x.protocol}//${x.hostname}/*`; };
const statusSitePatterns = (site) => { const s = site.replace(/^\*\./, ''); return [`https://${s}/*`, `https://*.${s}/*`]; };
// github.com covers github.com and everything under it (gist.github.com, docs.github.com...)
const statusSiteMatch = (site, host) => { const s = String(site).replace(/^\*\./, ''); return host === s || host.endsWith('.' + s); };
// Every address Chrome must allow for a list of feeds: each feed's own host, and the sites it covers
const statusOrigins = (feeds) => [...new Set((feeds || []).flatMap((f) => [statusFeedPattern(f.feed), ...statusSitePatterns(f.site)]))];

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' };
function statusDecode(s) {
  return String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}
// Text only: tags removed, entities decoded, spaces tidied. Shown with textContent, never as HTML.
const statusText = (h) => statusDecode(String(h).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const statusLink = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };

function statusTag(block, name) {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(block);
  return m ? statusDecode(m[1]).trim() : '';
}

// The description holds one <p> per update, newest first:
// <p><small>Dec 10, 19:00 UTC</small><br><strong>Resolved</strong> - This incident has been resolved.</p>
function statusUpdates(html) {
  const out = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = re.exec(html)) && out.length < 20) {
    const inner = m[1];
    const when = statusText((/<small[^>]*>([\s\S]*?)<\/small>/i.exec(inner) || [])[1] || '');
    const label = statusText((/<strong[^>]*>([\s\S]*?)<\/strong>/i.exec(inner) || [])[1] || '');
    const text = statusText(inner.replace(/<small[^>]*>[\s\S]*?<\/small>/i, '').replace(/<strong[^>]*>[\s\S]*?<\/strong>/i, '')).replace(/^[-–:\s]+/, '');
    if (label || text) out.push({ label: label.slice(0, 40), when: when.slice(0, 60), text: text.slice(0, 400) });
  }
  return out;
}

// Returns [{ title, link, date, updates: [{ label, when, text }] }], newest incident first
function parseStatusFeed(xml) {
  const src = String(xml).slice(0, 3000000);
  const items = [];
  const rss = /<item[\s>][\s\S]*?<\/item>/gi;
  let m;
  while ((m = rss.exec(src)) && items.length < 50) {
    const b = m[0];
    items.push({ title: statusText(statusTag(b, 'title')).slice(0, 200), link: statusLink(statusText(statusTag(b, 'link'))), date: Date.parse(statusTag(b, 'pubDate')) || 0, updates: statusUpdates(statusTag(b, 'description')) });
  }
  if (!items.length) {
    const atom = /<entry[\s>][\s\S]*?<\/entry>/gi;
    while ((m = atom.exec(src)) && items.length < 50) {
      const b = m[0];
      const href = (/<link[^>]*href="([^"]+)"/i.exec(b) || [])[1] || '';
      items.push({ title: statusText(statusTag(b, 'title')).slice(0, 200), link: statusLink(statusDecode(href)), date: Date.parse(statusTag(b, 'updated') || statusTag(b, 'published')) || 0, updates: statusUpdates(statusTag(b, 'content')) });
    }
  }
  return items;
}

const isStatusFeed = (xml) => /<(rss|feed)[\s>]/i.test(String(xml).slice(0, 5000));

// What the popup, the card and the badge need from one feed
function statusSummary(items, now) {
  const live = items.filter((i) => i.updates.length && !STATUS_DONE.test(i.updates[0].label) && now - i.date < STATUS_MAX_AGE);
  const last = items.find((i) => !live.includes(i) && i.updates.length && STATUS_DONE.test(i.updates[0].label) && !/^scheduled$/i.test(i.updates[0].label));
  return {
    live: live.slice(0, 3).map((i) => ({ id: i.link || i.title, title: i.title, link: i.link, label: i.updates[0].label, when: i.updates[0].when, text: i.updates[0].text, updates: i.updates.slice(0, 4) })),
    lastDone: last ? { title: last.title, date: last.date } : null,
    count: items.length,
  };
}

if (typeof module !== 'undefined') module.exports = { parseStatusFeed, statusSummary, statusFeedOk, statusSiteMatch, statusOrigins, statusFeedPattern, isStatusFeed, statusText };
