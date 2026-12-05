/**
 * Saving a lead type's stages on a real database, with the change log wired as
 * the server wires it: renamed stages take their leads, removed stages move
 * theirs where the user says, two stages can swap names, nothing is written when
 * the list or a move is wrong, every moved lead is in its history — and the
 * funnel reads that history back.
 */
import '@modules/platform/tableChangeLog/tableChangeLog.register';
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { requestIdentity } from '@observability/requestIdentity';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { TableChangeLogModel } from '@modules/platform/tableChangeLog/tableChangeLog.model';
import { LeadStageModel } from '../../leadStage.model';
import { leadStageService } from '../../leadStage.service';
import { MAX_LEADS_MOVED } from '../../leadStage.save';
import { leadFunnelAi } from '../../leadFunnel.ai';
import { leadStageResolvers } from '../../leadStage.resolver';
import type { StageDraft } from '../../leadStage.rules';

const managerId = new Types.ObjectId().toString();
const manager = makeContext({ id: managerId, roles: ['CRM_MANAGER'] });
type Saved = Array<{ id: string; name: string; lead_count: number; sort_order: number; outcome: string; probability: number }>;

/** Runs as the signed-in manager, so the change log records the writes. */
const asManager = <T>(fn: () => Promise<T>) => requestIdentity.run({ user: { id: managerId, roles: ['CRM_MANAGER'] } }, fn);
const save = (stages: StageDraft[], reassign?: { from: string; to: string }[], ctx = manager) =>
  asManager(() => leadStageResolvers.Mutation.saveCrmLeadStages(null, { input: { entity_type: 'HOST_LEAD', stages, reassign } }, ctx) as Promise<Saved>);
const current = () => leadStageResolvers.Query.crmLeadStages(null, { entity_type: 'HOST_LEAD' }, manager) as Promise<Saved>;
const statuses = async () => (await HostLeadModel.find().sort({ host_name: 1 }).lean()).map((l) => [l.host_name, l.lead_status]);

/** The saved list as drafts the editor would send back. */
const drafts = (stages: Saved): StageDraft[] =>
  stages.map((s) => ({ id: s.id, name: s.name, tone: 'PRIMARY', phase: 'SALES', outcome: s.outcome, probability: s.outcome === 'OPEN' ? 40 : null, target_days: null }));

async function changeRows(count: number) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if ((await TableChangeLogModel.countDocuments({ field: 'lead_status' })) >= count) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return TableChangeLogModel.find({ field: 'lead_status' }).sort({ created_at: 1 }).lean();
}

beforeAll(() => Promise.all([LeadStageModel.init(), HostLeadModel.init(), TableChangeLogModel.init()]), 60_000);
beforeEach(async () => {
  leadStageService.forget('HOST_LEAD');
  await HostLeadModel.create([
    { host_name: 'A', lead_status: 'New' },
    { host_name: 'B', lead_status: 'Qualified' },
    { host_name: 'C', lead_status: 'Qualified' },
    { host_name: 'D', lead_status: 'Lost' },
  ]);
});

