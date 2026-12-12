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
