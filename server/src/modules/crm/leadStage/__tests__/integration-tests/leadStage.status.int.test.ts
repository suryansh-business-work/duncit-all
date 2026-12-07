import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { crmService } from '@modules/crm/crm/crm.service';
import { CreatorLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { prospectLeadService } from '@modules/crm/prospectLead/prospectLead.service';
import { LeadStageModel } from '../../leadStage.model';
import { leadStageResolvers } from '../../leadStage.resolver';
import { leadStageService } from '../../leadStage.service';

/**
 * A lead only moves forward through its pipeline, on a real database: the
 * post-call screen's status read and move, and every lead update, refuse a stage
 * before the one the lead is in — and a move never overwrites a change made
 * meanwhile.
 */

const manager = makeContext({ id: new Types.ObjectId().toString(), roles: ['CRM_MANAGER'] });
type State = { entity_type: string; id: string; lead_status: string; stages: { name: string; outcome: string; allowed: boolean }[] };

const read = async (id: string, ctx = manager) => leadStageResolvers.Query.crmLeadStatus(null, { entity_type: 'HOST_LEAD', id }, ctx) as Promise<State>;
const move = async (id: string, lead_status: string, ctx = manager) =>
  leadStageResolvers.Mutation.setCrmLeadStatus(null, { entity_type: 'HOST_LEAD', id, lead_status }, ctx) as Promise<State>;
const host = async (lead_status?: string) => String((await HostLeadModel.create({ host_name: 'Asha', ...(lead_status ? { lead_status } : {}) }))._id);
const stored = async (id: string) => (await HostLeadModel.findById(id).lean())?.lead_status;

beforeAll(() => Promise.all([LeadStageModel.init(), HostLeadModel.init(), CreatorLeadModel.init()]), 60_000);
beforeEach(() => {
  leadStageService.forget('HOST_LEAD');
  leadStageService.forget('CREATOR_LEAD');
});
afterEach(() => jest.restoreAllMocks());

describe('crmLeadStatus', () => {
  it('lists every stage in funnel order, the ones before the lead’s own not allowed', async () => {
    const state = await read(await host('Follow-up'));
    expect(state).toMatchObject({ entity_type: 'HOST_LEAD', lead_status: 'Follow-up' });
    expect(state.stages.map((s) => [s.name, s.allowed])).toEqual([
      ['New', false],
      ['Contacted', false],
      ['Qualified', false],
      ['Follow-up', true],
      ['Negotiation', true],
      ['Won', true],
      ['Lost', true],
    ]);
    expect(state.stages.at(-2)).toMatchObject({ name: 'Won', outcome: 'WON' });
  });

  it('allows every stage for a lead in the first stage or in a status that left the list', async () => {
    expect((await read(await host('New'))).stages.every((s) => s.allowed)).toBe(true);
    expect((await read(await host('Archived'))).stages.every((s) => s.allowed)).toBe(true);
  });

  it('answers NOT_FOUND for a lead that does not exist', async () => {
    await expect(read(new Types.ObjectId().toString())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('is for CRM managers only', async () => {
    const id = await host('New');
    await expect(read(id, makeContext({ roles: ['CRM_EXECUTIVE'] }))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});

describe('setCrmLeadStatus', () => {
  it('moves the lead forward, writing its stage name as stored, and answers the new choices', async () => {
    const id = await host('New');
    const state = await move(id, '  contacted ');
    expect(state.lead_status).toBe('Contacted');
    expect(state.stages.find((s) => s.name === 'New')?.allowed).toBe(false);
    expect(await stored(id)).toBe('Contacted');
  });

  it('refuses a stage before the lead’s own and leaves the lead as it was', async () => {
    const id = await host('Negotiation');
    await expect(move(id, 'Contacted')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT', reason: 'EARLIER_STAGE', field: 'lead_status' } });
    expect(await stored(id)).toBe('Negotiation');
  });

  it('writes nothing when the lead is already in that stage', async () => {
    const id = await host('Qualified');
    const write = jest.spyOn(HostLeadModel, 'findOneAndUpdate');
    expect((await move(id, 'qualified')).lead_status).toBe('Qualified');
    expect(write).not.toHaveBeenCalled();
  });

  it('moves a lead saved without a status to any stage', async () => {
    const id = String((await HostLeadModel.collection.insertOne({ host_name: 'Old' })).insertedId);
    expect((await move(id, 'Won')).lead_status).toBe('Won');
    expect(await stored(id)).toBe('Won');
  });

  it('refuses a blank stage and one that is not in the pipeline', async () => {
    const id = await host('New');
    await expect(move(id, '  ')).rejects.toMatchObject({ extensions: { reason: 'STAGE_REQUIRED' } });
    await expect(move(id, 'Dreaming')).rejects.toMatchObject({ extensions: { reason: 'UNKNOWN_STAGE' } });
    expect(await stored(id)).toBe('New');
  });

  it('answers CONFLICT, never overwriting, when the lead changed after it was checked', async () => {
    const id = await host('New');
    jest.spyOn(HostLeadModel, 'findOneAndUpdate').mockReturnValueOnce({ lean: async () => null } as never);
    await expect(move(id, 'Contacted')).rejects.toMatchObject({ extensions: { code: 'CONFLICT', reason: 'STATUS_CHANGED' } });
  });

  it('only moves the lead when it still holds the status that was checked', async () => {
    const id = await host('New');
    const write = jest.spyOn(HostLeadModel, 'findOneAndUpdate');
    await move(id, 'Won');
    expect(write.mock.calls[0][0]).toEqual({ _id: id, lead_status: 'New' });
  });

  it('answers NOT_FOUND for a lead that does not exist, and is for CRM managers only', async () => {
    await expect(move(new Types.ObjectId().toString(), 'Won')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(move(await host('New'), 'Won', makeContext({ roles: ['CRM_EXECUTIVE'] }))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});

describe('every lead update moves forward only', () => {
  it('refuses saving a host lead back into an earlier stage', async () => {
    const id = await host('Won');
    await expect(crmService.updateHostLead(id, { host_name: 'Asha', lead_status: 'New' })).rejects.toMatchObject({ extensions: { reason: 'EARLIER_STAGE' } });
    expect(await stored(id)).toBe('Won');
  });

  it('saves the same stage, a later one, or no status at all', async () => {
    const id = await host('Contacted');
    await crmService.updateHostLead(id, { host_name: 'Asha', lead_status: 'Contacted' });
    await crmService.updateHostLead(id, { host_name: 'Asha B' });
    expect(await stored(id)).toBe('Contacted');
    await crmService.updateHostLead(id, { host_name: 'Asha', lead_status: 'Negotiation' });
    expect(await stored(id)).toBe('Negotiation');
  });

  it('applies to creator and community leads too', async () => {
    const created = await prospectLeadService.create('CREATOR_LEAD', { creator_name: 'Ravi', lead_status: 'Negotiation' });
    await expect(prospectLeadService.update('CREATOR_LEAD', String(created.id), { creator_name: 'Ravi', lead_status: 'New' })).rejects.toMatchObject({
      extensions: { reason: 'EARLIER_STAGE' },
    });
  });

  it('answers NOT_FOUND when the lead to update is gone', async () => {
    await expect(crmService.updateHostLead(new Types.ObjectId().toString(), { host_name: 'Asha', lead_status: 'Won' })).rejects.toMatchObject({
      extensions: { code: 'NOT_FOUND' },
    });
  });
});
