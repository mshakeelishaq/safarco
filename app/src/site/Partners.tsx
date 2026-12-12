// "Coming to SafarCo" (local services we're adding) and /partners, where hotels, drivers and guides sign up early.
// Sign-ups go to the admin's Businesses section (supabase/partners.sql). Nothing here is bookable yet, and it says so.
import { useState } from 'react';
import { A, Footer, Header, usePage } from './Site';
import { cloudEnabled, sendBusinessSignup, type BusinessKind } from '../cloud';
import { IG_HANDLE, IG_MESSAGE } from '../contact';
import { AREAS } from '../local';

export const COMING: { icon: string; color: string; title: string; text: string }[] = [
  { icon: 'ph-bed', color: '#0B5F7C', title: 'Hotels and guest houses', text: 'Places to stay on your route, with what other travellers say about them.' },
  { icon: 'ph-jeep', color: '#9A5208', title: 'Jeeps and rent-a-cars', text: 'Local jeep drivers for the last stretch, and cars with or without a driver.' },
  { icon: 'ph-users-three', color: '#6B3FA0', title: 'Tour guides and porters', text: 'People who know the valleys and the treks, checked by SafarCo first.' },
  { icon: 'ph-bowl-food', color: '#C4005F', title: 'Food stops', text: 'Dhabas and restaurants along the road, with travellers’ reviews.' }
];

/** For the home page: the services that are coming, and a way in for businesses. */
export function ComingSoon() {
  return (
    <section className="sec sec-alt">
      <div className="site-wrap">
        <div className="row-head reveal">
          <div><div className="kicker">Coming soon</div><h2>Local services, on your plan</h2>
            <p className="sub">We’re adding trusted local businesses, starting in the north. They aren’t in SafarCo yet: for now, plans show price ranges and links to check prices. For buses, trains and flights, each plan links to the booking websites.</p></div>
          <A href="/partners" className="more">List your business <i className="ph-bold ph-arrow-right" /></A>
        </div>
        <div className="grid g3 coming">
          {COMING.map((c, k) => <div key={c.title} className="fcard reveal" style={{ transitionDelay: `${(k % 3) * 80}ms` }}>
            <span className="soon">Coming soon</span>
            <i className={`ic ph-fill ${c.icon}`} style={{ background: c.color }} /><h3>{c.title}</h3><p>{c.text}</p>
          </div>)}
          <div className="fcard reveal partner-card" style={{ transitionDelay: '160ms' }}>
            <i className="ic ph-fill ph-megaphone" style={{ background: '#FFC75F', color: '#2A1A00' }} />
            <h3>Run one of these?</h3>
            <p>Hotels, guest houses, jeep and car drivers, guides and porters can sign up early. It takes a minute.</p>
            <A href="/partners" className="btn btn-ink btn-sm" style={{ marginTop: 14 }}>List your business</A>
          </div>
        </div>
      </div>
    </section>
  );
}

const KINDS: [BusinessKind, string][] = [['hotel', 'Hotel or guest house'], ['jeep', 'Jeep service'], ['car', 'Rent-a-car or driver'], ['guide', 'Tour guide'], ['porter', 'Porter'], ['bus', 'Bus or coach service'], ['food', 'Restaurant or dhaba'], ['other', 'Something else']];

