import {
  deliveryActions,
  deliveryTone,
  durationText,
  isInCall,
  meetingActions,
  NOTETAKER_BUCKETS,
  shouldPoll,
  shouldPollDeliveries,
  statusTone,
  type MeetingFacts,
} from '../meetingRules';
import { leadOfLink, scheduleLinkOf } from '../leadLink';

/** The note taker's rules on the phone match the portal's (@duncit/notetaker meeting.ts). */

const meeting = (o: Partial<MeetingFacts> = {}): MeetingFacts => ({
  status: 'COMPLETED',
  notes_status: 'READY',
  transcript_ready: true,
  reviewed_at: null,
  notes: { summary: 'Agreed on a trial pod' },
  link: null,
  ...o,
});

describe('buckets and statuses', () => {
  it('lists the portal’s four tabs in its order', () => {
    expect(NOTETAKER_BUCKETS).toEqual(['UPCOMING', 'LIVE', 'COMPLETED', 'FAILED']);
  });

  it('treats joining, waiting and recording as in the call, nothing else', () => {
    expect(isInCall('JOINING')).toBe(true);
    expect(isInCall('WAITING_ADMISSION')).toBe(true);
    expect(isInCall('RECORDING')).toBe(true);
    expect(isInCall('PROCESSING')).toBe(false);
    expect(isInCall('SCHEDULED')).toBe(false);
  });

  it('colours each status as the portal’s chip does', () => {
    expect(statusTone('RECORDING')).toBe('error');
    expect(statusTone('WAITING_ADMISSION')).toBe('warning');
    expect(statusTone('COMPLETED')).toBe('success');
    expect(statusTone('SCHEDULED')).toBe('info');
    expect(statusTone('CANCELLED')).toBe('default');
  });
});

describe('meetingActions', () => {
  it('offers Join now and Cancel for a scheduled meeting, and lets it be deleted', () => {
    expect(
      meetingActions(
        meeting({
          status: 'SCHEDULED',
          notes_status: 'NONE',
          transcript_ready: false,
          notes: null,
        }),
      ),
    ).toEqual({
      stop: false,
      cancel: true,
      joinNow: true,
      retry: false,
      regenerate: false,
      exportable: false,
      review: null,
      remove: true,
    });
  });

  it('cancels but does not re-send a queued meeting (it is already on its way)', () => {
    const queued = meetingActions(
      meeting({ status: 'QUEUED', notes_status: 'NONE', transcript_ready: false, notes: null }),
    );
    expect(queued.cancel).toBe(true);
    expect(queued.joinNow).toBe(false);
  });

  it('only stops a meeting the bot is in, which cannot be deleted', () => {
    const live = meetingActions(
      meeting({ status: 'RECORDING', notes_status: 'NONE', transcript_ready: false, notes: null }),
    );
    expect(live.stop).toBe(true);
    expect(live.remove).toBe(false);
    expect(live.cancel).toBe(false);
  });

  it('keeps a meeting being transcribed from being deleted', () => {
    expect(meetingActions(meeting({ status: 'PROCESSING', notes_status: 'NONE' })).remove).toBe(
      false,
    );
  });

  it('retries a failed join or failed notes', () => {
    expect(meetingActions(meeting({ status: 'FAILED', notes_status: 'NONE' })).retry).toBe(true);
    expect(meetingActions(meeting({ notes_status: 'FAILED' })).retry).toBe(true);
    expect(meetingActions(meeting()).retry).toBe(false);
  });

  it('regenerates only a completed meeting with a transcript whose notes are not being written', () => {
    expect(meetingActions(meeting()).regenerate).toBe(true);
    expect(meetingActions(meeting({ notes_status: 'GENERATING' })).regenerate).toBe(false);
    expect(meetingActions(meeting({ transcript_ready: false })).regenerate).toBe(false);
    expect(meetingActions(meeting({ status: 'PROCESSING' })).regenerate).toBe(false);
  });

  it('exports when there is a transcript or notes', () => {
    expect(meetingActions(meeting({ transcript_ready: false })).exportable).toBe(true);
    expect(meetingActions(meeting({ notes: null })).exportable).toBe(true);
    expect(meetingActions(meeting({ transcript_ready: false, notes: null })).exportable).toBe(
      false,
    );
  });

  it('reviews ready notes once: to the lead’s activity when linked to a lead, else plain', () => {
    expect(meetingActions(meeting({ link: { kind: 'CRM_LEAD' } })).review).toBe('crm');
    expect(meetingActions(meeting({ link: { kind: 'ONBOARDING_MEETING' } })).review).toBe('plain');
    expect(meetingActions(meeting()).review).toBe('plain');
    expect(meetingActions(meeting({ reviewed_at: '2026-12-20T10:00:00.000Z' })).review).toBeNull();
    expect(meetingActions(meeting({ notes_status: 'GENERATING' })).review).toBeNull();
  });
});

