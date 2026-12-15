import {
  applyStatusCheck,
  callProviderOf,
  carrierView,
  IDLE_CALL,
  isLiveCall,
  isSameCall,
  leadOfCall,
  restoredCall,
  type ActiveCall,
  type CallLead,
  type CallSetup,
  type CallState,
} from '../callLine';

/** How a status check changes a call on the CRM call line. */

const active = (over: Partial<ActiveCall> = {}): ActiveCall => ({
  id: 'log1',
  entity_type: 'VENUE_LEAD',
  entity_id: 'v1',
  contact_name: 'Rohit',
  contact_value: '9811000001',
  status: 'IN_PROGRESS',
  answered_at: '2026-11-25T10:00:00.000Z',
  muted: true,
  on_hold: false,
  transcript_segments: [{ seq: 1, speaker: 'AGENT', text: 'Hello' }],
  ...over,
});
const placed: CallState = { ...IDLE_CALL, logId: 'log1', status: 'INITIATED' };

describe('isLiveCall', () => {
  it('is live from the first ring until the call is over, and never before it is placed', () => {
    expect(isLiveCall(placed)).toBe(true);
    expect(isLiveCall({ ...placed, status: 'IN_PROGRESS' })).toBe(true);
    expect(isLiveCall({ ...placed, status: 'NO_ANSWER' })).toBe(false);
    expect(isLiveCall({ ...placed, status: null })).toBe(false);
    expect(isLiveCall(IDLE_CALL)).toBe(false);
  });
});

describe('isSameCall', () => {
  it('is the same number of the same lead, whatever the names', () => {
    const lead: CallLead = { to: '98', kind: 'HOST_LEAD', leadId: 'h1', leadName: 'Run Club' };
    expect(isSameCall({ ...lead, leadName: 'Renamed' }, lead)).toBe(true);
    expect(isSameCall({ ...lead, to: '99' }, lead)).toBe(false);
    expect(isSameCall({ ...lead, leadId: 'h2' }, lead)).toBe(false);
    expect(isSameCall(null, lead)).toBe(false);
  });
});

describe('leadOfCall', () => {
  it('names a call by its contact, or by its number when the contact has no name', () => {
    expect(leadOfCall(active())).toEqual({
      to: '9811000001',
      kind: 'VENUE_LEAD',
      leadId: 'v1',
      leadName: 'Rohit',
      contactName: 'Rohit',
    });
    expect(leadOfCall(active({ contact_name: null }))).toMatchObject({
      leadName: '9811000001',
      contactName: undefined,
    });
  });

  it('is nobody for a kind of lead this app does not know', () => {
    expect(leadOfCall(active({ entity_type: 'PARTNER_LEAD' }))).toBeNull();
  });
});

describe('restoredCall', () => {
  it('picks the live call back up with its pick-up time, mute, hold and transcript', () => {
    expect(restoredCall(active())).toEqual({
      ...IDLE_CALL,
      logId: 'log1',
      status: 'IN_PROGRESS',
      answeredAt: '2026-11-25T10:00:00.000Z',
      muted: true,
      onHold: false,
      segments: [{ seq: 1, speaker: 'AGENT', text: 'Hello' }],
    });
  });

  it('reads a status it does not know as connecting, and no pick-up time as none', () => {
    const call = restoredCall(active({ status: 'queued', answered_at: undefined }));
    expect(call.status).toBe('INITIATED');
    expect(call.answeredAt).toBeNull();
  });

  it('knows whose phone rings and whether the call came in; neither from an older server', () => {
    const incoming = restoredCall(active({ call_phase: 'AGENT_RINGING', direction: 'INBOUND' }));
    expect(incoming).toMatchObject({ phase: 'AGENT_RINGING', direction: 'INBOUND' });
    expect(restoredCall(active({ call_phase: 'DIALLING' }))).toMatchObject({
      phase: null,
      direction: null,
    });
  });

  it('remembers the carrier the call went through, and none for an unknown or missing one', () => {
    expect(restoredCall(active({ call_provider: 'VOBIZ' })).provider).toBe('VOBIZ');
    expect(restoredCall(active({ call_provider: 'PLIVO' })).provider).toBeNull();
    expect(restoredCall(active()).provider).toBeNull();
  });
});

describe('callProviderOf', () => {
  it('knows Twilio and Vobiz only', () => {
    expect(callProviderOf('TWILIO')).toBe('TWILIO');
    expect(callProviderOf('VOBIZ')).toBe('VOBIZ');
    expect(callProviderOf('twilio')).toBeNull();
    expect(callProviderOf(null)).toBeNull();
    expect(callProviderOf(undefined)).toBeNull();
  });
});

