// The week's weather at a winter place: sun, cloud, rain or snow, the high and low, and how much falls.
// ECMWF (the European model) through Open-Meteo, with the default model as a fallback.
// Snow is worked out from each hour's precipitation and the temperature at the place's own height:
// the model's own snowfall uses the height of a 25 km grid square, which in a valley like Neelum is far above the village.
// Forecasts hold about a week (best 3 to 5 days), so only 7 days are shown.
import { LIVE, liveFetch } from '../engine/live';
import { isoOff } from '../engine/format';

/** Places this high get snow in winter (Murree, Malam Jabba, Naran and above). */
export const SNOW_FT = 5000;
/** November to March. */
export const snowSeason = (iso: string) => [11, 12, 1, 2, 3].includes(+iso.slice(5, 7));
/** Murree and the Galiyat fill up at weekends, and snow brings traffic jams. */
export const BUSY_WEEKENDS = new Set(['murree', 'nathia', 'malam']);

const base = (lat: number, lon: number, ft: number) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&elevation=${Math.round(ft * 0.3048)}&hourly=temperature_2m,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=7&timezone=Asia%2FKarachi`;
/** ECMWF first; `fallback` is the default model, used if ECMWF doesn't answer. */
export const snowUrl = (lat: number, lon: number, ft: number) => base(lat, lon, ft) + '&models=ecmwf_ifs025';
export const fallbackUrl = (url: string) => url.replace('&models=ecmwf_ifs025', '');
export const fetchSnow = (url: string) => liveFetch('rw', url, url, j => j).then(r => { if (r.status === 'error') liveFetch('rw', fallbackUrl(url), fallbackUrl(url), j => j); });
/** The answer to show: ECMWF's, or the fallback's once ECMWF has failed. */
export function snowData(url: string): { status: 'loading' | 'ok' | 'error'; data?: any; model: string } {
  const a = LIVE.rw[url];
  if (!a || a.status === 'loading') return { status: 'loading', model: '' };
  if (a.status === 'ok') return { status: 'ok', data: a.data, model: 'ECMWF' };
  const b = LIVE.rw[fallbackUrl(url)];
  return !b || b.status === 'loading' ? { status: 'loading', model: '' } : b.status === 'ok' ? { status: 'ok', data: b.data, model: 'Open-Meteo' } : { status: 'error', model: '' };
}

export interface WxDay { iso: string; hi: number | null; lo: number | null; code: number | null; snow: number; rain: number; kind: 'snow' | 'rain' | 'sun' | 'part' | 'cloud' | 'fog' }
/** Kept for the advice: the day and its snow. */
export interface SnowDay { iso: string; cm: number; lo: number | null }
export interface Spell { from: string; to: string; cm: number }

/** Snow (cm) and rain (mm) from one hour's precipitation (mm of water) at this temperature: 1 mm of water is about 1 cm of fresh snow. */
export const split = (mm: number, temp: number) => temp <= 0.5 ? { snow: mm, rain: 0 } : temp < 2 ? { snow: mm / 2, rain: mm / 2 } : { snow: 0, rain: mm };

export function readWeek(j: any): WxDay[] {
  const d = j?.daily, h = j?.hourly; if (!d?.time) return [];
  const byDay = new Map<string, { snow: number; rain: number }>();
  (h?.time || []).forEach((t: string, i: number) => {
    const mm = h.precipitation?.[i] || 0, temp = h.temperature_2m?.[i]; if (!mm || temp == null) return;
    const x = byDay.get(t.slice(0, 10)) || { snow: 0, rain: 0 }, y = split(mm, temp); x.snow += y.snow; x.rain += y.rain; byDay.set(t.slice(0, 10), x);
  });
  return d.time.map((iso: string, i: number) => {
    const x = byDay.get(iso) || { snow: 0, rain: 0 }, code = d.weather_code?.[i] ?? null;
    const snow = Math.round(x.snow * 10) / 10, rain = Math.round(x.rain * 10) / 10;
    const kind: WxDay['kind'] = snow >= 1 ? 'snow' : rain >= 1 ? 'rain' : code == null ? 'cloud' : code <= 1 ? 'sun' : code === 2 ? 'part' : code === 45 || code === 48 ? 'fog' : 'cloud';
    return { iso, hi: d.temperature_2m_max?.[i] ?? null, lo: d.temperature_2m_min?.[i] ?? null, code, snow, rain, kind };
  });
}
export const readSnow = (j: any): SnowDay[] => readWeek(j).map(d => ({ iso: d.iso, cm: d.snow, lo: d.lo }));

/** Snowy spells (days with 1 cm or more, back to back), and the day to arrive: the day after the first spell, two days after heavy snow, on a weekday where weekends are busy. */
export function snowAdvice(days: SnowDay[], busyWeekends = false) {
  const spells: Spell[] = [];
  for (const d of days) {
    if (d.cm < 1) continue;
    const last = spells[spells.length - 1];
    if (last && isoOff(last.to, 1) === d.iso) { last.to = d.iso; last.cm += d.cm; } else spells.push({ from: d.iso, to: d.iso, cm: d.cm });
  }
  spells.forEach(x => { x.cm = Math.round(x.cm); });
  if (!spells.length) return { spells, best: null };
  const first = spells[0], heavy = first.cm >= 15;
  let go = isoOff(first.to, heavy ? 2 : 1), moved = false;
  if (busyWeekends) while ([0, 6].includes(new Date(go + 'T00:00').getDay())) { go = isoOff(go, 1); moved = true; }
  // Arriving into the next spell isn't the point: say so rather than pretend it's clear.
  const intoNext = spells.slice(1).some(x => go >= x.from && go <= x.to);
  return { spells, best: { iso: go, heavy, moved, intoNext, after: first } };
}
