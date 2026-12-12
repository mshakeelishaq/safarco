// Spam checks on the feedback and contact forms, and the private admin address.
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { feedbackText, isBot, noteSent, resetSpam, tooSoon } from '../src/spam';
import { ADMIN_PATH_SHA256, isAdminPath } from '../src/adminpath';

beforeEach(() => resetSpam());

describe('feedback spam checks', () => {
  it('asks for a minute between messages', () => {
    expect(tooSoon(60_000, 1_000_000)).toBe(false);
    noteSent(1_000_000);
    expect(tooSoon(60_000, 1_030_000)).toBe(true);
    expect(tooSoon(60_000, 1_061_000)).toBe(false);
  });
  it('spots a filled hidden box', () => {
    expect(isBot('')).toBe(false);
    expect(isBot('  ')).toBe(false);
    expect(isBot('http://spam.example')).toBe(true);
  });
  it('saves stars alone as a short note', () => {
    expect(feedbackText('  Great app ', 5)).toBe('Great app');
    expect(feedbackText('', 4)).toBe('Rated SafarCo 4 of 5');
    expect(feedbackText(' ', 0)).toBe('');
  });
});

describe('admin address', () => {
  it('is not /admin', async () => {
    expect(await isAdminPath('/admin')).toBe(false);
    expect(await isAdminPath('/')).toBe(false);
    expect(ADMIN_PATH_SHA256).not.toBe(createHash('sha256').update('/admin').digest('hex'));
    expect(ADMIN_PATH_SHA256).toMatch(/^[0-9a-f]{64}$/);
  });
});

import { cleanScores, partAverages, REVIEW_PARTS } from '../src/reviewParts';
describe('review questions', () => {
  it('has three quick questions for each kind of partner', () => {
    for (const k of ['hotel', 'driver', 'guide', 'porter', 'food'] as const) expect(REVIEW_PARTS[k]).toHaveLength(3);
  });
  it('keeps only whole stars for this kind', () => {
    expect(cleanScores('driver', { driving: 5, behaviour: 0, vehicle: 9, clean: 4 })).toEqual({ driving: 5 });
    expect(cleanScores('hotel', null)).toEqual({});
  });
  it('averages each question over the reviews that answered it', () => {
    const avg = partAverages('driver', [{ scores: { driving: 5, vehicle: 2 } }, { scores: { driving: 4 } }, { scores: null }]);
    expect(avg.map(p => [p.key, p.avg, p.count])).toEqual([['driving', 4.5, 2], ['vehicle', 2, 1]]);
  });
});
