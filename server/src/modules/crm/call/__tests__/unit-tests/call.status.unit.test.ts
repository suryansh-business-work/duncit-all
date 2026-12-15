/**
 * The call clock starts when both people are on the line. A bridged call
 * (`answer_on_bridge`) waits for markCallConnected; the screen is told whose
 * phone rings (setCallPhase) without the status changing.
 */
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { getMetadata: jest.fn(), update: jest.fn(), get: jest.fn() },
}));
jest.mock('./../../call.socket', () => ({ emitCallStatus: jest.fn() }));

import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { emitCallStatus } from '../../call.socket';
import { applyCallStatus, markCallConnected, setCallPhase } from '../../call.status';

const logs = communicationLogService as unknown as { getMetadata: jest.Mock; update: jest.Mock; get: jest.Mock };
const emit = emitCallStatus as jest.Mock;

const LOG = {
  id: 'log-1',
  external_id: 'uuid-1',
  entity_type: 'VENUE_LEAD',
  entity_id: 'lead-1',
  direction: 'INBOUND',
  duration_seconds: 0,
  contact_value: '+919800000001',
  contact_name: 'Cafe Blue',
  recording_url: '',
  error_message: '',
  answered_at: null as string | null,
  call_phase: 'AGENT_RINGING' as string | null,
  status: 'RINGING',
  created_by: 'agent-1',
};

beforeEach(() => {
  jest.clearAllMocks();
  logs.update.mockImplementation(async (_id: string, patch: { status?: string; metadata?: Record<string, unknown> }) => ({
    ...LOG,
    ...(patch.status ? { status: patch.status } : {}),
    ...(patch.metadata ?? {}),
  }));
});

describe('applyCallStatus on a bridged call', () => {
  it('does not start the clock when only the carrier leg answered', async () => {
    logs.getMetadata.mockResolvedValue({ answer_on_bridge: true });
    await applyCallStatus({ log_id: 'log-1', user_id: 'agent-1', twilio_status: 'in-progress' });
    expect(logs.update).toHaveBeenCalledWith('log-1', { status: 'IN_PROGRESS' });
  });

  it('pushes the caller name, phase and direction with the status', async () => {
    logs.getMetadata.mockResolvedValue({});
    await applyCallStatus({ log_id: 'log-1', user_id: 'agent-1', twilio_status: 'ringing', mode: 'PORTAL' });
    expect(emit).toHaveBeenCalledWith(
      'agent-1',
      expect.objectContaining({ status: 'RINGING', contact_name: 'Cafe Blue', call_phase: 'AGENT_RINGING', direction: 'INBOUND', mode: 'PORTAL' })
    );
  });

  it('sends safe defaults when the log is gone', async () => {
    logs.update.mockResolvedValue(null);
    await applyCallStatus({ log_id: 'gone', user_id: 'agent-1', twilio_status: 'completed' });
    expect(emit).toHaveBeenCalledWith('agent-1', {
      log_id: 'gone',
      external_id: null,
      entity_type: null,
      entity_id: null,
      direction: 'OUTBOUND',
      duration_seconds: 0,
      contact_value: null,
      contact_name: null,
      recording_url: null,
      error_message: null,
      answered_at: null,
      call_phase: null,
      status: 'COMPLETED',
      mode: undefined,
    });
  });
});

describe('markCallConnected', () => {
  it('starts the clock once and tells the owner the call is connected', async () => {
    logs.getMetadata.mockResolvedValue({ answer_on_bridge: true });
    await markCallConnected('log-1', 'PORTAL');
    expect(logs.update).toHaveBeenCalledWith('log-1', {
      status: 'IN_PROGRESS',
      metadata: { answered_at: expect.any(String), call_phase: 'CONNECTED' },
    });
    expect(emit).toHaveBeenCalledWith('agent-1', expect.objectContaining({ status: 'IN_PROGRESS', call_phase: 'CONNECTED', mode: 'PORTAL' }));
  });

  it('changes nothing on a repeated answer or a missing log', async () => {
    logs.getMetadata.mockResolvedValueOnce({ answered_at: '2026-12-15T10:00:00.000Z' }).mockResolvedValueOnce(null);
    await expect(markCallConnected('log-1')).resolves.toBeNull();
    await expect(markCallConnected('gone')).resolves.toBeNull();
    expect(logs.update).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('emits to nobody in particular when the log vanished mid-update', async () => {
    logs.getMetadata.mockResolvedValue({});
    logs.update.mockResolvedValue(null);
    await markCallConnected('log-1');
    expect(emit).toHaveBeenCalledWith('', expect.objectContaining({ status: 'IN_PROGRESS' }));
  });
});

describe('setCallPhase', () => {
  it('records whose phone rings and keeps the status', async () => {
    logs.get.mockResolvedValue({ ...LOG, status: 'IN_PROGRESS' });
    logs.update.mockResolvedValue({ ...LOG, status: 'IN_PROGRESS', call_phase: 'LEAD_RINGING' });
    await setCallPhase('log-1', 'LEAD_RINGING', 'PORTAL');
    expect(logs.update).toHaveBeenCalledWith('log-1', { metadata: { call_phase: 'LEAD_RINGING' } });
    expect(emit).toHaveBeenCalledWith('agent-1', expect.objectContaining({ status: 'IN_PROGRESS', call_phase: 'LEAD_RINGING' }));
  });

  it('falls back to the status read before the update', async () => {
    logs.get.mockResolvedValue({ ...LOG, status: 'RINGING' });
    logs.update.mockResolvedValue(null);
    await setCallPhase('log-1', 'AGENT_RINGING');
    expect(emit).toHaveBeenCalledWith('', expect.objectContaining({ status: 'RINGING' }));
  });

  it.each([
    ['a missing log', null],
    ['a connected call', { ...LOG, answered_at: '2026-12-15T10:00:00.000Z' }],
    ['an ended call', { ...LOG, status: 'COMPLETED' }],
  ])('leaves %s alone', async (_name, log) => {
    logs.get.mockResolvedValue(log);
    await expect(setCallPhase('log-1', 'LEAD_RINGING')).resolves.toBeNull();
    expect(logs.update).not.toHaveBeenCalled();
  });
});
