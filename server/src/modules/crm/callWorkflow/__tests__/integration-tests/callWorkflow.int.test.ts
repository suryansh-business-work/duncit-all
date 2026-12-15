/**
 * Dynamic Content call workflows against a real database: who may manage
 * them (the Static Content prompt seats, nobody else), saving with the whole
 * drawing checked, preview against a real lead with only allow-listed data,
 * and an AI call's tools moving a real lead, adding a reminder and a note as
 * the call's owner — each step on the call's timeline.
 */
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { GraphQLError } from 'graphql';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { manualLogService } from '@modules/crm/manualLog/manualLog.service';
import { ReminderModel } from '@modules/crm/reminder/reminder.model';
import { LeadStageModel } from '@modules/crm/leadStage/leadStage.model';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { CallEventModel } from '@modules/crm/call/events/callEvent.model';
import { callWorkflowResolvers } from '../../callWorkflow.resolver';
import { callWorkflowService } from '../../callWorkflow.service';
import { readSource } from '../../callWorkflow.data';
import { CallWorkflowSession } from '../../callWorkflow.runtime';

const Q = callWorkflowResolvers.Query;
const M = callWorkflowResolvers.Mutation;

async function staff(first: string, roles: string[] = ['CRM_MANAGER']) {
  const user = await UserModel.create({ auth: { email: `${first.toLowerCase()}@duncit.test` }, profile: { first_name: first, last_name: 'Test' }, metadata: { role_keys: roles } });
  return { id: String(user._id), roles };
}

const node = (id: string, type: string, data: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, data });
const edge = (id: string, source: string, target: string, condition?: string) => ({ id, source, target, data: condition ? { condition } : null });

const graph = () => ({
  nodes: [
    node('s', 'start'),
    node('calls', 'data', { source: 'previous_calls' }),
    node('stage', 'data', { source: 'lead_stage' }),
    node('notes', 'data', { source: 'notes' }),
    node('me', 'data', { source: 'agent_profile' }),
    node('q', 'ask', { text: 'Are you still hosting events?' }),
    node('qualify', 'action', { action: 'set_lead_stage', stage: 'Qualified' }),
    node('later', 'action', { action: 'schedule_callback', label: 'Call back', callback_in_hours: 4 }),
    node('note', 'action', { action: 'add_note', label: 'AI call' }),
    node('bye', 'end', { text: 'Thank you!' }),
  ],
  edges: [
    edge('1', 's', 'calls'),
    edge('2', 'calls', 'stage'),
    edge('3', 'stage', 'notes'),
    edge('4', 'notes', 'me'),
    edge('5', 'me', 'q'),
    edge('6', 'q', 'qualify', 'yes'),
    edge('7', 'q', 'later', 'busy now'),
    edge('8', 'qualify', 'note'),
    edge('9', 'later', 'bye'),
    edge('10', 'note', 'bye'),
  ],
});

const input = (over: Record<string, unknown> = {}) => ({ name: 'Host check-in', entry_conditions: 'A host we have not heard from in a month', graph: graph(), ...over });
/** The error code a resolver call ends in (resolvers throw synchronously on a refused role). */
async function codeOf(run: () => unknown): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return (error as GraphQLError).extensions.code;
  }
  return 'NO_ERROR';
}

let manager: { id: string; roles: string[] };
let ctx: ReturnType<typeof makeContext>;

beforeAll(() => Promise.all([LeadStageModel.init(), HostLeadModel.init(), CallEventModel.createIndexes()]), 60_000);
beforeEach(async () => {
  leadStageService.forget('HOST_LEAD');
  manager = await staff('Asha');
  ctx = makeContext({ id: manager.id, roles: manager.roles });
});

describe('who may manage call workflows', () => {
  it('refuses anyone signed out, and every seat that cannot manage the Static Content prompts', async () => {
    const id = new Types.ObjectId().toString();
    const ops = (c: ReturnType<typeof makeContext>) => [
      () => Q.crmCallWorkflows(null, {}, c),
      () => Q.crmCallWorkflow(null, { id }, c),
      () => Q.crmCallWorkflowPreview(null, { id, entity_type: 'HOST_LEAD', lead_id: id }, c),
      () => M.saveCrmCallWorkflow(null, { input: input() }, c),
      () => M.setCrmCallWorkflowActive(null, { id, is_active: false }, c),
      () => M.deleteCrmCallWorkflow(null, { id }, c),
    ];
    for (const op of ops(makeContext(null))) expect(await codeOf(op)).toBe('UNAUTHENTICATED');
    for (const role of ['USER', 'CITY_ADMIN', 'MARKETING_MANAGER']) {
      for (const op of ops(makeContext({ id: manager.id, roles: [role] }))) expect(await codeOf(op)).toBe('FORBIDDEN');
    }
    expect(await callWorkflowService.list()).toEqual([]);
  });

  it('lets a SUPER_ADMIN manage them as a CRM_MANAGER does', async () => {
    const admin = makeContext({ id: manager.id, roles: ['SUPER_ADMIN'] });
    const saved = await M.saveCrmCallWorkflow(null, { input: input() }, admin);
    expect(saved.created_by).toBe(manager.id);
  });
});

