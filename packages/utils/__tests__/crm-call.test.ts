import { describe, expect, it } from 'vitest';
import {
  CRM_AI_CALL_VOICES,
  crmAiCallVoiceLabel,
  crmCallNumber,
  CRM_CALL_PHASES,
  crmCallMotion,
  crmCallStatusView,
  crmCanStartCall,
  crmElapsedSeconds,
  crmFilterSegments,
  crmFormatDuration,
  crmIsTerminalCallStatus,
  crmMergeSegment,
  crmToCallPhase,
  crmToCallStatus,
  type CrmCallStatus,
} from '../src';

/** The CRM call line: what each status reads as, the live transcript and the call clock. */

const seg = (seq: number, speaker: string, text = '') => ({ seq, speaker, text });

describe('crmIsTerminalCallStatus', () => {
  it('treats every way a call ends as over, and a live one as not', () => {
    for (const status of ['COMPLETED', 'NO_ANSWER', 'BUSY', 'FAILED'] as const) {
      expect(crmIsTerminalCallStatus(status)).toBe(true);
    }
    for (const status of ['INITIATED', 'RINGING', 'IN_PROGRESS'] as const) {
      expect(crmIsTerminalCallStatus(status)).toBe(false);
    }
  });
});

describe('crmToCallStatus', () => {
  it('reads a status the API sends, and nothing else', () => {
    expect(crmToCallStatus('RINGING')).toBe('RINGING');
    expect(crmToCallStatus('ringing')).toBeNull();
    expect(crmToCallStatus(null)).toBeNull();
    expect(crmToCallStatus(undefined)).toBeNull();
  });
});

describe('crmCallStatusView', () => {
  it('reads "Ready" before a call is placed and "On hold" for a held call', () => {
    expect(crmCallStatusView(null)).toEqual({ labelKey: 'crm.call.statusReady', tone: 'default' });
    expect(crmCallStatusView('IN_PROGRESS', true)).toEqual({ labelKey: 'crm.call.statusOnHold', tone: 'warning' });
  });

  it('gives each status its label and tone', () => {
    expect(crmCallStatusView('RINGING')).toEqual({ labelKey: 'crm.call.statusRinging', tone: 'warning' });
    expect(crmCallStatusView('IN_PROGRESS')).toEqual({ labelKey: 'crm.call.statusInCall', tone: 'success' });
    expect(crmCallStatusView('FAILED')).toEqual({ labelKey: 'crm.call.statusFailed', tone: 'error' });
    expect(crmCallStatusView('COMPLETED', true)).toEqual({ labelKey: 'crm.call.statusOver', tone: 'default' });
  });

  it('reads a status the server adds later as connecting rather than failing', () => {
    expect(crmCallStatusView('QUEUED' as CrmCallStatus)).toEqual({ labelKey: 'crm.call.statusConnecting', tone: 'info' });
  });

  it('says whose phone is ringing while the call is being put through', () => {
    expect(crmCallStatusView('INITIATED', false, 'AGENT_RINGING')).toEqual({ labelKey: 'crm.call.phaseAgentRinging', tone: 'info' });
    expect(crmCallStatusView('RINGING', false, 'LEAD_RINGING')).toEqual({ labelKey: 'crm.call.phaseLeadRinging', tone: 'warning' });
  });

  it('reads connecting, not in call, while one side has picked up and the other has not joined', () => {
    expect(crmCallStatusView('IN_PROGRESS', false, 'LEAD_RINGING')).toEqual({ labelKey: 'crm.call.statusConnecting', tone: 'info' });
    expect(crmCallStatusView('IN_PROGRESS', true, 'AGENT_RINGING', 'INBOUND')).toEqual({ labelKey: 'crm.call.statusConnecting', tone: 'info' });
  });

  it('reads an unanswered call coming in as Incoming call', () => {
    expect(crmCallStatusView('RINGING', false, null, 'INBOUND')).toEqual({ labelKey: 'crm.call.statusIncoming', tone: 'info' });
  });

  it('reads a connected or finished call by its status whatever the phase or direction', () => {
    expect(crmCallStatusView('IN_PROGRESS', false, 'CONNECTED', 'INBOUND')).toEqual({ labelKey: 'crm.call.statusInCall', tone: 'success' });
    expect(crmCallStatusView('IN_PROGRESS', true, 'CONNECTED')).toEqual({ labelKey: 'crm.call.statusOnHold', tone: 'warning' });
    expect(crmCallStatusView('NO_ANSWER', false, 'LEAD_RINGING', 'INBOUND')).toEqual({ labelKey: 'crm.call.statusNoAnswer', tone: 'warning' });
  });

  it('falls back to the status when the phase is not one this build knows', () => {
    expect(crmCallStatusView('RINGING', false, null, 'OUTBOUND')).toEqual({ labelKey: 'crm.call.statusRinging', tone: 'warning' });
  });
});