export function Partners() {
  usePage('List your business', 'Hotels, guest houses, jeep and car drivers, tour guides, porters and food stops in Pakistan: sign up early to be listed on SafarCo, the free trip planner.');
  const [f, setF] = useState({ name: '', business: '', kind: '' as BusinessKind | '', area: '', place: '', phone: '', phone2: '', link: '', note: '', agree: false, website: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle'), [err, setErr] = useState('');
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const numOk = (n: string) => /^[0-9+() -]{7,20}$/.test(n.trim()) && n.replace(/\D/g, '').length >= 7;
  const phoneOk = numOk(f.phone);
  const send = async () => {
    if (f.website) { setState('sent'); return; } // a robot filled the hidden box
    if (f.name.trim().length < 2) return setErr('Please add your name.');
    if (!f.kind) return setErr('Please choose what kind of business it is.');
    if (f.place.trim().length < 2) return setErr('Please add the town or village you work in.');
    if (!phoneOk) return setErr('Please add your WhatsApp number, for example 0300 1234567.');
    if (f.phone2.trim() && !numOk(f.phone2)) return setErr('Please check the second number, or leave it empty.');
    if (f.note.trim().length < 20) return setErr('Please tell travellers a little about your business (a sentence or two).');
    if (f.link.trim() && !/^https:\/\/\S+\.\S+/.test(f.link.trim())) return setErr('Please paste the full link to your photos, starting with https://, or leave it empty.');
    if (!f.agree) return setErr('Please tick the box so we can contact you.');
    setErr(''); setState('sending');
    try { await sendBusinessSignup({ name: f.name, business: f.business, kind: f.kind, area: f.area, place: f.place, phone: f.phone, phone2: f.phone2, link: f.link, note: f.note }); setState('sent'); } catch { setState('error'); }
  };
  const input = { font: 'inherit', fontSize: 16, color: 'var(--ink)', padding: '12px 14px', borderRadius: 14, border: '1px solid var(--line2)', background: 'var(--card)' } as const;
  return <>
    <Header />
    <section className="band"><div className="site-wrap">
      <div className="kicker">For businesses</div>
      <h1>List your business on SafarCo</h1>
      <p>SafarCo plans trips across Pakistan for families, friends and visitors from abroad. We’re starting to add local services to their plans. Sign up early and we’ll be in touch.</p>
    </div></section>
    <section style={{ paddingBottom: 60 }}><div className="site-wrap guide">
      <div className="panel" style={{ padding: 26 }}>
        {state === 'sent' ? <div className="note g"><i className="ph-fill ph-check-circle" style={{ fontSize: 20, flex: 'none' }} /><span>Thank you, {f.name.trim().split(' ')[0] || 'we have it'}. We’ll contact you on {f.phone.trim() || 'your number'} before anything about your business goes on SafarCo.</span></div>
          : <form onSubmit={e => { e.preventDefault(); send(); }} style={{ display: 'grid', gap: 16 }} noValidate>
            <label className="field">Your name<input value={f.name} onChange={e => set({ name: e.target.value })} autoComplete="name" maxLength={80} required /></label>
            <label className="field">Business name (if it has one)<input value={f.business} onChange={e => set({ business: e.target.value })} placeholder="e.g. Rakaposhi View Guest House" maxLength={120} /></label>
            <label className="field">What do you offer?
              <select value={f.kind} onChange={e => set({ kind: e.target.value as BusinessKind })} style={input} required>
                <option value="">Choose one</option>
                {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="field">Nearest SafarCo destination or town
              <select value={f.area} onChange={e => set({ area: e.target.value })} style={input}>
                <option value="">Somewhere else</option>
                {(['Destinations', 'Towns'] as const).map(g => <optgroup key={g} label={g}>{AREAS.filter(a => a.group === g).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="field">Your town or village<input value={f.place} onChange={e => set({ place: e.target.value })} placeholder="e.g. Karimabad, Hunza" maxLength={80} required /></label>
            <label className="field">WhatsApp number<input value={f.phone} onChange={e => set({ phone: e.target.value })} inputMode="tel" autoComplete="tel" placeholder="0300 1234567" maxLength={20} required /></label>
            <label className="field">Another number for calls (optional)<input value={f.phone2} onChange={e => set({ phone2: e.target.value })} inputMode="tel" placeholder="0300 7654321" maxLength={20} /></label>
            <label className="field">About your business<textarea value={f.note} onChange={e => set({ note: e.target.value })} placeholder="Rooms or vehicles, routes, languages, usual prices, what makes you good" maxLength={500} style={{ minHeight: 90 }} required /></label>
            <label className="field">Link to your photos (optional)<input value={f.link} onChange={e => set({ link: e.target.value })} inputMode="url" placeholder="Your Instagram, Facebook or Google Maps page" maxLength={200} /><span style={{ fontSize: 13, color: 'var(--mute)', fontWeight: 500 }}>We’ll also ask for 2 or 3 photos on WhatsApp.</span></label>
            {/* Hidden from people; robots fill it in. */}
            <label style={{ position: 'absolute', left: -9999, width: 1, height: 1, overflow: 'hidden' }} aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={e => set({ website: e.target.value })} /></label>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.5, color: 'var(--ink2)' }}>
              <input type="checkbox" checked={f.agree} onChange={e => set({ agree: e.target.checked })} style={{ width: 20, height: 20, marginTop: 2, flex: 'none' }} />
              <span>I run this business, and SafarCo may contact me on WhatsApp or by phone about listing it.</span>
            </label>
            {err && <div className="note amb"><span>{err}</span></div>}
            {state === 'error' && <div className="note cor"><span>Couldn’t send just now. Try again, or message us on Instagram.</span></div>}
            {!cloudEnabled && <div className="note amb"><span>The form isn’t connected yet. Please message us on Instagram.</span></div>}
            <div><button type="submit" className="btn btn-ink" disabled={state === 'sending' || !cloudEnabled}>{state === 'sending' ? 'Sending…' : 'Sign up my business'}</button></div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--mute)', lineHeight: 1.5 }}>There’s no charge to sign up. We only use these details to contact you about SafarCo. See our <a href="/privacy">privacy policy</a>.</p>
          </form>}
      </div>
      <aside>
        <div className="panel">
          <h3>What happens next</h3>
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6, color: 'var(--ink2)' }}>
            <li>We call or WhatsApp you to learn about your business.</li>
            <li>We check your business. Nothing goes on SafarCo before that.</li>
            <li>Once checked, you show on travellers’ plans that pass your area, marked “Recommended by SafarCo”, with a button to WhatsApp you. Hotels, jeeps and rent-a-cars come first.</li>
          </ol>
        </div>
        <div className="panel">
          <h3>Who we’re adding first</h3>
          <p style={{ margin: 0, lineHeight: 1.55, color: 'var(--ink2)' }}>Hotels and guest houses, then jeeps and rent-a-cars, in Hunza, Skardu, Naran, Swat and the other northern valleys. Guides, porters and food stops follow.</p>
        </div>
        <div className="panel">
          <h3>Questions?</h3>
          <a href={IG_MESSAGE} target="_blank" rel="noreferrer" className="btn btn-ghost" style={{ justifyContent: 'flex-start', width: '100%' }}><i className="ph-fill ph-instagram-logo" />@{IG_HANDLE}</a>
        </div>
      </aside>
    </div></section>
    <Footer />
  </>;
}
