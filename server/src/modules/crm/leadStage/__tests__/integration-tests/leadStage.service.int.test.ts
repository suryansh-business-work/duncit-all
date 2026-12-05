import { HOST_LEAD_STATUSES, VENUE_LEAD_STATUSES } from '@modules/crm/crm/crm.constants';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { crmService } from '@modules/crm/crm/crm.service';
import { prospectLeadService } from '@modules/crm/prospectLead/prospectLead.service';
import { LeadStageModel } from '../../leadStage.model';
import { leadStageService } from '../../leadStage.service';

/**
 * Lead stages on a real database: each type's first read writes its built-in
 * list once, a lead may only be saved in one of its type's stages, and the
 * CRM's config, forms and conversion analytics read the list as it is now.
 */

beforeAll(() => Promise.all([LeadStageModel.init(), HostLeadModel.init()]), 60_000);
beforeEach(() => {
  for (const type of ['VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'ECOMM_LEAD'] as const) leadStageService.forget(type);
});

const addStage = (entity_type: string, name: string, sort_order: number, outcome = 'OPEN') =>
  LeadStageModel.create({ entity_type, name, name_key: name.toLowerCase(), tone: 'INFO', phase: 'SALES', outcome, probability: 50, sort_order });

describe('the first read of a lead type', () => {
  it('writes the built-in list once, in order, with what each stage means', async () => {
    const stages = await leadStageService.list('VENUE_LEAD');
    expect(stages.map((s) => s.name)).toEqual(VENUE_LEAD_STATUSES);
    expect(stages.map((s) => s.sort_order)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(stages[0]).toMatchObject({ entity_type: 'VENUE_LEAD', outcome: 'OPEN', tone: 'INFO', phase: 'MARKETING', probability: 5, target_days: 2 });
    expect(stages.at(-1)).toMatchObject({ name: 'Lost', outcome: 'LOST', probability: 0, target_days: null });
    await leadStageService.list('VENUE_LEAD');
    expect(await LeadStageModel.countDocuments({ entity_type: 'VENUE_LEAD' })).toBe(VENUE_LEAD_STATUSES.length);
  });

  it('seeds once when two servers read at the same moment', async () => {
    await Promise.all([leadStageService.list('HOST_LEAD'), leadStageService.list('HOST_LEAD'), leadStageService.list('HOST_LEAD')]);
    expect(await LeadStageModel.countDocuments({ entity_type: 'HOST_LEAD' })).toBe(HOST_LEAD_STATUSES.length);
  });

  it('keeps each type’s list apart', async () => {
    await addStage('CREATOR_LEAD', 'Pitched', 0);
    await addStage('CREATOR_LEAD', 'Signed', 1, 'WON');
    expect(await leadStageService.names('CREATOR_LEAD')).toEqual(['Pitched', 'Signed']);
    expect(await leadStageService.names('COMMUNITY_LEAD')).toEqual(HOST_LEAD_STATUSES);
  });

  it('reports a database failure instead of hiding it', async () => {
    const insert = jest.spyOn(LeadStageModel, 'insertMany').mockRejectedValueOnce(Object.assign(new Error('disk full'), { code: 13 }));
    await expect(leadStageService.list('ECOMM_LEAD')).rejects.toThrow('disk full');
    insert.mockRestore();
  });
});

describe('a stage stored without its optional fields', () => {
  it('reads as blank text, a 0% chance and no days limit', async () => {
    await LeadStageModel.collection.insertMany([
      { entity_type: 'ECOMM_LEAD', name: 'Listed', name_key: 'listed', tone: 'INFO', phase: 'SALES', outcome: 'OPEN', sort_order: 0 },
      { entity_type: 'ECOMM_LEAD', name: 'Selling', name_key: 'selling', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON', sort_order: 1 },
    ]);
    expect((await leadStageService.list('ECOMM_LEAD'))[0]).toMatchObject({ name: 'Listed', description: '', exit_criteria: '', probability: 0, target_days: null });
  });
});

describe('the short cache', () => {
  it('serves a warm read without the database, and forget makes the next read fresh', async () => {
    await leadStageService.cached('HOST_LEAD');
    await LeadStageModel.updateOne({ entity_type: 'HOST_LEAD', name: 'New' }, { $set: { name: 'Fresh', name_key: 'fresh' } });
    expect((await leadStageService.cached('HOST_LEAD'))[0].name).toBe('New');
    leadStageService.forget('HOST_LEAD');
    expect((await leadStageService.cached('HOST_LEAD'))[0].name).toBe('Fresh');
  });

  it('reads again once the cache is older than it trusts', async () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    await leadStageService.cached('HOST_LEAD');
    await LeadStageModel.updateOne({ entity_type: 'HOST_LEAD', name: 'New' }, { $set: { name: 'Later', name_key: 'later' } });
    now.mockReturnValue(1_000_000 + 31_000);
    expect((await leadStageService.cached('HOST_LEAD'))[0].name).toBe('Later');
    now.mockRestore();
  });
});

describe('resolveStatus', () => {
  it('starts a new lead with no status in the first open stage', async () => {
    await addStage('CREATOR_LEAD', 'Signed', 0, 'WON');
    await addStage('CREATOR_LEAD', 'Pitched', 1);
    expect(await leadStageService.resolveStatus('CREATOR_LEAD', '  ', 'CREATE')).toBe('Pitched');
    expect(await leadStageService.resolveStatus('HOST_LEAD', undefined, 'CREATE')).toBe('New');
  });

  it('leaves an update without a status alone', async () => {
    expect(await leadStageService.resolveStatus('HOST_LEAD', null, 'UPDATE')).toBeUndefined();
  });

  it('stores the stage’s own spelling whatever case was sent', async () => {
    expect(await leadStageService.resolveStatus('HOST_LEAD', ' follow-UP ', 'UPDATE')).toBe('Follow-up');
  });

  it('accepts a stage added a moment ago on another server, past the warm cache', async () => {
    await leadStageService.cached('HOST_LEAD');
    await addStage('HOST_LEAD', 'Site visit', 9);
    expect(await leadStageService.resolveStatus('HOST_LEAD', 'Site visit', 'UPDATE')).toBe('Site visit');
  });

  it('refuses a status that is not one of the type’s stages, naming the ones that are', async () => {
    await expect(leadStageService.resolveStatus('VENUE_LEAD', 'Qualified', 'CREATE')).rejects.toMatchObject({
      message: '"Qualified" is not a stage of this lead type. Use one of: New, Contacted, Follow-up, Negotiation, Won, Lost.',
      extensions: { code: 'BAD_USER_INPUT', reason: 'UNKNOWN_STAGE', field: 'lead_status' },
    });
  });

  it('falls back to the first stage of a list with no open stage', async () => {
    await addStage('ECOMM_LEAD', 'Closed', 0, 'WON');
    expect(await leadStageService.resolveStatus('ECOMM_LEAD', '', 'CREATE')).toBe('Closed');
  });
});

describe('withStatus', () => {
  it('sets the stored spelling, and drops a blank status from an update', async () => {
    expect(await leadStageService.withStatus('HOST_LEAD', { host_name: 'A', lead_status: 'won' }, 'UPDATE')).toEqual({ host_name: 'A', lead_status: 'Won' });
    expect(await leadStageService.withStatus('HOST_LEAD', { host_name: 'A', lead_status: '' }, 'UPDATE')).toEqual({ host_name: 'A' });
    expect(await leadStageService.withStatus('HOST_LEAD', { host_name: 'A' }, 'CREATE')).toEqual({ host_name: 'A', lead_status: 'New' });
  });
});

describe('leadCounts and outcomeNames', () => {
  it('counts the leads in every stored status in one read', async () => {
    await HostLeadModel.create([
      { host_name: 'A', lead_status: 'New' },
      { host_name: 'B', lead_status: 'New' },
      { host_name: 'C', lead_status: 'Won' },
    ]);
    const counts = await leadStageService.leadCounts('HOST_LEAD');
    expect([counts.get('New'), counts.get('Won'), counts.get('Lost')]).toEqual([2, 1, undefined]);
  });

  it('counts a lead stored with no status under an empty name', async () => {
    await HostLeadModel.collection.insertOne({ host_name: 'Old', lead_status: null });
    expect((await leadStageService.leadCounts('HOST_LEAD')).get('')).toBe(1);
  });

  it('names the Won and Lost stages as configured now', async () => {
    await addStage('COMMUNITY_LEAD', 'Talking', 0);
    await addStage('COMMUNITY_LEAD', 'Partnered', 1, 'WON');
    await addStage('COMMUNITY_LEAD', 'Declined', 2, 'LOST');
    await addStage('COMMUNITY_LEAD', 'Ghosted', 3, 'LOST');
    expect(await leadStageService.outcomeNames('COMMUNITY_LEAD')).toEqual({ won: ['Partnered'], lost: ['Declined', 'Ghosted'] });
  });
});

describe('what the CRM reads from the stages', () => {
  it('offers every type’s current stages to the lead forms', async () => {
    await addStage('CREATOR_LEAD', 'Pitched', 0);
    await addStage('CREATOR_LEAD', 'Signed', 1, 'WON');
    const config = await crmService.config();
    expect(config).toMatchObject({ venue_lead_statuses: VENUE_LEAD_STATUSES, host_lead_statuses: HOST_LEAD_STATUSES, creator_lead_statuses: ['Pitched', 'Signed'] });
    expect(config.ecomm_lead_statuses).toEqual(HOST_LEAD_STATUSES);
    expect(config.community_lead_statuses).toEqual(HOST_LEAD_STATUSES);
  });

  it('saves a new lead in the first stage, and refuses a status that is not a stage', async () => {
    const lead = await crmService.createHostLead({ host_name: 'Riya' });
    expect(lead?.lead_status).toBe('New');
    await expect(crmService.createHostLead({ host_name: 'Riya', lead_status: 'Maybe' })).rejects.toMatchObject({ extensions: { reason: 'UNKNOWN_STAGE' } });
  });

  it('holds creator and community leads to their own stages', async () => {
    await addStage('CREATOR_LEAD', 'Pitched', 0);
    await addStage('CREATOR_LEAD', 'Signed', 1, 'WON');
    const created = await prospectLeadService.create('CREATOR_LEAD', { creator_name: 'Kabir' });
    expect(created?.lead_status).toBe('Pitched');
    await expect(prospectLeadService.update('CREATOR_LEAD', String(created?.id), { lead_status: 'Negotiation' })).rejects.toMatchObject({ extensions: { reason: 'UNKNOWN_STAGE' } });
    const moved = await prospectLeadService.update('CREATOR_LEAD', String(created?.id), { lead_status: 'signed' });
    expect(moved?.lead_status).toBe('Signed');
  });
});
