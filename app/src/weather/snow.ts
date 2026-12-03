// Snow watch: when snow is expected at a winter place in the next 7 days, and the day to go.
// Open-Meteo's daily snowfall at the place's real height. Snow forecasts hold about a week (best 3 to 5 days);
// days 8 to 16 were too often wrong in mountain valleys, so they aren't shown.
import { liveFetch } from '../engine/live';
import { isoOff } from '../engine/format';

/** Places this high get snow in winter (Murree, Malam Jabba, Naran and above). */
export const SNOW_FT = 5000;
/** November to March. */
export const snowSeason = (iso: string) => [11, 12, 1, 2, 3].includes(+iso.slice(5, 7));
/** Murree and the Galiyat fill up at weekends, and snow brings traffic jams. */
export const BUSY_WEEKENDS = new Set(['murree', 'nathia', 'malam']);

export const snowUrl = (lat: number, lon: number, ft: number) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&elevation=${Math.round(ft * 0.3048)}&daily=snowfall_sum,temperature_2m_min&forecast_days=7&timezone=Asia%2FKarachi`;
export const fetchSnow = (url: string) => liveFetch('rw', url, url, j => j);

export interface SnowDay { iso: string; cm: number; lo: number | null }
export interface Spell { from: string; to: string; cm: number }

export function readSnow(j: any): SnowDay[] {
  const d = j?.daily; if (!d?.time) return [];
  return d.time.map((iso: string, i: number) => ({ iso, cm: Math.round((d.snowfall_sum?.[i] || 0) * 10) / 10, lo: d.temperature_2m_min?.[i] ?? null }));
}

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
