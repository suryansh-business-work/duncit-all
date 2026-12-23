import { describe, expect, it } from 'vitest';
import { clockOf, durationText, exportFileOf, isInCall, meetingActions, shouldPoll } from '../src/meeting';
import { detail } from './fixtures';

describe('meetingActions', () => {
  it('offers review and save to CRM for a CRM meeting about a lead, with export, regenerate and delete', () => {
    expect(meetingActions(detail())).toEqual({
      stop: false,
      cancel: false,
      joinNow: false,
      retry: false,
      regenerate: true,
      exportable: true,
      review: 'crm',
      remove: true,
    });
  });

  it('offers a plain review for a meeting about no lead', () => {
    expect(meetingActions(detail({ link: null })).review).toBe('plain');
    expect(meetingActions(detail({ link: { kind: 'ONBOARDING_MEETING', entity_type: '', entity_id: 'x', label: 'x' } })).review).toBe('plain');
  });

  it('offers no review once reviewed, or before the notes are ready', () => {
    expect(meetingActions(detail({ reviewed_at: '2026-12-22T10:00:00.000Z' })).review).toBeNull();
    expect(meetingActions(detail({ notes_status: 'GENERATING' })).review).toBeNull();
  });

  it('lets a scheduled meeting join now or be cancelled, and a queued one only be cancelled', () => {
    const scheduled = meetingActions(detail({ status: 'SCHEDULED', notes: null, notes_status: 'NONE', transcript_ready: false }));
    expect(scheduled).toMatchObject({ joinNow: true, cancel: true, stop: false, exportable: false, regenerate: false, remove: true });
    expect(meetingActions(detail({ status: 'QUEUED' }))).toMatchObject({ joinNow: false, cancel: true });
  });

  it.each(['JOINING', 'WAITING_ADMISSION', 'RECORDING'] as const)('stops, and never deletes, a meeting that is %s', (status) => {
    expect(meetingActions(detail({ status }))).toMatchObject({ stop: true, remove: false, cancel: false });
    expect(isInCall(status)).toBe(true);
  });

  it('keeps a meeting being transcribed, and retries a failed join or failed notes', () => {
    expect(meetingActions(detail({ status: 'PROCESSING' })).remove).toBe(false);
    expect(meetingActions(detail({ status: 'FAILED' })).retry).toBe(true);
    expect(meetingActions(detail({ notes_status: 'FAILED' })).retry).toBe(true);
    expect(isInCall('COMPLETED')).toBe(false);
  });

  it('does not regenerate notes already being written, nor without a transcript', () => {
    expect(meetingActions(detail({ notes_status: 'GENERATING' })).regenerate).toBe(false);
    expect(meetingActions(detail({ transcript_ready: false })).regenerate).toBe(false);
    expect(meetingActions(detail({ transcript_ready: false, notes: null })).exportable).toBe(false);
    expect(meetingActions(detail({ transcript_ready: false })).exportable).toBe(true);
  });
});

describe('shouldPoll', () => {
  it('asks again while the bot is busy or the notes are being written, not once it is all done', () => {
    expect(shouldPoll({ status: 'RECORDING', notes_status: 'NONE' })).toBe(true);
    expect(shouldPoll({ status: 'PROCESSING', notes_status: 'NONE' })).toBe(true);
    expect(shouldPoll({ status: 'COMPLETED', notes_status: 'GENERATING' })).toBe(true);
    expect(shouldPoll({ status: 'COMPLETED', notes_status: 'READY' })).toBe(false);
    expect(shouldPoll({ status: 'SCHEDULED', notes_status: 'NONE' })).toBe(false);
  });
});

describe('clockOf', () => {
  it('reads m:ss under an hour and h:mm:ss past it', () => {
    expect(clockOf(0)).toBe('0:00');
    expect(clockOf(65_400)).toBe('1:05');
    expect(clockOf(3_599_999)).toBe('59:59');
    expect(clockOf(3_723_000)).toBe('1:02:03');
  });

  it('reads a negative start as the beginning', () => {
    expect(clockOf(-500)).toBe('0:00');
  });
});

describe('durationText', () => {
  it('reads seconds recorded in words, and nothing when nothing was recorded', () => {
    expect(durationText(1830)).toBe('31m');
    expect(durationText(40)).toBe('40s');
    expect(durationText(0)).toBeNull();
    expect(durationText(null)).toBeNull();
  });
});

describe('exportFileOf', () => {
  it('names the file by the meeting, with the format’s extension and type', () => {
    expect(exportFileOf('m1', 'MARKDOWN')).toEqual({ filename: 'notetaker-m1.md', mime: 'text/markdown' });
    expect(exportFileOf('m1', 'TEXT')).toEqual({ filename: 'notetaker-m1.txt', mime: 'text/plain' });
  });
});