describe('saving', () => {
  it('creates a workflow, active by default, with its drawing as React Flow sent it', async () => {
    const saved = await M.saveCrmCallWorkflow(null, { input: input({ description: 'Monthly' }) }, ctx);
    expect(saved).toMatchObject({ name: 'Host check-in', description: 'Monthly', is_active: true, created_by: manager.id, updated_by: manager.id });
    expect(saved.graph.nodes).toHaveLength(10);
    expect(saved.graph.nodes[6]).toEqual({ id: 'qualify', type: 'action', position: { x: 0, y: 0 }, data: { action: 'set_lead_stage', stage: 'Qualified' } });
    expect(saved.graph.edges[5]).toEqual({ id: '6', source: 'q', target: 'qualify', data: { condition: 'yes' } });
    expect(saved.created_at).toEqual(expect.any(String));
    expect(await Q.crmCallWorkflow(null, { id: saved.id }, ctx)).toEqual(saved);
  });

  it('refuses a broken drawing, naming each field, and stores nothing', async () => {
    const bad = graph();
    bad.edges.push(edge('11', 'bye', 'q'));
    const error = await M.saveCrmCallWorkflow(null, { input: input({ graph: bad }) }, ctx).catch((e: GraphQLError) => e);
    expect(error).toBeInstanceOf(GraphQLError);
    expect((error as GraphQLError).extensions).toMatchObject({ code: 'BAD_USER_INPUT', fields: [{ field: 'graph.edges.10.source', message: 'An end node has no arrows out' }] });
    expect(await CallWorkflowModelCount()).toBe(0);
  });

  it('replaces a workflow by id, keeping is_active when it is not sent', async () => {
    const saved = await callWorkflowService.save(input({ is_active: false }), manager.id);
    const other = await staff('Ravi');
    const updated = await callWorkflowService.save(input({ id: saved.id, name: 'Renamed', description: null }), other.id);
    expect(updated).toMatchObject({ id: saved.id, name: 'Renamed', description: '', is_active: false, created_by: manager.id, updated_by: other.id });
    expect(await codeOf(() => callWorkflowService.save(input({ id: new Types.ObjectId().toString() }), manager.id))).toBe('NOT_FOUND');
    expect(await codeOf(() => callWorkflowService.save(input({ id: 'not-an-id' }), manager.id))).toBe('NOT_FOUND');
  });
});

describe('listing, switching and deleting', () => {
  it('lists active first then A to Z, filtered by state or words', async () => {
    const b = await callWorkflowService.save(input({ name: 'Beta', entry_conditions: 'They mention a wedding' }), manager.id);
    await callWorkflowService.save(input({ name: 'Alpha' }), manager.id);
    await callWorkflowService.save(input({ name: 'Aardvark', is_active: false }), manager.id);
    expect((await Q.crmCallWorkflows(null, {}, ctx)).map((w) => w.name)).toEqual(['Alpha', 'Beta', 'Aardvark']);
    expect((await Q.crmCallWorkflows(null, { filter: { is_active: false } }, ctx)).map((w) => w.name)).toEqual(['Aardvark']);
    expect((await Q.crmCallWorkflows(null, { filter: { search: ' wedding (' } }, ctx)).map((w) => w.id)).toEqual([]);
    expect((await Q.crmCallWorkflows(null, { filter: { search: 'wedding' } }, ctx)).map((w) => w.id)).toEqual([b.id]);
    expect((await callWorkflowService.activeForCall()).map((w) => w.name)).toEqual(['Alpha', 'Beta']);
  });

  it('switches a workflow off and on, and refuses an unknown one', async () => {
    const saved = await callWorkflowService.save(input(), manager.id);
    expect((await M.setCrmCallWorkflowActive(null, { id: saved.id, is_active: false }, ctx)).is_active).toBe(false);
    expect(await callWorkflowService.activeForCall()).toEqual([]);
    expect((await M.setCrmCallWorkflowActive(null, { id: saved.id, is_active: true }, ctx)).is_active).toBe(true);
    expect(await codeOf(() => callWorkflowService.setActive(new Types.ObjectId().toString(), true, manager.id))).toBe('NOT_FOUND');
    expect(await codeOf(() => callWorkflowService.setActive('nope', true, manager.id))).toBe('NOT_FOUND');
  });

  it('deletes for good, and says so when there is nothing to delete', async () => {
    const saved = await callWorkflowService.save(input(), manager.id);
    expect(await M.deleteCrmCallWorkflow(null, { id: saved.id }, ctx)).toBe(true);
    expect(await Q.crmCallWorkflow(null, { id: saved.id }, ctx)).toBeNull();
    expect(await codeOf(() => callWorkflowService.remove(saved.id))).toBe('NOT_FOUND');
    expect(await codeOf(() => callWorkflowService.remove('nope'))).toBe('NOT_FOUND');
    expect(await callWorkflowService.get('nope')).toBeNull();
  });
});

