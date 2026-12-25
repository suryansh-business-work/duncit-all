import { describe, expect, it } from 'vitest';
import { sessionSpecSchema } from '../../src/sessions/spec.ts';

const VALID = {
  id: 'sess_001',
  meeting_url: 'https://meet.google.com/abc-defg-hij',
  display_name: 'Duncit Notetaker',
  max_minutes: 60,
  segment_seconds: 300,
  alone_minutes: 5,
};

const issues = (body: unknown): string[] => {
  const parsed = sessionSpecSchema.safeParse(body);
  return parsed.success ? [] : [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
};

describe('sessionSpecSchema', () => {
  it('accepts a request and fills the defaults', () => {
    expect(sessionSpecSchema.parse(VALID)).toEqual({
      ...VALID,
      admission_timeout_seconds: 600,
      consent_message: '',
      silence_minutes: 0,
      silence_warning_minutes: 1,
      silence_message: '',
    });
  });

  it('takes the meeting time and the waits counted from it', () => {
    const timed = { ...VALID, starts_at: '2026-12-25T15:30:00+05:30', wait_minutes: 15, silence_minutes: 15, silence_warning_minutes: 0, silence_message: 'Leaving soon' };
    expect(sessionSpecSchema.parse(timed)).toMatchObject(timed);
  });

  it.each([
    ['starts_at', 'tomorrow'],
    ['wait_minutes', 0],
    ['wait_minutes', 61],
    ['silence_minutes', 121],
    ['silence_minutes', -1],
    ['silence_warning_minutes', 11],
    ['silence_message', 'x'.repeat(501)],
  ])('refuses %s = %s', (field, value) => {
    expect(issues({ ...VALID, [field]: value })).toEqual([field]);
  });

  it('accepts the limits and a link with a query string', () => {
    const body = {
      ...VALID,
      id: 'a'.repeat(64),
      meeting_url: 'https://meet.google.com/abc-defg-hij?authuser=0',
      display_name: 'x'.repeat(60),
      max_minutes: 240,
      segment_seconds: 60,
      alone_minutes: 60,
      admission_timeout_seconds: 1800,
      consent_message: 'm'.repeat(500),
    };
    expect(issues(body)).toEqual([]);
    expect(issues({ ...body, id: 'Ab-1_x', max_minutes: 5, segment_seconds: 900, alone_minutes: 1, admission_timeout_seconds: 60 })).toEqual([]);
  });

  it.each([
    ['https://meet.google.com/abc-defg-hi'],
    ['http://meet.google.com/abc-defg-hij'],
    ['https://meet.google.com.evil.example/abc-defg-hij'],
    ['https://meet.google.com/ABC-DEFG-HIJ'],
    ['https://meet.google.com/abc-defg-hij/extra'],
    ['https://meet.google.com/lookup/abcdef'],
    ['https://zoom.us/j/123456789'],
    ['javascript:alert(1)'],
  ])('refuses %s as a meeting link', (meeting_url) => {
    expect(issues({ ...VALID, meeting_url })).toEqual(['meeting_url']);
  });

  it.each([
    ['id', 'short'],
    ['id', 'has space here'],
    ['id', 'a'.repeat(65)],
    ['display_name', ''],
    ['display_name', '   '],
    ['display_name', 'x'.repeat(61)],
    ['display_name', 'bell\u0007name'],
    ['max_minutes', 4],
    ['max_minutes', 241],
    ['max_minutes', 30.5],
    ['segment_seconds', 59],
    ['segment_seconds', 901],
    ['alone_minutes', 0],
    ['alone_minutes', 61],
    ['admission_timeout_seconds', 59],
    ['admission_timeout_seconds', 1801],
    ['consent_message', 'm'.repeat(501)],
  ])('refuses %s = %j', (field, value) => {
    expect(issues({ ...VALID, [field]: value })).toEqual([field]);
  });

  it('requires every field without a default', () => {
    expect(issues({}).sort()).toEqual(['alone_minutes', 'display_name', 'id', 'max_minutes', 'meeting_url', 'segment_seconds']);
  });
});
