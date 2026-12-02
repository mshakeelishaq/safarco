// Check-ins made with no signal: kept on the phone and sent to the family page once the
// phone is back online, with the time they were made.
export interface Pending { follow: string; place: string; lat?: number; lon?: number; at: string }
const KEY = 'safarco-outbox';

export function pending(): Pending[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(p => p && typeof p.follow === 'string' && typeof p.place === 'string') : []; } catch { return []; }
}
const keep = (list: Pending[]) => { try { list.length ? localStorage.setItem(KEY, JSON.stringify(list.slice(-50))) : localStorage.removeItem(KEY); } catch { /* storage blocked */ } };

export const queue = (p: Pending) => keep([...pending(), p]);

let running = false;
/** Sends what is waiting, oldest first; stops at the first failure and keeps the rest. Returns how many were sent. */
export async function flush(send: (p: Pending) => Promise<void>) {
  if (running) return 0; running = true; let sent = 0;
  try {
    for (const p of pending()) {
      try { await send(p); } catch { break; }
      keep(pending().filter(x => !(x.follow === p.follow && x.at === p.at && x.place === p.place))); sent++;
    }
  } finally { running = false; }
  return sent;
}