/** A host lead with contacts and a GST-like secret the AI must never read, a past call and a note. */
async function richHost() {
  const lead = await HostLeadModel.create({
    host_name: 'Asha Events',
    city: 'Lucknow',
    interests: ['Workshop / Training'],
    need_venue: true,
    next_follow_up_date: new Date('2026-12-20T05:00:00Z'),
    contacts: [{ name: 'Asha', mobile_number: '+919800000001', email: 'asha@example.com' }],
    notes: 'Prefers weekends',
    lead_status: 'Contacted',
  });
  const id = String(lead._id);
  await communicationLogService.create({ type: 'CALL', entity_type: 'HOST_LEAD', entity_id: id, contact_value: '+919800000001', status: 'COMPLETED', created_by: manager.id, metadata: { mode: 'AI' } });
  await CommunicationLogModel.updateOne({ entity_id: lead._id }, { $set: { summary: { status: 'READY', text: 'Asked for pricing.', outcome: 'Interested', sentiment: 'POSITIVE', key_points: ['pricing'], follow_ups: ['send deck'] } } });
  await manualLogService.create({ entity_type: 'HOST_LEAD', entity_id: id, summary: 'Visit', body_html: '<p>Met at the venue</p>', body_text: 'Met at the venue' }, manager);
  return id;
}

describe('preview', () => {
  it('resolves a workflow against a real lead: allow-listed data only, and the exact instructions', async () => {
    const lead = await richHost();
    const saved = await callWorkflowService.save(input(), manager.id);
    const preview = await Q.crmCallWorkflowPreview(null, { id: saved.id, entity_type: 'HOST_LEAD', lead_id: lead }, ctx);
    expect(preview.data.map((d) => d.source)).toEqual(['lead_profile', 'previous_calls', 'lead_stage', 'notes', 'agent_profile']);
    const value = Object.fromEntries(preview.data.map((d) => [d.source, JSON.parse(d.value)]));
    expect(value.lead_profile).toEqual({
      found: true,
      lead_type: 'HOST_LEAD',
      name: 'Asha Events',
      city: 'Lucknow',
      priority: 'Medium',
      lead_status: 'Contacted',
      next_follow_up_date: '2026-12-20T05:00:00.000Z',
      interests: ['Workshop / Training'],
      need_venue: true,
      previous_events_hosted: false,
    });
    expect(JSON.stringify(preview)).not.toMatch(/9800000001|asha@example\.com/);
    expect(value.previous_calls.calls[0]).toMatchObject({ status: 'COMPLETED', mode: 'AI', summary: 'Asked for pricing.', outcome: 'Interested', key_points: ['pricing'], follow_ups: ['send deck'] });
    expect(value.lead_stage).toMatchObject({ found: true, lead_status: 'Contacted' });
    expect(value.lead_stage.can_move_to).not.toContain('New');
    expect(value.notes).toMatchObject({ found: true, lead_notes: 'Prefers weekends', recent_notes: [{ summary: 'Visit', text: 'Met at the venue' }] });
    expect(value.agent_profile).toEqual({ found: true, name: 'Asha Test' });
    expect(preview.instructions).toContain('Workflow "Host check-in" (id ' + saved.id + ')');
    expect(preview.instructions).toContain('- [qualify] action set_lead_stage to "Qualified" -> note');
  });

  it('refuses an unknown workflow or lead', async () => {
    const saved = await callWorkflowService.save(input(), manager.id);
    const lead = new Types.ObjectId().toString();
    expect(await codeOf(() => Q.crmCallWorkflowPreview(null, { id: saved.id, entity_type: 'HOST_LEAD', lead_id: lead }, ctx))).toBe('NOT_FOUND');
    expect(await codeOf(() => Q.crmCallWorkflowPreview(null, { id: lead, entity_type: 'HOST_LEAD', lead_id: lead }, ctx))).toBe('NOT_FOUND');
  });
});