describe('shouldPoll and durationText', () => {
  it('keeps reading a meeting while the bot is busy or the notes are being written', () => {
    expect(shouldPoll({ status: 'WAITING_ADMISSION', notes_status: 'NONE' })).toBe(true);
    expect(shouldPoll({ status: 'PROCESSING', notes_status: 'NONE' })).toBe(true);
    expect(shouldPoll({ status: 'COMPLETED', notes_status: 'GENERATING' })).toBe(true);
    expect(shouldPoll({ status: 'COMPLETED', notes_status: 'READY' })).toBe(false);
    expect(shouldPoll({ status: 'SCHEDULED', notes_status: 'NONE' })).toBe(false);
  });

  it('words the recorded length, and nothing before anything was recorded', () => {
    expect(durationText(3900)).toBe('1h 5m');
    expect(durationText(40)).toBe('40s');
    expect(durationText(0)).toBeNull();
    expect(durationText(null)).toBeNull();
    expect(durationText(undefined)).toBeNull();
  });
});

describe('deliveries', () => {
  it('lets only a waiting message be cancelled and only a message not waiting or on its way be sent again', () => {
    expect(deliveryActions('PENDING')).toEqual({ retry: false, cancel: true });
    expect(deliveryActions('SENDING')).toEqual({ retry: false, cancel: false });
    for (const status of ['SENT', 'FAILED', 'SKIPPED', 'CANCELLED'] as const) {
      expect(deliveryActions(status)).toEqual({ retry: true, cancel: false });
    }
  });

  it('reads the list again only while a message is waiting or on its way', () => {
    expect(shouldPollDeliveries([{ status: 'SENT' }, { status: 'PENDING' }])).toBe(true);
    expect(shouldPollDeliveries([{ status: 'SENDING' }])).toBe(true);
    expect(shouldPollDeliveries([{ status: 'SENT' }, { status: 'FAILED' }])).toBe(false);
    expect(shouldPollDeliveries([])).toBe(false);
  });

  it('colours each state as the portal’s chip does', () => {
    expect(deliveryTone('PENDING')).toBe('info');
    expect(deliveryTone('SENDING')).toBe('warning');
    expect(deliveryTone('SENT')).toBe('success');
    expect(deliveryTone('FAILED')).toBe('error');
    expect(deliveryTone('SKIPPED')).toBe('default');
    expect(deliveryTone('CANCELLED')).toBe('default');
  });
});

describe('lead links', () => {
  it('links a schedule to a lead by its kind and id, and to nothing without one', () => {
    expect(scheduleLinkOf({ kind: 'VENUE_LEAD', id: 'v1', label: 'Brew Cafe' })).toEqual({
      kind: 'CRM_LEAD',
      entity_type: 'VENUE_LEAD',
      entity_id: 'v1',
    });
    expect(scheduleLinkOf(undefined)).toBeNull();
    expect(scheduleLinkOf(null)).toBeNull();
  });

  it('opens the lead of a CRM_LEAD link with a kind the app knows, nothing else', () => {
    expect(leadOfLink({ kind: 'CRM_LEAD', entity_type: 'HOST_LEAD', entity_id: 'h1' })).toEqual({
      kind: 'HOST_LEAD',
      id: 'h1',
    });
    expect(leadOfLink({ kind: 'CRM_LEAD', entity_type: 'PROSPECT', entity_id: 'p1' })).toBeNull();
    expect(leadOfLink({ kind: 'ONBOARDING_MEETING', entity_type: '', entity_id: 'm1' })).toBeNull();
    expect(leadOfLink(null)).toBeNull();
  });
});