describe('crmToCallPhase', () => {
  it('accepts each phase and reads anything else as null', () => {
    for (const phase of CRM_CALL_PHASES) expect(crmToCallPhase(phase)).toBe(phase);
    expect(crmToCallPhase('DIALLING')).toBeNull();
    expect(crmToCallPhase('')).toBeNull();
    expect(crmToCallPhase(null)).toBeNull();
    expect(crmToCallPhase(undefined)).toBeNull();
  });
});

describe('crmCallMotion', () => {
  it('stays still before a call is placed and after it ends', () => {
    expect(crmCallMotion(null)).toBe('still');
    expect(crmCallMotion('COMPLETED', 'CONNECTED')).toBe('still');
    expect(crmCallMotion('FAILED')).toBe('still');
  });

  it('ripples while a phone rings, including a picked-up leg waiting for the other', () => {
    expect(crmCallMotion('INITIATED')).toBe('ringing');
    expect(crmCallMotion('RINGING', 'AGENT_RINGING')).toBe('ringing');
    expect(crmCallMotion('IN_PROGRESS', 'LEAD_RINGING')).toBe('ringing');
  });

  it('waves once both people are talking, older calls with no phase included', () => {
    expect(crmCallMotion('IN_PROGRESS', 'CONNECTED')).toBe('talking');
    expect(crmCallMotion('IN_PROGRESS')).toBe('talking');
  });
});

describe('crmMergeSegment', () => {
  it('keeps the spoken order whatever order segments arrive in', () => {
    expect(crmMergeSegment([seg(2, 'LEAD')], seg(1, 'AGENT')).map((s) => s.seq)).toEqual([1, 2]);
  });

  it('ignores a repeat of the same speaker and number, returning the same array', () => {
    const start = [seg(1, 'AGENT')];
    expect(crmMergeSegment(start, seg(1, 'AGENT'))).toBe(start);
    expect(crmMergeSegment(start, seg(1, 'LEAD'))).toHaveLength(2);
  });
});

describe('crmFilterSegments', () => {
  const lines = [seg(1, 'AGENT', 'Hello, is this the cafe?'), seg(2, 'LEAD', 'Yes, CAFE here')];

  it('matches text case-insensitively', () => {
    expect(crmFilterSegments(lines, ' cafe ')).toHaveLength(2);
    expect(crmFilterSegments(lines, 'hello')).toEqual([lines[0]]);
    expect(crmFilterSegments(lines, 'pizza')).toEqual([]);
  });

  it('returns the same array when there is nothing to search for', () => {
    expect(crmFilterSegments(lines, '')).toBe(lines);
    expect(crmFilterSegments(lines, '   ')).toBe(lines);
  });
});