describe('data sources at their edges', () => {
  it('reads nothing for a lead id that is not one, or a lead that is gone', async () => {
    const bad = { entity_type: 'HOST_LEAD' as const, lead_id: 'nope', agent_id: '' };
    for (const source of ['lead_profile', 'previous_calls', 'lead_stage', 'notes', 'agent_profile'] as const) {
      expect(await readSource(source, bad)).toEqual({ found: false });
    }
    const gone = { ...bad, lead_id: new Types.ObjectId().toString() };
    expect(await readSource('lead_stage', gone)).toEqual({ found: false });
    expect(await readSource('notes', gone)).toEqual({ found: false });
  });

  it('reads a venue’s remarks, old rows with missing fields, and leaves the current call out', async () => {
    const venue = await VenueLeadModel.collection.insertOne({ venue_name: 'Old Hall', remarks: 'Legacy remark', activity_log: [{ type: 'NOTE' }, { type: 'NOTE', summary: 'gone', deleted_at: new Date() }] });
    const lead = String(venue.insertedId);
    const current = await CommunicationLogModel.collection.insertOne({ type: 'CALL', entity_type: 'VENUE_LEAD', entity_id: venue.insertedId, created_at: new Date() });
    await CommunicationLogModel.collection.insertOne({ type: 'CALL', entity_type: 'VENUE_LEAD', entity_id: venue.insertedId, created_at: new Date(0) });
    const ctxOf = { entity_type: 'VENUE_LEAD' as const, lead_id: lead, agent_id: manager.id, log_id: String(current.insertedId) };
    expect(await readSource('notes', ctxOf)).toEqual({ found: true, lead_notes: 'Legacy remark', recent_notes: [{ at: null, summary: '', text: '' }] });
    expect(await readSource('previous_calls', ctxOf)).toEqual({
      found: true,
      calls: [{ at: '1970-01-01T00:00:00.000Z', direction: 'OUTBOUND', status: '', duration_seconds: 0, mode: '', summary: '', outcome: '', sentiment: null, key_points: [], follow_ups: [] }],
    });
    expect((await readSource('previous_calls', { ...ctxOf, log_id: 'nope' })).calls).toHaveLength(2);
    const bare = await VenueLeadModel.collection.insertOne({ venue_name: 'Bare Hall' });
    expect(await readSource('notes', { ...ctxOf, lead_id: String(bare.insertedId) })).toEqual({ found: true, lead_notes: '', recent_notes: [] });
    expect(await readSource('lead_profile', { ...ctxOf, lead_id: String(bare.insertedId) })).toEqual({ found: true, lead_type: 'VENUE_LEAD', name: 'Bare Hall' });
  });

  it('names only active CRM staff as the agent', async () => {
    const member = await staff('Member', ['USER']);
    expect(await readSource('agent_profile', { entity_type: 'HOST_LEAD', lead_id: 'x', agent_id: member.id })).toEqual({ found: false });
  });
});

