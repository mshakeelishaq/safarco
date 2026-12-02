// Emergency contacts: up to 3 people who get the SOS message. Kept on this phone, for every trip.
import { RUN_SUBS } from './run';
import { waLink } from './local';

export interface Contact { name: string; phone: string }
const KEY = 'safarco-sos';
export const MAX_CONTACTS = 3;

export function contacts(): Contact[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(c => c && typeof c.name === 'string' && typeof c.phone === 'string').slice(0, MAX_CONTACTS) : []; } catch { return []; }
}
function keep(list: Contact[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_CONTACTS))); } catch { /* storage blocked */ }
  RUN_SUBS.forEach(f => f());
}
/** Digits only, enough for a phone number. */
export const validPhone = (phone: string) => !!waLink(phone);
export function addContact(name: string, phone: string) {
  const n = name.trim().slice(0, 30), p = phone.trim().slice(0, 20), list = contacts();
  if (!n || !validPhone(p) || list.length >= MAX_CONTACTS) return false;
  keep([...list, { name: n, phone: p }]); return true;
}
export const removeContact = (i: number) => keep(contacts().filter((_, k) => k !== i));

/** WhatsApp straight to this person, with the message typed in. */
export const sosWa = (phone: string, text: string) => `${waLink(phone)}?text=${encodeURIComponent(text)}`;
/** A text message, for when there's no internet but there is a signal. */
export const sosSms = (phone: string, text: string) => `sms:${phone.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`;