describe('carrierView', () => {
  const SETUP: CallSetup = {
    configured: true,
    missing: [],
    from_number: '+15550100',
    agent_number: '+919811000009',
    recording_enabled: true,
    live_transcription: true,
    can_configure: false,
    provider: 'TWILIO',
    providers: [
      {
        provider: 'VOBIZ',
        configured: false,
        missing: ['auth_id'],
        from_number: null,
        recording_enabled: false,
        live_transcription: false,
      },
    ],
  };

  it('describes the picked carrier by its own setup', () => {
    expect(carrierView(SETUP, 'VOBIZ')).toEqual({
      provider: 'VOBIZ',
      configured: false,
      missing: ['auth_id'],
      from_number: null,
      recording_enabled: false,
      live_transcription: false,
    });
  });

  it('falls back to the default carrier (the top level) when the picked one is not listed', () => {
    expect(carrierView(SETUP, 'TWILIO')).toEqual({
      provider: 'TWILIO',
      configured: true,
      missing: [],
      from_number: '+15550100',
      recording_enabled: true,
      live_transcription: true,
    });
    expect(carrierView(SETUP, null)?.provider).toBe('TWILIO');
  });

  it('names no carrier for a server older than carriers, and nothing without a setup', () => {
    const { provider: _p, providers: _ps, ...old } = SETUP;
    expect(carrierView(old, null)).toMatchObject({ provider: null, from_number: '+15550100' });
    expect(carrierView({ ...old, from_number: undefined }, null)?.from_number).toBeNull();
    expect(carrierView(null, 'TWILIO')).toBeNull();
  });
});

describe('applyStatusCheck', () => {
  it('takes Twilio’s re-synced status first, and clears a lost connection', () => {
    const next = applyStatusCheck({ ...placed, connectionLost: true }, 'RINGING', null);
    expect(next.status).toBe('RINGING');
    expect(next.connectionLost).toBe(false);
  });

  it('falls back to the live call’s own status, then keeps the last one', () => {
    expect(applyStatusCheck(placed, null, active()).status).toBe('IN_PROGRESS');
    expect(applyStatusCheck(placed, 'unknown', null).status).toBe('INITIATED');
  });

  it('notes when the call was first seen to be over, and keeps that moment', () => {
    expect(applyStatusCheck(placed, 'RINGING', null, 5000).endedAt).toBeNull();
    const over = applyStatusCheck(placed, 'COMPLETED', null, 7000);
    expect(over.endedAt).toBe(7000);
    expect(applyStatusCheck(over, 'COMPLETED', null, 9000).endedAt).toBe(7000);
  });

  it('takes the pick-up time, mute, hold and new transcript lines from this call only', () => {
    const withLine = { ...placed, segments: [{ seq: 1, speaker: 'AGENT', text: 'Hello' }] };
    const next = applyStatusCheck(
      withLine,
      'IN_PROGRESS',
      active({
        on_hold: true,
        transcript_segments: [
          { seq: 2, speaker: 'LEAD', text: 'Hi' },
          { seq: 1, speaker: 'AGENT', text: 'Hello' },
        ],
      }),
    );
    expect(next).toMatchObject({
      answeredAt: '2026-11-25T10:00:00.000Z',
      muted: true,
      onHold: true,
    });
    expect(next.segments.map((s) => s.text)).toEqual(['Hello', 'Hi']);

    const other = applyStatusCheck(placed, 'RINGING', active({ id: 'someone-else', muted: true }));
    expect(other.muted).toBe(false);
    expect(other.segments).toEqual([]);
  });

  it('follows the phase and direction of this call, keeping the last ones a check leaves out', () => {
    const ringing = applyStatusCheck(
      placed,
      'RINGING',
      active({ call_phase: 'LEAD_RINGING', direction: 'OUTBOUND' }),
    );
    expect(ringing).toMatchObject({ phase: 'LEAD_RINGING', direction: 'OUTBOUND' });
    const kept = applyStatusCheck(
      ringing,
      'RINGING',
      active({ call_phase: null, direction: null }),
    );
    expect(kept).toMatchObject({ phase: 'LEAD_RINGING', direction: 'OUTBOUND' });
  });

  it('keeps the known pick-up time when a check has none', () => {
    const answered = { ...placed, answeredAt: '2026-11-25T10:00:05.000Z' };
    expect(applyStatusCheck(answered, null, active({ answered_at: null })).answeredAt).toBe(
      '2026-11-25T10:00:05.000Z',
    );
  });
});