describe('saveCrmLeadStages', () => {
  it('saves the order and fields, and answers each stage with its leads', async () => {
    const before = drafts(await current());
    const reordered = [before[0], { ...before[2], description: ' Fits Duncit ', target_days: 10 }, before[1], ...before.slice(3)];
    const saved = await save(reordered);
    expect(saved.map((s) => [s.name, s.sort_order, s.lead_count])).toEqual([
      ['New', 0, 1],
      ['Qualified', 1, 2],
      ['Contacted', 2, 0],
      ['Follow-up', 3, 0],
      ['Negotiation', 4, 0],
      ['Won', 5, 0],
      ['Lost', 6, 1],
    ]);
    expect(await LeadStageModel.findOne({ entity_type: 'HOST_LEAD', name: 'Qualified' }).lean()).toMatchObject({ description: 'Fits Duncit', target_days: 10 });
  });

  it('moves the leads of a renamed stage to its new name, each in its own history', async () => {
    const stages = drafts(await current());
    stages[2] = { ...stages[2], name: 'Good fit' };
    await save(stages);
    expect(await statuses()).toEqual([
      ['A', 'New'],
      ['B', 'Good fit'],
      ['C', 'Good fit'],
      ['D', 'Lost'],
    ]);
    const rows = await changeRows(2);
    expect(rows.map((r) => [r.old_value, r.new_value, String(r.actor_user_id)])).toEqual([
      ['Qualified', 'Good fit', managerId],
      ['Qualified', 'Good fit', managerId],
    ]);
  });

  it('lets two stages swap names in one save, their leads swapping with them', async () => {
    const stages = drafts(await current());
    const [newStage, contacted] = [stages[0], stages[1]];
    stages[0] = { ...newStage, name: 'Contacted' };
    stages[1] = { ...contacted, name: 'New' };
    await HostLeadModel.create({ host_name: 'E', lead_status: 'Contacted' });
    const saved = await save(stages);
    expect(saved.slice(0, 2).map((s) => [s.id, s.name, s.lead_count])).toEqual([
      [newStage.id, 'Contacted', 1],
      [contacted.id, 'New', 1],
    ]);
    expect(await statuses()).toContainEqual(['A', 'Contacted']);
    expect(await statuses()).toContainEqual(['E', 'New']);
  });

  it('moves the leads of a removed stage where the user says', async () => {
    const stages = drafts(await current()).filter((s) => s.name !== 'Qualified');
    const saved = await save(stages, [{ from: 'qualified', to: 'follow-up' }]);
    expect(saved.map((s) => s.name)).not.toContain('Qualified');
    expect(saved.find((s) => s.name === 'Follow-up')?.lead_count).toBe(2);
    expect(await LeadStageModel.countDocuments({ entity_type: 'HOST_LEAD', name: 'Qualified' })).toBe(0);
  });

  it('removes a stage with no leads without asking where they go', async () => {
    const stages = drafts(await current()).filter((s) => s.name !== 'Negotiation');
    expect((await save(stages)).map((s) => s.name)).not.toContain('Negotiation');
  });

  it('keeps the leads of a stage removed and added again under the same name', async () => {
    const stages = drafts(await current()).map((s) => (s.name === 'Qualified' ? { ...s, id: null } : s));
    const saved = await save(stages);
    const qualified = saved.find((s) => s.name === 'Qualified');
    expect(qualified?.lead_count).toBe(2);
    expect(qualified?.id).not.toBe(stages.find((s) => s.name === 'Qualified')?.id);
  });

  it('moves leads to the new spelling when a removed stage comes back with other capitals', async () => {
    const stages = drafts(await current()).map((s) => (s.name === 'Qualified' ? { ...s, id: null, name: 'QUALIFIED' } : s));
    await save(stages);
    expect(await statuses()).toContainEqual(['B', 'QUALIFIED']);
  });

  it('adds a new stage with the next place in the list', async () => {
    const stages = drafts(await current());
    stages.splice(3, 0, { id: null, name: 'Site visit', tone: 'ACCENT', phase: 'SALES', outcome: 'OPEN', probability: 55, target_days: 3 });
    const saved = await save(stages);
    expect(saved[3]).toMatchObject({ name: 'Site visit', sort_order: 3, probability: 55, lead_count: 0 });
  });

  it('refuses to drop a stage that has leads until the user says where they go, and writes nothing', async () => {
    const stages = drafts(await current()).filter((s) => s.name !== 'Qualified' && s.name !== 'Lost');
    stages.push({ id: null, name: 'Closed lost', tone: 'ERROR', phase: 'SALES', outcome: 'LOST' });
    await expect(save(stages, [{ from: 'Lost', to: 'Nowhere' }])).rejects.toMatchObject({
      message: 'These stages still have leads; pick the stage their leads move to: Qualified (2), Lost (1).',
      extensions: { code: 'BAD_USER_INPUT', reason: 'STAGE_HAS_LEADS', stages: ['Qualified (2)', 'Lost (1)'] },
    });
    expect((await current()).map((s) => s.name)).toContain('Qualified');
    expect(await statuses()).toContainEqual(['B', 'Qualified']);
  });

  it('refuses a stage id from another list', async () => {
    const stages = drafts(await current());
    stages[0] = { ...stages[0], id: new Types.ObjectId().toString() };
    await expect(save(stages)).rejects.toMatchObject({ extensions: { reason: 'UNKNOWN_STAGE_ID' } });
  });

  it('refuses a list that breaks the rules, with every issue', async () => {
    const stages = drafts(await current()).filter((s) => s.outcome !== 'WON');
    await expect(save(stages)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', reason: 'INVALID_STAGES', issues: [{ code: 'WON_COUNT', index: null, message: 'Exactly one stage must be the Won stage.' }] },
    });
  });

  it('refuses a save that would move more leads than one save may', async () => {
    await HostLeadModel.collection.insertMany(Array.from({ length: MAX_LEADS_MOVED }, (_, i) => ({ host_name: `Bulk ${i}`, lead_status: 'New' })));
    const stages = drafts(await current());
    stages[0] = { ...stages[0], name: 'Fresh' };
    await expect(save(stages)).rejects.toMatchObject({ extensions: { reason: 'TOO_MANY_LEADS' } });
    expect(await HostLeadModel.countDocuments({ lead_status: 'Fresh' })).toBe(0);
    expect((await current())[0].name).toBe('New');
  }, 60_000);

  it('is for CRM managers and super admins only', async () => {
    const stages = drafts(await current());
    await expect(save(stages, undefined, makeContext({ roles: ['CRM_EXECUTIVE'] }))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(save(stages, undefined, makeContext())).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    await expect(leadStageResolvers.Query.crmLeadStages(null, { entity_type: 'HOST_LEAD' }, makeContext({ roles: ['USER'] }))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});

describe('the funnel after stages change', () => {
  it('reads the moves the save logged as each lead’s history', async () => {
    const stages = drafts(await current());
    stages[2] = { ...stages[2], name: 'Good fit' };
    await save(stages);
    await changeRows(2);
    const funnel = await leadStageResolvers.Query.crmLeadFunnel(null, { input: { entity_type: 'HOST_LEAD' } }, manager);
    const goodFit = funnel.stages.find((s) => s.name === 'Good fit');
    expect(goodFit).toMatchObject({ current: 2, reached: 2 });
    // Both left Qualified (their old name, now no stage) when the save ran.
    expect(goodFit?.samples).toBe(0);
    expect(funnel.totals).toMatchObject({ leads: 4, lost: 1, open: 3, unstaged: 0 });
    expect(funnel.by_type).toEqual([expect.objectContaining({ entity_type: 'HOST_LEAD', leads: 4, truncated: false })]);
  });

  it('folds every lead type into one funnel when no type is named', async () => {
    const funnel = await leadStageResolvers.Query.crmLeadFunnel(null, { input: null }, manager);
    expect(funnel.entity_type).toBeNull();
    expect(funnel.by_type.map((t) => t.entity_type)).toEqual(['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD']);
    expect(funnel.totals.leads).toBe(4);
    expect(funnel.stages.at(-1)?.name).toBe('Won');
  });

  it('is for CRM managers and super admins only', async () => {
    expect(() => leadStageResolvers.Query.crmLeadFunnel(null, {}, makeContext({ roles: ['CRM_EXECUTIVE'] }))).toThrow('Access Denied');
    expect(() => leadStageResolvers.Mutation.crmLeadFunnelInsights(null, {}, makeContext({ roles: ['CRM_EXECUTIVE'] }))).toThrow('Access Denied');
    expect(() => leadStageResolvers.Mutation.suggestCrmLeadStages(null, { entity_type: 'HOST_LEAD' }, makeContext({ roles: ['CRM_EXECUTIVE'] }))).toThrow('Access Denied');
  });
});

describe('the AI mutations', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads the funnel with the filters given, or every lead when none are', async () => {
    const insight = { summary: 'ok', bottleneck: null, actions: [], risks: [], generated_at: 'now' };
    const insights = jest.spyOn(leadFunnelAi, 'insights').mockResolvedValue(insight);
    expect(await leadStageResolvers.Mutation.crmLeadFunnelInsights(null, { input: { entity_type: 'HOST_LEAD' } }, manager)).toBe(insight);
    await leadStageResolvers.Mutation.crmLeadFunnelInsights(null, { input: null }, manager);
    expect(insights.mock.calls.map(([input]) => input)).toEqual([{ entity_type: 'HOST_LEAD' }, {}]);
  });

  it('asks for a suggestion for the type and goal given', async () => {
    const suggestion = { stages: [], reason: 'r' };
    const suggest = jest.spyOn(leadFunnelAi, 'suggestStages').mockResolvedValue(suggestion);
    expect(await leadStageResolvers.Mutation.suggestCrmLeadStages(null, { entity_type: 'VENUE_LEAD', goal: 'site visit' }, manager)).toBe(suggestion);
    expect(suggest).toHaveBeenCalledWith('VENUE_LEAD', 'site visit');
  });
});
