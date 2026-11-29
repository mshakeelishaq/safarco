// The "About" box: only a Wikivoyage or Wikipedia page that is really about the place.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIVE, wikiFetch } from '../src/engine/live';
import { DST } from '../src/engine/places';

const answer = (pages: { title: string; extract: string }[]) => ({ query: { pages: Object.fromEntries(pages.map((p, i) => [String(i + 1), { ...p, index: i + 1, fullurl: 'https://example.org/' + p.title }])) } });
const RAMESWARAM = { title: 'Rameswaram', extract: 'Rameswaram is a town on Pamban Island, in Southern Indian state of Tamil Nadu. It is known for Ramanathaswamy Temple and for Dr A. P. J. Abdul Kalam.' };
const KALAM = { title: 'Kalam', extract: 'Kalam is a valley in the upper reaches of Swat District, Khyber Pakhtunkhwa, Pakistan, known for its forests, lakes and waterfalls.' };

afterEach(() => { vi.unstubAllGlobals(); delete LIVE.wiki.kalam; });

describe('the About box', () => {
  it('refuses a search result about somewhere else', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => answer([RAMESWARAM]) })));
    const r = await wikiFetch(DST('kalam'));
    expect(r.status).toBe('ok');
    expect(r.status === 'ok' && r.data).toBeNull();
  });
  it('takes the page about the place, even when another comes first', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => answer([RAMESWARAM, KALAM]) })));
    const r = await wikiFetch(DST('kalam'));
    expect(r.status === 'ok' && r.data?.title).toBe('Kalam');
  });
});
