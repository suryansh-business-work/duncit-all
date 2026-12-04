/**
 * Club Admin › Hosts › one host: the engagement status a club admin files a
 * host under, and the note on how reaching out went.
 */
import { describe, expect, it } from 'vitest';

import {
  engagementOptions,
  HOST_ENGAGEMENT_NOTE_MAX,
  hostEngagementValuesOf,
  makeHostEngagementSchema,
  toSetClubHostEngagementVariables,
} from '../src/schemas';

/** Hands back the key, so a message failure names the key that was wrong. */
const t = (key: string) => key;
const schema = makeHostEngagementSchema(t);

const messages = (values: unknown) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('makeHostEngagementSchema', () => {
  it('accepts a status with no note', () => {
    expect(schema.parse({ status_key: 'CONTACTED', note: '' })).toEqual({ status_key: 'CONTACTED', note: '' });
  });

  it('trims the note it keeps', () => {
    expect(schema.parse({ status_key: 'CONTACTED', note: '  Busy with exams  ' }).note).toBe('Busy with exams');
  });

  it('refuses a missing status with the status sentence', () => {
    expect(messages({ status_key: '', note: '' })).toEqual(['status_key: clubAdmin.hosts.statusRequired']);
  });

  it('takes a note of exactly the server limit, counted after trimming', () => {
    const note = `  ${'a'.repeat(HOST_ENGAGEMENT_NOTE_MAX)}  `;
    expect(messages({ status_key: 'CONTACTED', note })).toEqual([]);
  });

  it('refuses a note one character past the server limit', () => {
    expect(messages({ status_key: 'CONTACTED', note: 'a'.repeat(HOST_ENGAGEMENT_NOTE_MAX + 1) })).toEqual([
      'note: clubAdmin.hosts.noteTooLong',
    ]);
  });

  it('matches the server limit of 1000 characters', () => {
    expect(HOST_ENGAGEMENT_NOTE_MAX).toBe(1000);
  });
});

describe('engagementOptions', () => {
  const statuses = [
    { key: 'NEW', label: 'New', is_active: true },
    { key: 'OLD', label: 'Old', is_active: false },
    { key: 'CONTACTED', label: 'Contacted', is_active: true },
  ];

  it('offers only the active statuses, in their order', () => {
    expect(engagementOptions(statuses, 'NEW').map((status) => status.key)).toEqual(['NEW', 'CONTACTED']);
  });

  it('keeps the host’s current status even after it was switched off', () => {
    expect(engagementOptions(statuses, 'OLD').map((status) => status.key)).toEqual(['NEW', 'OLD', 'CONTACTED']);
  });

  it('offers nothing when no status is configured', () => {
    expect(engagementOptions([], '')).toEqual([]);
  });
});

describe('hostEngagementValuesOf', () => {
  it('opens the form on what the host is filed under', () => {
    expect(hostEngagementValuesOf({ engagement_status_key: 'CONTACTED', engagement_note: 'Called' })).toEqual({
      status_key: 'CONTACTED',
      note: 'Called',
    });
  });

  it('opens a blank form for a host not loaded yet or never filed', () => {
    expect(hostEngagementValuesOf(null)).toEqual({ status_key: '', note: '' });
    expect(hostEngagementValuesOf({ engagement_status_key: null, engagement_note: null })).toEqual({
      status_key: '',
      note: '',
    });
  });
});

describe('toSetClubHostEngagementVariables', () => {
  it('sends the club, the host, the status and the note', () => {
    expect(toSetClubHostEngagementVariables('c1', 'u1', { status_key: 'CONTACTED', note: 'Called' })).toEqual({
      club_id: 'c1',
      host_user_id: 'u1',
      status_key: 'CONTACTED',
      note: 'Called',
    });
  });

  it('sends an empty note as no note', () => {
    expect(toSetClubHostEngagementVariables('c1', 'u1', { status_key: 'CONTACTED', note: '' }).note).toBeNull();
  });
});