describe('an AI call walking a workflow', () => {
  const callLog = async (lead: string, owner: string) =>
    (await communicationLogService.create({ type: 'CALL', entity_type: 'HOST_LEAD', entity_id: lead, contact_value: '+919800000001', status: 'IN_PROGRESS', created_by: owner, metadata: { mode: 'AI' } })).id;
  const tool = async (s: CallWorkflowSession, name: string, args: Record<string, unknown>) => s.handle(name, JSON.stringify(args));

  it('moves the lead, adds a note and a reminder as the call owner, and logs every step on the timeline', async () => {
    const lead = await richHost();
    const log = await callLog(lead, manager.id);
    const saved = await callWorkflowService.save(input(), manager.id);
    const session = await CallWorkflowSession.load({ log_id: log, provider: 'VOBIZ', entity_type: 'HOST_LEAD', lead_id: lead, agent_id: manager.id });
    expect(session).not.toBeNull();
    const s = session as CallWorkflowSession;
    expect(s.instructions()).toContain('previous_calls: {"found":true');

    expect((await tool(s, 'enter_workflow', { workflow_id: saved.id })).ok).toBe(true);
    expect(await tool(s, 'goto_node', { node_id: 'qualify', reason: 'still hosting' })).toMatchObject({ ok: true, type: 'action' });
    expect(await tool(s, 'run_action', { node_id: 'qualify' })).toEqual({ ok: true, detail: 'Lead stage is now Qualified' });
    expect((await HostLeadModel.findById(lead).lean())?.lead_status).toBe('Qualified');

    await tool(s, 'goto_node', { node_id: 'note', reason: 'wrap up' });
    expect((await tool(s, 'run_action', { node_id: 'note', note: 'Will host 2 workshops in January' })).ok).toBe(true);
    const stored = await HostLeadModel.findById(lead).lean();
    expect(stored?.activity_log.filter((e) => e.type === 'NOTE').map((e) => e.body_text)).toContain('Will host 2 workshops in January');

    await tool(s, 'goto_node', { node_id: 'later', reason: 'busy' });
    const at = new Date(Date.now() + 3 * 60 * 60 * 1000);
    expect((await tool(s, 'run_action', { node_id: 'later', callback_at: at.toISOString() })).ok).toBe(true);
    const reminder = await ReminderModel.findOne({ lead_id: new Types.ObjectId(lead) }).lean();
    expect(reminder).toMatchObject({ entity_type: 'HOST_LEAD', title: 'Call back', assigned_to: manager.id, created_by: manager.id });
    expect(reminder?.due_at.toISOString()).toBe(at.toISOString());

    expect(await tool(s, 'read_data', { source: 'lead_stage' })).toMatchObject({ ok: true, value: { lead_status: 'Qualified' } });

    await new Promise((resolve) => setTimeout(resolve, 200));
    const events = await CallEventModel.find({ log_id: log, kind: 'WORKFLOW' }).sort({ created_at: 1 }).lean();
    expect(events.map((e) => e.message)).toEqual(
      expect.arrayContaining([
        '1 dynamic workflow(s) offered: Host check-in',
        'Entered workflow "Host check-in"',
        'Moved to qualify (action): still hosting',
        'Ran set_lead_stage: Lead stage is now Qualified',
        'Read lead_stage',
      ])
    );
    expect(events.every((e) => e.provider === 'VOBIZ' && e.mode === 'AI')).toBe(true);
  });

  it('changes nothing when the call owner is not active CRM staff, or the stage would go back', async () => {
    const lead = await richHost();
    const member = await staff('Member', ['USER']);
    await callWorkflowService.save(input(), manager.id);
    const [saved] = await callWorkflowService.activeForCall();
    const asMember = (await CallWorkflowSession.load({ log_id: await callLog(lead, member.id), provider: 'VOBIZ', entity_type: 'HOST_LEAD', lead_id: lead, agent_id: member.id })) as CallWorkflowSession;
    await tool(asMember, 'enter_workflow', { workflow_id: saved.id });
    expect(await tool(asMember, 'run_action', { node_id: 'qualify' })).toEqual({ ok: false, error: 'The call owner is not active CRM staff, so the AI cannot change this lead.' });
    expect((await HostLeadModel.findById(lead).lean())?.lead_status).toBe('Contacted');

    await HostLeadModel.updateOne({ _id: lead }, { $set: { lead_status: 'Negotiation' } });
    const asOwner = (await CallWorkflowSession.load({ log_id: await callLog(lead, manager.id), provider: 'VOBIZ', entity_type: 'HOST_LEAD', lead_id: lead, agent_id: manager.id })) as CallWorkflowSession;
    await tool(asOwner, 'enter_workflow', { workflow_id: saved.id });
    const back = await tool(asOwner, 'run_action', { node_id: 'qualify' });
    expect(back.ok).toBe(false);
    expect(String(back.error)).toContain('A lead only moves forward');
    expect((await HostLeadModel.findById(lead).lean())?.lead_status).toBe('Negotiation');
  });

  it('offers nothing to a call when no workflow is active', async () => {
    await callWorkflowService.save(input({ is_active: false }), manager.id);
    expect(await CallWorkflowSession.load({ log_id: new Types.ObjectId().toString(), provider: 'VOBIZ', entity_type: 'HOST_LEAD', lead_id: new Types.ObjectId().toString(), agent_id: manager.id })).toBeNull();
  });
});

const CallWorkflowModelCount = () => callWorkflowService.list().then((rows) => rows.length);
