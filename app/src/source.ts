// Where visitors come from: Instagram bio, stories, reels, Google… and how many of them make a plan.
// Vercel's free analytics can't split visits by link tag, so SafarCo keeps its own small, anonymous count:
// the source, the link's tags and the page, never who the visitor is.
import { logSource } from './cloud';

/** Short links for Instagram and elsewhere: www.safarco.pk/ig opens the home page tagged as the Instagram bio. */
export const SHORT_LINKS: Record<string, { source: string; medium: string; campaign?: string; to?: string }> = {
  '/ig': { source: 'instagram', medium: 'bio' },
  '/ig/story': { source: 'instagram', medium: 'story' },
  '/ig/reel': { source: 'instagram', medium: 'reel' },
  '/ig/dm': { source: 'instagram', medium: 'dm' },
  '/ig/plan': { source: 'instagram', medium: 'bio', to: '/plan?start=1' },
  '/sk': { source: 'instagram', medium: 'bio', campaign: 'sktech.studio' }
};

export interface Source { source: string; medium: string; campaign: string; page: string }
const KEY = 'safarco-source';
const clip = (v: string | null | undefined, n: number) => (v || '').trim().toLowerCase().replace(/[^a-z0-9._ -]/g, '').slice(0, n);

/** Turn a short link into the page it stands for, with its tags in the address. Null when the path isn't one. */
export function expandShort(path: string): string | null {
  const l = SHORT_LINKS[path.toLowerCase()];
  if (!l) return null;
  const to = l.to || '/', q = new URLSearchParams({ utm_source: l.source, utm_medium: l.medium, ...(l.campaign ? { utm_campaign: l.campaign } : {}) });
  return to + (to.includes('?') ? '&' : '?') + q;
}

/** Where this visit came from: the link's tags, else Instagram's or Facebook's own browser, else the referring site. */
export function detectSource(href: string, referrer: string, agent: string): Source {
  const u = new URL(href), q = u.searchParams, page = u.pathname.slice(0, 100) || '/';
  if (q.get('utm_source')) return { source: clip(q.get('utm_source'), 40), medium: clip(q.get('utm_medium'), 40), campaign: clip(q.get('utm_campaign'), 60), page };
  // Links opened inside the Instagram or Facebook app arrive with no referrer; their browser names itself.
  if (/Instagram/i.test(agent)) return { source: 'instagram', medium: 'in-app', campaign: '', page };
  if (/FBAN|FBAV|FB_IAB/.test(agent)) return { source: 'facebook', medium: 'in-app', campaign: '', page };
  let host = '';
  try { host = referrer ? new URL(referrer).hostname.replace(/^www\./, '') : ''; } catch { /* bad referrer */ }
  if (host && host !== u.hostname.replace(/^www\./, '') && !/safarco/.test(host)) {
    const name = /google\./.test(host) ? 'google' : /bing\./.test(host) ? 'bing' : /instagram\./.test(host) ? 'instagram' : /facebook\.|fb\.com/.test(host) ? 'facebook' : /whatsapp/.test(host) ? 'whatsapp' : host;
    return { source: clip(name, 40), medium: 'referral', campaign: '', page };
  }
  return { source: 'direct', medium: '', campaign: '', page };
}

const stored = (): Source | null => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };

/** Once per visit: remember where it came from, and count it when it came from somewhere (not typed in). */
export function noteVisit() {
  if (stored()) return;
  const src = detectSource(location.href, document.referrer, navigator.userAgent);
  try { sessionStorage.setItem(KEY, JSON.stringify(src)); } catch { /* storage blocked */ }
  if (src.source !== 'direct') logSource('visit', src).catch(() => { /* counting is best effort */ });
}

/** A plan was made: count it with the visit's source, so Instagram visits can be compared with plans made. */
export function notePlan() {
  const src = stored() || { source: 'direct', medium: '', campaign: '', page: location.pathname };
  logSource('plan', src).catch(() => { /* counting is best effort */ });
}
