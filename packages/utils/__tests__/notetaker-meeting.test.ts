import { describe, expect, it } from 'vitest';
import {
  isNotetakerInCall,
  notetakerClockOf,
  notetakerDeliveryActions,
  notetakerExportFileOf,
  notetakerMeetingActions,
  shouldPollNotetakerDeliveries,
  shouldPollNotetakerMeeting,
  type NotetakerMeetingFacts,
} from '../src/notetaker-meeting';

/** A finished meeting about a CRM lead, notes ready and not yet reviewed. */
const meeting = (over: Partial<NotetakerMeetingFacts> = {}): NotetakerMeetingFacts => ({
  status: 'COMPLETED',
  notes_status: 'READY',
  transcript_ready: true,
  reviewed_at: null,
  notes: { summary: 'Agreed on a trial pod' },
  link: { kind: 'CRM_LEAD' },
  ...over,
});

describe('notetakerMeetingActions', () => {
  it('offers review and save to the CRM for a meeting about a lead, with export, regenerate and delete', () => {
    expect(notetakerMeetingActions(meeting())).toEqual({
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

  it('offers a plain review when the meeting is about no lead', () => {
    expect(notetakerMeetingActions(meeting({ link: null })).review).toBe('plain');
    expect(notetakerMeetingActions(meeting({ link: undefined })).review).toBe('plain');
    expect(notetakerMeetingActions(meeting({ link: { kind: 'ONBOARDING_MEETING' } })).review).toBe('plain');
  });

  it('offers no review once reviewed, or before the notes are ready', () => {
    expect(notetakerMeetingActions(meeting({ reviewed_at: '2026-12-22T10:00:00.000Z' })).review).toBeNull();
    expect(notetakerMeetingActions(meeting({ notes_status: 'GENERATING' })).review).toBeNull();
    expect(notetakerMeetingActions(meeting({ notes_status: 'NONE' })).review).toBeNull();
  });

  it('lets a scheduled meeting join now or be cancelled, and a queued one only be cancelled', () => {
    const scheduled = notetakerMeetingActions(meeting({ status: 'SCHEDULED', notes: null, notes_status: 'NONE', transcript_ready: false }));
    expect(scheduled).toMatchObject({ joinNow: true, cancel: true, stop: false, exportable: false, regenerate: false, remove: true });
    expect(notetakerMeetingActions(meeting({ status: 'QUEUED' }))).toMatchObject({ joinNow: false, cancel: true });
  });

  it.each(['JOINING', 'WAITING_ADMISSION', 'RECORDING'] as const)('stops, and never deletes, a meeting that is %s', (status) => {
    expect(notetakerMeetingActions(meeting({ status }))).toMatchObject({ stop: true, remove: false, cancel: false });
    expect(isNotetakerInCall(status)).toBe(true);
  });

  it('keeps a meeting being transcribed, and retries a failed join or failed notes only', () => {
    expect(notetakerMeetingActions(meeting({ status: 'PROCESSING' }))).toMatchObject({ remove: false, stop: false, regenerate: false });
    expect(notetakerMeetingActions(meeting({ status: 'FAILED' })).retry).toBe(true);
    expect(notetakerMeetingActions(meeting({ notes_status: 'FAILED' })).retry).toBe(true);
    expect(notetakerMeetingActions(meeting()).retry).toBe(false);
    expect(isNotetakerInCall('COMPLETED')).toBe(false);
    expect(isNotetakerInCall('PROCESSING')).toBe(false);
  });

  it('does not regenerate notes already being written, nor without a transcript; exports a transcript or notes', () => {
    expect(notetakerMeetingActions(meeting({ notes_status: 'GENERATING' })).regenerate).toBe(false);
    expect(notetakerMeetingActions(meeting({ transcript_ready: false })).regenerate).toBe(false);
    expect(notetakerMeetingActions(meeting({ transcript_ready: false })).exportable).toBe(true);
    expect(notetakerMeetingActions(meeting({ notes: null })).exportable).toBe(true);
    expect(notetakerMeetingActions(meeting({ transcript_ready: false, notes: null })).exportable).toBe(false);
    expect(notetakerMeetingActions(meeting({ transcript_ready: false, notes: undefined })).exportable).toBe(false);
  });
});

describe('shouldPollNotetakerMeeting', () => {
  it('asks again while the bot is busy or the notes are being written, not once it is all done', () => {
    expect(shouldPollNotetakerMeeting({ status: 'RECORDING', notes_status: 'NONE' })).toBe(true);
    expect(shouldPollNotetakerMeeting({ status: 'WAITING_ADMISSION', notes_status: 'NONE' })).toBe(true);
    expect(shouldPollNotetakerMeeting({ status: 'PROCESSING', notes_status: 'NONE' })).toBe(true);
    expect(shouldPollNotetakerMeeting({ status: 'COMPLETED', notes_status: 'GENERATING' })).toBe(true);
    expect(shouldPollNotetakerMeeting({ status: 'COMPLETED', notes_status: 'READY' })).toBe(false);
    expect(shouldPollNotetakerMeeting({ status: 'SCHEDULED', notes_status: 'NONE' })).toBe(false);
  });
});

describe('notetakerClockOf', () => {
  it('reads m:ss under an hour and h:mm:ss past it', () => {
    expect(notetakerClockOf(0)).toBe('0:00');
    expect(notetakerClockOf(65_400)).toBe('1:05');
    expect(notetakerClockOf(3_599_999)).toBe('59:59');
    expect(notetakerClockOf(3_723_000)).toBe('1:02:03');
  });

  it('reads a negative start as the beginning', () => {
    expect(notetakerClockOf(-500)).toBe('0:00');
  });
});

describe('notetakerExportFileOf', () => {
  it('names the file by the meeting, with the format’s extension and type', () => {
    expect(notetakerExportFileOf('m1', 'MARKDOWN')).toEqual({ filename: 'notetaker-m1.md', mime: 'text/markdown' });
    expect(notetakerExportFileOf('m1', 'TEXT')).toEqual({ filename: 'notetaker-m1.txt', mime: 'text/plain' });
  });
});

describe('notetakerDeliveryActions', () => {
  it('lets only a waiting message be cancelled', () => {
    expect(notetakerDeliveryActions('PENDING').cancel).toBe(true);
    for (const status of ['SENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED'] as const) expect(notetakerDeliveryActions(status).cancel).toBe(false);
  });

  it('lets a message be sent again unless it is waiting or on its way', () => {
    expect(notetakerDeliveryActions('PENDING').retry).toBe(false);
    expect(notetakerDeliveryActions('SENDING').retry).toBe(false);
    for (const status of ['SENT', 'FAILED', 'SKIPPED', 'CANCELLED'] as const) expect(notetakerDeliveryActions(status).retry).toBe(true);
  });
});

describe('shouldPollNotetakerDeliveries', () => {
  it('asks again while a message is waiting or on its way, not once all are settled or there are none', () => {
    expect(shouldPollNotetakerDeliveries([{ status: 'SENT' }, { status: 'PENDING' }])).toBe(true);
    expect(shouldPollNotetakerDeliveries([{ status: 'SENDING' }])).toBe(true);
    expect(shouldPollNotetakerDeliveries([{ status: 'SENT' }, { status: 'FAILED' }, { status: 'SKIPPED' }, { status: 'CANCELLED' }])).toBe(false);
    expect(shouldPollNotetakerDeliveries([])).toBe(false);
  });
});
