// The quick star questions in a review, for each kind of partner (like a ride app asks about the driver).
// Each is optional; the overall stars are what count for the average. Keys are saved in reviews.scores.
import type { ReviewKind } from './cloud';

export interface ReviewPart { key: string; label: string }
export const REVIEW_PARTS: Record<ReviewKind, ReviewPart[]> = {
  driver: [{ key: 'driving', label: 'Driving and safety' }, { key: 'behaviour', label: 'Behaviour' }, { key: 'vehicle', label: 'Vehicle condition' }],
  hotel: [{ key: 'clean', label: 'Cleanliness' }, { key: 'staff', label: 'Staff' }, { key: 'value', label: 'Value for money' }],
  food: [{ key: 'taste', label: 'Taste' }, { key: 'hygiene', label: 'Hygiene' }, { key: 'value', label: 'Value for money' }],
  guide: [{ key: 'knowledge', label: 'Knowledge' }, { key: 'behaviour', label: 'Behaviour' }, { key: 'time', label: 'Punctuality' }],
  porter: [{ key: 'help', label: 'Helpfulness' }, { key: 'behaviour', label: 'Behaviour' }, { key: 'time', label: 'Punctuality' }],
};

export type Scores = Record<string, number>;
/** Keeps only this kind's questions, with whole stars from 1 to 5. */
export function cleanScores(kind: ReviewKind, scores: Scores | null | undefined): Scores {
  const out: Scores = {};
  for (const p of REVIEW_PARTS[kind] || []) { const v = Math.round(Number(scores?.[p.key])); if (v >= 1 && v <= 5) out[p.key] = v; }
  return out;
}
/** Average stars for each question, from the reviews that answered it. */
export function partAverages(kind: ReviewKind, list: { scores?: Scores | null }[]): { key: string; label: string; avg: number; count: number }[] {
  return (REVIEW_PARTS[kind] || []).map(p => {
    const v = list.map(r => Number(r.scores?.[p.key])).filter(n => n >= 1 && n <= 5);
    return { ...p, avg: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : 0, count: v.length };
  }).filter(p => p.count > 0);
}
