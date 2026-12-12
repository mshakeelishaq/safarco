// Businesses that signed up on /partners, and where visitors come from (Instagram, Google…) with the plans they made.
// Both come from supabase/partners.sql, which only lets admins read them.
import { useEffect, useMemo, useState } from 'react';
import { css } from '../../lib/css';
import { deleteBusinessSignup, listBusinessSignups, listSources, setBusinessStatus, type BusinessKind, type BusinessSignup, type BusinessStatus, type SourceRow } from '../../cloud';
import { areaOf, waLink } from '../../local';
import { H2, Tag, box, small, text } from './ui';

const KIND: Record<BusinessKind, string> = { hotel: 'Hotel or guest house', jeep: 'Jeep', car: 'Rent-a-car or driver', guide: 'Tour guide', porter: 'Porter', bus: 'Bus or coach', food: 'Restaurant or dhaba', other: 'Other' };
const STATUS: [BusinessStatus, string][] = [['new', 'New, not verified'], ['contacted', 'Contacted'], ['verified', 'Verified'], ['not_now', 'Not now']];
/** Kinds that travellers' plans can show today: hotels as stays, jeeps and cars as trusted drivers. */
export const PLAN_KINDS: BusinessKind[] = ['hotel', 'jeep', 'car'];
const day = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const setupMsg = (e: unknown, what: string) => /business_signups|visit_sources|relation|schema cache/i.test((e as Error)?.message || '')
  ? 'This section isn’t set up yet: paste app/supabase/partners.sql into Supabase → SQL Editor → New query → Run, then reload.' : `Couldn’t load ${what}: ${(e as Error)?.message || 'unknown error'}`;

