// Winter roads: where your own car is fine with chains, where to park and take a local jeep for the snowy last part,
// and where not to go by road in winter. From the owner's local knowledge (Dec 2026); jeep prices are estimates.

export type WinterKind = 'chains' | 'switch' | 'closed' | 'fly';
/** `before`: a stop the jeep part starts before, when the switch town isn't a stop itself (Athmuqam comes before Keran). */
export interface WinterRule { kind: WinterKind; at?: string; beyond?: string; note?: string; before?: string }

/** A local jeep with driver for a day in winter, PKR (estimate). */
export const WINTER_JEEP_DAY = 15000;

export const WINTER: Record<string, WinterRule> = {
  // Drive yourself with chains: the main road is kept open.
  murree: { kind: 'chains' }, hunza: { kind: 'chains' }, passu: { kind: 'chains' }, gilgit: { kind: 'chains' }, nagar: { kind: 'chains' },
  chitral: { kind: 'chains', note: 'The Lowari Tunnel is open all year; the Dir side can be icy.' },
  khaplu: { kind: 'chains' }, shigar: { kind: 'chains' }, rawalakot: { kind: 'chains' }, ziarat: { kind: 'chains' }, abbottabad: { kind: 'chains' }, muzaffarabad: { kind: 'chains' },
  // Drive to a town, then a local jeep for the snowy part.
  neelum: { kind: 'switch', at: 'Athmuqam', beyond: 'Sharda and Kel', before: 'Keran' },
  nathia: { kind: 'switch', at: 'Abbottabad', beyond: 'Nathia Gali, Ayubia and Dunga Gali', note: 'Coming from Murree, park there instead.' },
  kalam: { kind: 'switch', at: 'Bahrain', beyond: 'Kalam' },
  malam: { kind: 'switch', at: 'Mingora', beyond: 'the ski slopes at Malam Jabba' },
  shogran: { kind: 'switch', at: 'Kiwai', beyond: 'Shogran' },
  kalash: { kind: 'switch', at: 'Ayun', beyond: 'Bumburet and Rumbur' },
  naltar: { kind: 'switch', at: 'Nomal', beyond: 'Naltar' },
  hushe: { kind: 'switch', at: 'Khaplu', beyond: 'Hushe' },
  rama: { kind: 'switch', at: 'Astore', beyond: 'Rama' },
  phander: { kind: 'switch', at: 'Gupis', beyond: 'Phander' },
  yasin: { kind: 'switch', at: 'Gupis', beyond: 'Yasin' },
  ishkoman: { kind: 'switch', at: 'Gahkuch', beyond: 'Ishkoman' },
  bagh: { kind: 'switch', at: 'Bagh', beyond: 'Sudhan Gali' },
  kumrat: { kind: 'switch', at: 'Thal', beyond: 'the Kumrat forest', note: 'Often snowed in: check before you go.' },
  // Not by road in winter.
  fairy: { kind: 'closed', note: 'The jeep road from Raikot Bridge is usually closed in winter and the walk up is deep in snow.' },
  naran: { kind: 'closed', note: 'The road usually closes past Kaghan or Mahandri from December to April.' },
  skardu: { kind: 'fly', note: 'The road to Skardu is risky in winter. Fly from Islamabad instead.' }
};

/** Winter here: December to February, or any time snow is likely. */
export const isWinter = (month: number, snowLikely: boolean) => [12, 1, 2].includes(month) || snowLikely;
/** Who the switch is for: your own car or bike, a hired car, or a coaster. A hired 4x4 with a local driver goes on. */
export const DRIVES = new Set(['sedan', 'suv', 'bike', 'rentcar', 'coaster']);

export function winterRule(dest: string, month: number, vehicle: string, snowLikely = false): WinterRule | null {
  const r = WINTER[dest];
  if (!r || !isWinter(month, snowLikely)) return null;
  if ((r.kind === 'switch' || r.kind === 'chains') && !DRIVES.has(vehicle)) return null;
  return r;
}
