/**
 * An action node runs through the CRM service that owns it, as the call's
 * owner, and only while that owner is active CRM staff. A refusal or a
 * service error comes back as words for the AI, never as a crash of the call.
 */
jest.mock('@modules/crm/crmUser/crmUser.service', () => ({ activeStaffByIds: jest.fn() }));
jest.mock('@modules/crm/leadStage/leadStage.status', () => ({ leadStatusService: { set: jest.fn() } }));
jest.mock('@modules/crm/reminder/reminder.service', () => ({ reminderService: { create: jest.fn() } }));
jest.mock('@modules/crm/manualLog/manualLog.service', () => ({ manualLogService: { create: jest.fn() } }));

import { GraphQLError } from 'graphql';
import { activeStaffByIds } from '@modules/crm/crmUser/crmUser.service';
import { leadStatusService } from '@modules/crm/leadStage/leadStage.status';
import { reminderService } from '@modules/crm/reminder/reminder.service';
import { manualLogService } from '@modules/crm/manualLog/manualLog.service';
import { callbackDue, runCallAction } from '../../callWorkflow.actions';

const AGENT = '65f0000000000000000000ab';
const LEAD = '65f0000000000000000000cd';
const ctx = { entity_type: 'HOST_LEAD' as const, lead_id: LEAD, agent_id: AGENT };
const NOW = Date.parse('2026-12-16T10:00:00Z');
const staff = activeStaffByIds as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  staff.mockResolvedValue(new Map([[AGENT, { id: AGENT, name: 'Asha', roles: ['CRM_MANAGER'], is_staff: true }]]));
});

describe('who may act', () => {
  it('refuses every action when the call owner is not active CRM staff', async () => {
    staff.mockResolvedValue(new Map());
    const result = await runCallAction({ action: 'set_lead_stage', stage: 'Won' }, {}, ctx);
    expect(result).toEqual({ ok: false, error: 'The call owner is not active CRM staff, so the AI cannot change this lead.' });
    expect(leadStatusService.set).not.toHaveBeenCalled();
  });

  it('refuses a node with no action', async () => {
    expect(await runCallAction({}, {}, ctx)).toEqual({ ok: false, error: 'This node has no action' });
  });
});

describe('set_lead_stage', () => {
  it('moves the lead through the forward-only stage service', async () => {
    (leadStatusService.set as jest.Mock).mockResolvedValue({ lead_status: 'Qualified' });
    expect(await runCallAction({ action: 'set_lead_stage', stage: 'Qualified' }, {}, ctx)).toEqual({ ok: true, detail: 'Lead stage is now Qualified' });
    expect(leadStatusService.set).toHaveBeenCalledWith('HOST_LEAD', LEAD, 'Qualified');
  });

  it('passes the service’s refusal back to the AI', async () => {
    (leadStatusService.set as jest.Mock).mockRejectedValue(new GraphQLError('A lead only moves forward'));
    expect(await runCallAction({ action: 'set_lead_stage', stage: 'New' }, {}, ctx)).toEqual({ ok: false, error: 'A lead only moves forward' });
    (leadStatusService.set as jest.Mock).mockRejectedValue('boom');
    expect(await runCallAction({ action: 'set_lead_stage' }, {}, ctx)).toEqual({ ok: false, error: 'The action failed' });
    expect(leadStatusService.set).toHaveBeenLastCalledWith('HOST_LEAD', LEAD, '');
  });
});

describe('schedule_callback', () => {
  it('adds a reminder for the call owner at the time the person gave', async () => {
    const at = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const result = await runCallAction({ action: 'schedule_callback', label: 'Call Asha back' }, { callback_at: at, note: 'After 6 pm' }, ctx);
    expect(result).toEqual({ ok: true, detail: `Callback scheduled for ${at}` });
    expect(reminderService.create).toHaveBeenCalledWith(
      { entity_type: 'HOST_LEAD', lead_id: LEAD, title: 'Call Asha back', due_at: at, notes: 'After 6 pm', assigned_to: AGENT },
      AGENT
    );
  });

  it('falls back to the node’s note and default title', async () => {
    await runCallAction({ action: 'schedule_callback', note: 'Weekend', callback_in_hours: 3 }, {}, ctx);
    expect(reminderService.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Call back', notes: 'Weekend' }), AGENT);
    await runCallAction({ action: 'schedule_callback' }, {}, ctx);
    expect(reminderService.create).toHaveBeenLastCalledWith(expect.objectContaining({ notes: null }), AGENT);
  });

  it('refuses a time that is not a date, in the past, or too far ahead', async () => {
    expect(await runCallAction({ action: 'schedule_callback' }, { callback_at: 'tomorrow' }, ctx)).toEqual({ ok: false, error: 'callback_at is not a date and time' });
    expect(reminderService.create).not.toHaveBeenCalled();
  });
});

describe('callbackDue', () => {
  it('reads the given time, the node’s delay, or one day', () => {
    expect(callbackDue({}, { callback_at: '2026-12-17T10:00:00Z' }, NOW)).toEqual(new Date('2026-12-17T10:00:00Z'));
    expect(callbackDue({}, { callback_at: '2026-12-16T09:00:00Z' }, NOW)).toBe('callback_at must be in the future');
    expect(callbackDue({}, { callback_at: '2027-06-01T09:00:00Z' }, NOW)).toBe('callback_at must be within 90 days');
    expect(callbackDue({ callback_in_hours: 3 }, {}, NOW)).toEqual(new Date('2026-12-16T13:00:00Z'));
    expect(callbackDue({}, { callback_at: null }, NOW)).toEqual(new Date('2026-12-17T10:00:00Z'));
  });
});

describe('add_note', () => {
  it('adds a manual log as the owner, the text escaped', async () => {
    const result = await runCallAction({ action: 'add_note', label: 'Interest' }, { note: 'Wants <b>Sunday</b> slots' }, ctx);
    expect(result).toEqual({ ok: true, detail: 'Note added to the lead' });
    expect(manualLogService.create).toHaveBeenCalledWith(
      { entity_type: 'HOST_LEAD', entity_id: LEAD, summary: 'Interest', body_html: '<p>Wants &lt;b&gt;Sunday&lt;/b&gt; slots</p>', body_text: 'Wants <b>Sunday</b> slots' },
      { id: AGENT, roles: ['CRM_MANAGER'] }
    );
  });

  it('uses the node’s note when the AI gives none, and needs some text', async () => {
    await runCallAction({ action: 'add_note', note: 'Called by the AI' }, {}, ctx);
    expect(manualLogService.create).toHaveBeenCalledWith(expect.objectContaining({ summary: 'AI call note', body_text: 'Called by the AI' }), expect.anything());
    expect(await runCallAction({ action: 'add_note' }, { note: '   ' }, ctx)).toEqual({ ok: false, error: 'Say what the note should record' });
    expect(await runCallAction({ action: 'add_note' }, {}, ctx)).toEqual({ ok: false, error: 'Say what the note should record' });
  });
});