export function BusinessTab({ onAddToPlans }: { onAddToPlans: (r: BusinessSignup) => void }) {
  const [rows, setRows] = useState<BusinessSignup[] | null>(null), [err, setErr] = useState(''), [show, setShow] = useState<BusinessStatus | 'all'>('all'), [q, setQ] = useState('');
  useEffect(() => { listBusinessSignups().then(setRows).catch(e => setErr(setupMsg(e, 'sign-ups'))); }, []);
  if (err) return <section style={box}><H2>Business sign-ups</H2><p style={css('color:var(--cor);font-weight:700;margin:0')}>{err}</p></section>;
  if (!rows) return <section style={box}><H2>Business sign-ups</H2><p style={css('color:var(--mute);margin:0')}>Loading…</p></section>;
  const status = async (r: BusinessSignup, s: BusinessStatus) => { await setBusinessStatus(r.id, s); setRows(rows.map(x => x.id === r.id ? { ...x, status: s } : x)); };
  const del = async (r: BusinessSignup) => { if (!confirm(`Delete ${r.business || r.name}'s sign-up for good?`)) return; await deleteBusinessSignup(r.id); setRows(rows.filter(x => x.id !== r.id)); };
  const list = rows.filter(r => (show === 'all' || r.status === show) && (!q || `${r.name} ${r.business} ${r.place} ${r.phone}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <section style={box}>
      <H2 sub="From the “List your business” form on the website (/partners). Every sign-up starts as new and not verified, and travellers never see it. Call or WhatsApp each one and check it. For a hotel, jeep or rent-a-car, Verify and add to plans copies it to Hotels and drivers: tap Save changes there and it shows on plans with the “Recommended by SafarCo” badge.">Business sign-ups</H2>
      <div style={css('display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px')}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, place or number…" style={{ ...text, flex: '1 1 220px', width: 'auto' }} />
        <select value={show} onChange={e => setShow(e.target.value as typeof show)} style={{ ...text, width: 'auto' }}>
          <option value="all">All ({rows.length})</option>
          {STATUS.map(([k, l]) => <option key={k} value={k}>{l} ({rows.filter(r => r.status === k).length})</option>)}
        </select>
      </div>
      {list.map(r => (
        <div key={r.id} style={css('padding:12px 0;border-bottom:1px solid var(--line)')}>
          <div style={css('display:flex;gap:8px;align-items:center;flex-wrap:wrap')}>
            <b style={css('font-size:15px')}>{r.business || r.name}</b><Tag>{KIND[r.kind] || r.kind}</Tag>
            <Tag tone={r.status === 'new' ? 'amb' : r.status === 'verified' ? 'g' : 'mute'}>{STATUS.find(s => s[0] === r.status)?.[1] || r.status}</Tag>
          </div>
          <div style={css('font-size:13px;color:var(--mute);margin-top:3px;line-height:1.5')}>{r.business ? `${r.name} · ` : ''}{r.place}{r.area ? ` (near ${areaOf(r.area)?.name || r.area})` : ''} · WhatsApp {r.phone}{r.phone2 ? ` · calls ${r.phone2}` : ''} · signed up {day(r.created_at)}</div>
          {r.note && <div style={css('font-size:14px;margin-top:4px;line-height:1.5;white-space:pre-wrap')}>{r.note}</div>}
          {/^https:\/\//.test(r.link) && <div style={css('font-size:13px;margin-top:4px;word-break:break-all')}>Photos: <a href={r.link} target="_blank" rel="noreferrer noopener">{r.link}</a> <span style={css('color:var(--mute)')}>(sent by the business, check it before you open it)</span></div>}
          <div style={css('display:flex;gap:6px;flex-wrap:wrap;margin-top:8px')}>
            <a href={waLink(r.phone)} target="_blank" rel="noreferrer" style={{ ...small, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}><i className="ph-fill ph-whatsapp-logo" />WhatsApp</a>
            <a href={`tel:${r.phone.replace(/[^0-9+]/g, '')}`} style={{ ...small, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}><i className="ph-fill ph-phone" />Call</a>
            {PLAN_KINDS.includes(r.kind) && <button onClick={() => status(r, 'verified').then(() => onAddToPlans(r)).catch(() => alert('Couldn’t save. Try again.'))} style={{ ...small, fontWeight: 800 }}><i className="ph-fill ph-seal-check" /> Verify and add to plans</button>}
            {STATUS.filter(([k]) => k !== r.status && !(k === 'verified' && PLAN_KINDS.includes(r.kind))).map(([k, l]) => <button key={k} onClick={() => status(r, k).catch(() => alert('Couldn’t save. Try again.'))} style={small}>Mark {l.split(',')[0].toLowerCase()}</button>)}
            <button onClick={() => del(r).catch(() => alert('Couldn’t delete. Try again.'))} style={small}><i className="ph-fill ph-trash" /></button>
          </div>
        </div>
      ))}
      {!list.length && <p style={css('color:var(--mute)')}>{rows.length ? 'No sign-ups match.' : 'No sign-ups yet. Share www.safarco.pk/partners with hotels and drivers you know.'}</p>}
    </section>
  );
}

const SHORTS = [['www.safarco.pk/ig', 'Instagram bio'], ['www.safarco.pk/ig/story', 'Story link sticker'], ['www.safarco.pk/ig/reel', 'Reel captions and comments'], ['www.safarco.pk/ig/dm', 'Replies to DMs'], ['www.safarco.pk/ig/plan', 'Straight to the planner'], ['www.safarco.pk/sk', 'SKTECH Studio’s Instagram bio']];

export function SourcesTab() {
  const [rows, setRows] = useState<SourceRow[] | null>(null), [err, setErr] = useState(''), [days, setDays] = useState(30);
  useEffect(() => { setRows(null); listSources(days).then(setRows).catch(e => setErr(setupMsg(e, 'visitor sources'))); }, [days]);
  const table = useMemo(() => {
    const m = new Map<string, { key: string; visits: number; plans: number }>();
    for (const r of rows || []) {
      const key = [r.source, r.medium, r.campaign].filter(Boolean).join(' · ');
      const x = m.get(key) || { key, visits: 0, plans: 0 };
      if (r.event === 'visit') x.visits++; else x.plans++;
      m.set(key, x);
    }
    return [...m.values()].sort((a, b) => b.visits + b.plans - (a.visits + a.plans));
  }, [rows]);
  const head = <H2 sub="Counted by SafarCo itself, with no personal details: where each visit came from, and each plan made. Visits typed in directly aren’t counted as visits, but their plans are (as “direct”).">Where visitors come from</H2>;
  if (err) return <section style={box}>{head}<p style={css('color:var(--cor);font-weight:700;margin:0')}>{err}</p></section>;
  const ig = table.filter(r => r.key.startsWith('instagram')), igV = ig.reduce((a, r) => a + r.visits, 0), igP = ig.reduce((a, r) => a + r.plans, 0), allP = table.reduce((a, r) => a + r.plans, 0);
  const cell = css('padding:8px 6px;border-bottom:1px solid var(--line);font-size:14px');
  return <>
    <section style={box}>
      {head}
      <div style={css('display:flex;gap:6px;margin-bottom:12px')}>{[7, 30, 90].map(d => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} style={{ ...small, ...(days === d ? { background: 'var(--cta)', color: 'var(--onCta)', border: 0 } : {}) }}>Last {d} days</button>)}</div>
      {!rows ? <p style={css('color:var(--mute);margin:0')}>Loading…</p> : <>
        <div style={css('display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-bottom:14px')}>
          {[[igV, 'Visits from Instagram'], [igP, 'Plans from Instagram visits'], [allP, 'Plans made in all']].map(([n, l]) => <div key={l} style={css('padding:12px;border-radius:14px;background:var(--fill)')}><div style={css('font-size:24px;font-weight:800')}>{n}</div><div style={css('font-size:12px;font-weight:700;color:var(--mute)')}>{l}</div></div>)}
        </div>
        {table.length ? <table style={css('width:100%;border-collapse:collapse')}>
          <thead><tr><th style={{ ...cell, textAlign: 'left' }}>Source · placement · campaign</th><th style={{ ...cell, textAlign: 'right' }}>Visits</th><th style={{ ...cell, textAlign: 'right' }}>Plans</th></tr></thead>
          <tbody>{table.map(r => <tr key={r.key}><td style={cell}>{r.key}</td><td style={{ ...cell, textAlign: 'right' }}>{r.visits}</td><td style={{ ...cell, textAlign: 'right' }}>{r.plans}</td></tr>)}</tbody>
        </table> : <p style={css('color:var(--mute);margin:0')}>Nothing counted yet in these days.</p>}
      </>}
    </section>
    <section style={box}>
      <H2 sub="Use these instead of the plain address, so each visit shows where it came from. Visits opened inside the Instagram app count as Instagram even without them.">Links to share</H2>
      {SHORTS.map(([l, w]) => <div key={l} style={css('display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--line);font-size:14px')}><b style={css('word-break:break-all')}>{l}</b><span style={css('color:var(--mute)')}>{w}</span></div>)}
      <p style={css('font-size:13px;color:var(--mute);margin:10px 0 0;line-height:1.5')}>Any page also works with tags, for example www.safarco.pk/destinations/hunza?utm_source=instagram&amp;utm_medium=reel&amp;utm_campaign=hunza-autumn.</p>
    </section>
  </>;
}
