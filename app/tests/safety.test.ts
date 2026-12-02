// Safety on the road: emergency contacts for SOS, and check-ins kept when there's no signal.
import { beforeEach, describe, expect, it } from 'vitest';
import { addContact, contacts, removeContact, sosSms, sosWa, MAX_CONTACTS } from '../src/sos';
import { flush, pending, queue } from '../src/outbox';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
beforeEach(() => mem.clear());

describe('emergency contacts', () => {
  it('keeps up to 3 with a real phone number', () => {
    expect(addContact('Ammi', '0300 1234567')).toBe(true);
    expect(addContact('', '0300 1234567')).toBe(false);
    expect(addContact('Bhai', '12')).toBe(false);
    addContact('Bhai', '+92 321 7654321'); addContact('Abbu', '03331112223');
    expect(addContact('Fourth', '03001112223')).toBe(false);
    expect(contacts()).toHaveLength(MAX_CONTACTS);
    removeContact(0);
    expect(contacts().map(c => c.name)).toEqual(['Bhai', 'Abbu']);
  });
  it('sends to that person on WhatsApp or by text', () => {
    expect(sosWa('0300 1234567', 'Help me')).toBe('https://wa.me/923001234567?text=Help%20me');
    expect(sosSms('0300 1234567', 'Help me')).toBe('sms:03001234567?body=Help%20me');
  });
});

describe('check-ins with no signal', () => {
  const item = (place: string) => ({ follow: 'f1', place, at: `2026-07-01T10:0${place.length}:00Z` });
  it('are sent in order once online, keeping the rest if sending fails again', async () => {
    queue(item('Naran')); queue(item('Babusar')); queue(item('Chilas'));
    const sent: string[] = [];
    let n = await flush(async p => { if (p.place === 'Babusar') throw new Error('offline'); sent.push(p.place); });
    expect(n).toBe(1); expect(sent).toEqual(['Naran']);
    expect(pending().map(p => p.place)).toEqual(['Babusar', 'Chilas']);
    n = await flush(async p => { sent.push(p.place); });
    expect(n).toBe(2); expect(sent).toEqual(['Naran', 'Babusar', 'Chilas']);
    expect(pending()).toEqual([]);
  });
});

import { offlineStale } from '../src/offline';
describe('offline map', () => {
  it('knows when the saved map is for another route', () => {
    expect(offlineStale('murree|Lahore')).toBe(false);
    localStorage.setItem('safarco-offline-meta', JSON.stringify({ mb: 8, key: 'hunza|Lahore' }));
    expect(offlineStale('hunza|Lahore')).toBe(false);
    expect(offlineStale('murree|Lahore')).toBe(true);
  });
});
