// Simple spam checks for the forms that need no sign-in (feedback, contact): a hidden box that only
// bots fill in, and a minute's wait between messages from the same device. The database adds its own limits.
const KEY = 'safarco-last-message';
let last = 0;

/** True if a message went from this device less than `ms` ago. */
export function tooSoon(ms = 60_000, now = Date.now()) {
  let t = last;
  try { t = Math.max(t, Number(localStorage.getItem(KEY) || 0)); } catch { /* storage blocked */ }
  return now - t < ms;
}
export function noteSent(now = Date.now()) {
  last = now;
  try { localStorage.setItem(KEY, String(now)); } catch { /* storage blocked */ }
}
/** The hidden "website" box: people never see it, so anything typed there came from a bot. */
export const isBot = (honeypot: string) => honeypot.trim().length > 0;
/** The message to save: what they wrote, or a short note when they only gave stars. */
export const feedbackText = (message: string, stars: number) => message.trim() || (stars ? `Rated SafarCo ${stars} of 5` : '');
/** For tests. */
export const resetSpam = () => { last = 0; try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } };

/** Hidden from people (off screen, skipped by Tab and screen readers); bots that fill every box fill it. */
export const HONEYPOT_STYLE = { position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' } as const;