describe('crmFormatDuration', () => {
  it.each([
    [0, '0:00'],
    [9.7, '0:09'],
    [65, '1:05'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
    [-4, '0:00'],
  ])('shows %s seconds as %s', (seconds, text) => {
    expect(crmFormatDuration(seconds)).toBe(text);
  });
});

describe('crmElapsedSeconds', () => {
  const answered = '2026-11-25T10:00:00.000Z';

  it('counts whole seconds since the contact picked up', () => {
    expect(crmElapsedSeconds(answered, Date.parse(answered) + 12_900)).toBe(12);
  });

  it('is 0 before anyone answers, for an unreadable time, and never negative', () => {
    expect(crmElapsedSeconds(null)).toBe(0);
    expect(crmElapsedSeconds('soon')).toBe(0);
    expect(crmElapsedSeconds(answered, Date.parse(answered) - 5000)).toBe(0);
  });

  it('uses the current time when none is given', () => {
    expect(crmElapsedSeconds(new Date(Date.now() - 3000).toISOString())).toBeGreaterThanOrEqual(2);
  });
});

describe('CRM_AI_CALL_VOICES', () => {
  it('offers the Tech portal’s default first, then each Sarvam speaker once', () => {
    expect(CRM_AI_CALL_VOICES[0]).toEqual({ value: '', name: '', labelKey: 'crm.aiCall.voiceDefault' });
    const speakers = CRM_AI_CALL_VOICES.slice(1).map((voice) => voice.value);
    expect(new Set(speakers).size).toBe(speakers.length);
    // Sarvam names its speakers in lower case; that is what the voice API takes.
    expect(speakers).toEqual(speakers.map((value) => value.toLowerCase()));
    expect(speakers).not.toContain('');
  });
});

describe('crmAiCallVoiceLabel', () => {
  const words: Record<string, string> = {
    'crm.aiCall.voiceDefault': 'Default',
    'crm.aiCall.voiceFemale': '{name} (female)',
    'crm.aiCall.voiceMale': '{name} (male)',
  };
  const t = (key: string, options?: { vars?: Record<string, string> }) =>
    (words[key] ?? key).replace('{name}', options?.vars?.name ?? '');
  const labelOf = (value: string) => {
    const voice = CRM_AI_CALL_VOICES.find((v) => v.value === value);
    return voice ? crmAiCallVoiceLabel(voice, t) : null;
  };

  it('names the speaker in the words of its voice, and the default without a name', () => {
    expect(labelOf('anushka')).toBe('Anushka (female)');
    expect(labelOf('karun')).toBe('Karun (male)');
    expect(labelOf('')).toBe('Default');
  });
});

describe('crmCallNumber', () => {
  it('shows an Indian number with its code, without spaces, dashes or a leading zero', () => {
    expect(crmCallNumber('98110 00-001')).toBe('+91 9811000001');
    expect(crmCallNumber(' 09811000001 ')).toBe('+91 9811000001');
  });

  it('leaves a number that already has a country code as it is', () => {
    expect(crmCallNumber('+1 555 0100')).toBe('+1 555 0100');
  });

  it('shows a dash when there is no number', () => {
    expect(crmCallNumber('')).toBe('—');
    expect(crmCallNumber('   ')).toBe('—');
    expect(crmCallNumber(null)).toBe('—');
    expect(crmCallNumber(undefined)).toBe('—');
  });
});

describe('crmCanStartCall', () => {
  const setup = { configured: true, from_number: '+15550100', agent_number: '+919811000001' };

  it('needs the line configured, both numbers and the contact’s number', () => {
    expect(crmCanStartCall(setup, '98123')).toBe(true);
    expect(crmCanStartCall(undefined, '98123')).toBe(false);
    expect(crmCanStartCall(null, '98123')).toBe(false);
    expect(crmCanStartCall({ ...setup, configured: false }, '98123')).toBe(false);
    expect(crmCanStartCall({ ...setup, from_number: null }, '98123')).toBe(false);
    expect(crmCanStartCall({ ...setup, agent_number: null }, '98123')).toBe(false);
    expect(crmCanStartCall(setup, '  ')).toBe(false);
    expect(crmCanStartCall(setup, undefined)).toBe(false);
  });
});
