// Contact: a message form (goes to the admin's Feedback), Instagram, and email if set.
import { useState } from 'react';
import { A, Footer, Header, usePage } from './Site';
import { cloudEnabled, sendFeedback } from '../cloud';
import { CONTACT_EMAIL, IG_HANDLE, IG_MESSAGE } from '../contact';
import { HONEYPOT_STYLE, isBot, noteSent, tooSoon } from '../spam';

const EMAIL = CONTACT_EMAIL;

export function Contact() {
  usePage('Contact', 'Get in touch with SafarCo: questions, corrections to a guide, partnerships with hotels and drivers, or feedback.');
  const [msg, setMsg] = useState(''), [from, setFrom] = useState(''), [stars, setStars] = useState(0), [trap, setTrap] = useState(''), [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error' | 'wait'>('idle');
  const send = async () => {
    if (msg.trim().length < 5) return;
    if (isBot(trap)) { setState('sent'); return; }
    if (tooSoon()) { setState('wait'); return; }
    setState('sending');
    try { await sendFeedback(msg.trim(), from.trim(), '/contact', stars || null); noteSent(); setState('sent'); setMsg(''); setStars(0); } catch { setState('error'); }
  };
  return <>
    <Header />
    <section className="band"><div className="site-wrap">
      <div className="kicker">Contact</div>
      <h1>Get in touch</h1>
      <p>Questions, a correction to a guide, a hotel or driver you’d like to recommend, or a partnership: we read every message.</p>
    </div></section>
    <section style={{ paddingBottom: 60 }}><div className="site-wrap guide">
      <div className="panel" style={{ padding: 26 }}>
        {state === 'sent' ? <div className="note g"><i className="ph-fill ph-check-circle" style={{ fontSize: 20 }} /><span>Thank you. Your message reached us{from ? ', and we’ll reply to you there' : ''}.</span></div> : <form onSubmit={e => { e.preventDefault(); send(); }} style={{ display: 'grid', gap: 16 }}>
          <div className="field">How do you like SafarCo? (optional)
            <div role="radiogroup" aria-label="Stars" style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              {[1, 2, 3, 4, 5].map(i => <button key={i} type="button" role="radio" aria-checked={stars === i} aria-label={i > 1 ? `${i} stars` : '1 star'} onClick={() => setStars(stars === i ? 0 : i)}
                style={{ width: 44, height: 44, borderRadius: 12, border: '1px solid var(--line2, #d9d4c7)', background: 'transparent', fontSize: 22, cursor: 'pointer', color: i <= stars ? '#F2A007' : '#c9c3b5' }}><i className={`${i <= stars ? 'ph-fill' : 'ph-bold'} ph-star`} /></button>)}
            </div>
          </div>
          <label className="field">Your message<textarea value={msg} onChange={e => setMsg(e.target.value)} placeholder="How can we help?" required minLength={5} /></label>
          <label className="field">Email or WhatsApp, if you’d like a reply<input value={from} onChange={e => setFrom(e.target.value)} placeholder="you@example.com or 0300 1234567" /></label>
          <div aria-hidden="true" style={HONEYPOT_STYLE}><label>Website<input tabIndex={-1} autoComplete="off" name="website" value={trap} onChange={e => setTrap(e.target.value)} /></label></div>
          {state === 'wait' && <div className="note amb"><span>Please wait a minute before sending another message.</span></div>}
          {state === 'error' && <div className="note cor"><span>Couldn’t send just now. Try again, or message us on Instagram.</span></div>}
          {!cloudEnabled && <div className="note amb"><span>The form isn’t connected yet. Please message us on Instagram.</span></div>}
          <div><button type="submit" className="btn btn-ink" disabled={state === 'sending' || !cloudEnabled}>{state === 'sending' ? 'Sending…' : 'Send message'}</button></div>
        </form>}
      </div>
      <aside>
        <div className="panel">
          <h3>Other ways</h3>
          <div style={{ display: 'grid', gap: 12 }}>
            <a href={IG_MESSAGE} target="_blank" rel="noreferrer" className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}><i className="ph-fill ph-instagram-logo" />@{IG_HANDLE}</a>
            {EMAIL && <a href={`mailto:${EMAIL}`} className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}><i className="ph-fill ph-at" />{EMAIL}</a>}
          </div>
        </div>
        <div className="panel">
          <h3>Hotels and drivers</h3>
          <p style={{ margin: '0 0 14px', lineHeight: 1.55, color: 'var(--ink2)' }}>Run a guest house, drive a jeep in the north, or guide treks? Sign up early to be listed on SafarCo.</p>
          <A href="/partners" className="btn btn-ink btn-sm">List your business</A>
        </div>
      </aside>
    </div></section>
    <Footer />
  </>;
}
