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

import { buildPlan, costFor } from '../src/engine/engine';
import { initialState } from '../src/state';
describe('from abroad: days in the city first, fly home from another airport', () => {
  const base = { ...initialState(), origin: 'Lahore', abroad: true, airAuto: false, mode: 'know' as const, dest: 'hunza', corridor: 'hunza', startDate: '2027-05-10', days: 10, vehicle: 'rentcar' as const, tier: 'standard' as const };
  it('lands in Lahore, 2 days there, on to Islamabad, the north, and home from Islamabad', () => {
    const p = buildPlan({ ...base, cityDays: 2, flyOut: 'Islamabad' } as any), k = p.days.map(d => d.kind);
    expect(k.slice(0, 4)).toEqual(['arrive', 'explore', 'explore', 'transfer']);
    expect(p.days[1].title).toContain('Lahore');
    expect(p.days[3].title).toContain('Islamabad');
    expect(p.days).toHaveLength(10);
    expect(p.days[0].stops.some(x => /Flight home/.test(x.label))).toBe(false);
    expect(p.days[9].stops.at(-1)!.label).toContain('Islamabad');
    const c = costFor({ ...base, cityDays: 2, flyOut: 'Islamabad' } as any), plain = costFor(base as any);
    expect(c.minDays).toBe(plain.minDays + 3);
  });
  it('flies between Karachi and the others', () => {
    const p = buildPlan({ ...base, origin: 'Karachi', corridor: 'skardu', dest: 'skardu', flyOut: 'Lahore' } as any);
    expect(p.days[1].title).toContain('by air');
  });
  it('leaves trips without these as they were', () => {
    expect(buildPlan({ ...base, flyOut: 'Lahore' } as any).days.map(d => d.title)).toEqual(buildPlan(base as any).days.map(d => d.title));
  });
});

import { buildView, type Api } from '../src/view';
describe('two areas from home', () => {
  it('offers big cities on the way, not the wrong way', () => {
    const api = { set: () => {}, later: () => {} } as unknown as Api;
    const way = (origin: string, d: string) => (buildView({ ...initialState(), origin, mode: 'know', dest: d, corridor: d, screen: 'app', days: 10, startDate: '2027-05-10' } as any, api) as any).tripPlaces.options.filter((x: any) => /way/.test(x.sub)).map((x: any) => x.name);
    expect(way('Karachi', 'hunza')).toContain('Lahore');
    expect(way('Multan', 'skardu')).not.toContain('Bahawalpur & Cholistan');
  });
});

import { reminderEvents, reminderIcs, googleCalUrl } from '../src/reminders';
describe('calendar reminders', () => {
  const trip = { name: 'Hunza trip', dest: 'Hunza', startDate: '2027-05-10', days: 4, remote: true };
  it('remind 3 days before, the night before, and each evening', () => {
    const ev = reminderEvents(trip);
    expect(ev.map(e => e.day)).toEqual(['2027-05-07', '2027-05-09', '2027-05-10', '2027-05-11', '2027-05-12', '2027-05-13']);
    const ics = reminderIcs(trip);
    expect(ics).toContain('DTSTART:20270509T200000');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(6);
    expect(googleCalUrl(trip)).toContain('dates=20270509T200000%2F20270509T201500');
  });
});

import { readSnow, snowAdvice } from '../src/weather/snow';
describe('snow watch', () => {
  const j = (cm: number[]) => ({ daily: { time: cm.map((_, i) => `2027-01-${String(4 + i).padStart(2, '0')}`), snowfall_sum: cm, temperature_2m_min: cm.map(() => -2) } });
  it('finds snowy spells and suggests the day after', () => {
    // Mon 4 Jan … : snow Wed 6 and Thu 7
    const a = snowAdvice(readSnow(j([0, 0, 3, 4, 0, 0, 0, 0])));
    expect(a.spells).toEqual([{ from: '2027-01-06', to: '2027-01-07', cm: 7 }]);
    expect(a.best!.iso).toBe('2027-01-08');
  });
  it('waits two days after heavy snow, and skips weekends where they are busy', () => {
    const a = snowAdvice(readSnow(j([0, 0, 0, 20, 0, 0, 0, 0, 0])), true);
    // heavy snow Thu 7 → Sat 9 → moved to Mon 11
    expect(a.best!.iso).toBe('2027-01-11');
    expect(a.best!.moved).toBe(true);
  });
  it('says nothing when no snow is forecast', () => {
    expect(snowAdvice(readSnow(j([0, 0.4, 0, 0]))).best).toBeNull();
  });
});
