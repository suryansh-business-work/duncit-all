import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { logs } from '@observability/log';
import { crmService } from '@modules/crm/crm/crm.service';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { namesForNote, unlinkHostFromVenues } from '../../leadMove.linked';
import { leadMoveResolvers } from '../../leadMove.resolver';
import type { MoveInput, MoveResult } from '../../leadMove.service';

/**
 * Move leads when something is wrong, on a real database: a request with
 * nothing in it, a lead the target type will not take, two people moving the
 * same lead, a write that fails — the lead stays where it was every time, and
 * the person is told something they can act on. Then leads and links stored
 * without the fields the CRM normally writes.
 */

const manager = makeContext({ id: new Types.ObjectId().toString(), roles: ['CRM_MANAGER'] });
const move = (input: Partial<MoveInput>) => leadMoveResolvers.Mutation.moveCrmLeads(null, { input: input as MoveInput }, manager) as Promise<MoveResult>;
const toHost = (id: string) => move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [id] });

const venueLead = async () => {
  const venue = await crmService.createVenueLead({ venue_name: 'Clay Studio', city: 'Pune', full_address: '12 Lane, Baner', contacts: [] });
  return String(venue?.id);
};
/** A lead as an import or an older build may have left it: no name, no status, no dates. */
const bareVenue = async (fields: Record<string, unknown> = {}) => {
  const { insertedId } = await VenueLeadModel.collection.insertOne({ ...fields });
  return String(insertedId);
};
const duplicateKey = () => Object.assign(new Error('E11000 duplicate key error collection'), { code: 11000 });
const failCreate = (error: unknown) => jest.spyOn(HostLeadModel, 'create').mockRejectedValueOnce(error);
const stillAVenue = async (id: string) => {
  expect(await VenueLeadModel.exists({ _id: id })).not.toBeNull();
  expect(await HostLeadModel.exists({ _id: id })).toBeNull();
};

let logged: jest.SpyInstance;
beforeEach(() => {
  logged = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('moveCrmLeads refuses a request with nothing in it', () => {
  it.each([
    ['no lead type', {}, 'from: "" is not a CRM lead type.'],
    ['no target type', { from: 'HOST_LEAD' }, 'to: "" is not a CRM lead type.'],
    ['no leads', { from: 'HOST_LEAD', to: 'VENUE_LEAD' }, 'Pick at least one lead to move.'],
  ])('%s', async (_case, input, message) => {
    await expect(move(input as Partial<MoveInput>)).rejects.toMatchObject({ message, extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('a move that fails leaves the lead where it was', () => {
  it('names what the target type needs when the lead does not have it', async () => {
    const id = await bareVenue({ city: 'Pune' });
    const out = await toHost(id);
    expect(out).toMatchObject({ moved: 0, failed: 1 });
    expect(out.rows[0]).toMatchObject({ lead_id: id, outcome: 'FAILED', reason: 'The lead is missing what a lead of this type needs: host_name.' });
    await stillAVenue(id);
  });

  it('passes on a refusal written for a person', async () => {
    const id = await venueLead();
    failCreate(new GraphQLError('Host leads are closed for today.'));
    expect((await toHost(id)).rows[0]).toMatchObject({ outcome: 'FAILED', reason: 'Host leads are closed for today.' });
    await stillAVenue(id);
  });

  it('says to try again for anything else, and keeps the detail in the log', async () => {
    const id = await venueLead();
    const error = new Error('disk is full');
    failCreate(error);
    const out = await toHost(id);
    expect(out.rows[0]).toMatchObject({ outcome: 'FAILED', reason: 'The lead could not be moved. Try again.' });
    expect(logged).toHaveBeenCalledWith('crm-lead-move', 'move', expect.objectContaining({ error, from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_id: id }));
    await stillAVenue(id);
  });

  it('moves the other leads of the same request', async () => {
    const [first, second] = [await venueLead(), await venueLead()];
    failCreate(new Error('disk is full'));
    const out = await move({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [first, second] });
    expect(out).toMatchObject({ moved: 1, failed: 1 });
    await stillAVenue(first);
    expect(await HostLeadModel.findById(second).lean()).toMatchObject({ host_name: 'Clay Studio' });
  });
});

describe('two people moving the same lead', () => {
  it('reports it as skipped once the other move is in', async () => {
    const id = await venueLead();
    jest.spyOn(HostLeadModel, 'create').mockImplementationOnce((async () => {
      await HostLeadModel.collection.insertOne({ _id: new Types.ObjectId(id), host_name: 'Clay Studio' });
      throw duplicateKey();
    }) as unknown as typeof HostLeadModel.create);
    const out = await toHost(id);
    expect(out).toMatchObject({ moved: 0, skipped: 1, failed: 0 });
    expect(out.rows[0]).toMatchObject({ name: 'Clay Studio', outcome: 'SKIPPED', reason: 'Already one of the host leads.' });
    expect(await HostLeadModel.countDocuments({ _id: id })).toBe(1);
  });

  it('asks to try again while the other move is still running', async () => {
    const id = await venueLead();
    failCreate(duplicateKey());
    expect((await toHost(id)).rows[0]).toMatchObject({ outcome: 'FAILED', reason: 'Someone else is moving this lead right now. Try again in a moment.' });
    await stillAVenue(id);
  });
});

describe('leads and links stored without the usual fields', () => {
  it('lists a bare lead with blanks, so the picker can still show it', async () => {
    const id = await bareVenue({ city: null, area: null, lead_status: null, assigned_to: null });
    const page = await leadMoveResolvers.Query.crmLeadsToMove(null, { entity_type: 'VENUE_LEAD' }, manager);
    expect(page.rows).toEqual([
      { id, entity_type: 'VENUE_LEAD', name: '', city: '', area: '', lead_status: '', assigned_to: '', quality_score: null, created_at: null },
    ]);
  });

  it('says nothing about records left behind when there are none', async () => {
    const host = await crmService.createHostLead({ host_name: 'Run Club', city: 'Pune', contacts: [] });
    const out = await move({ from: 'HOST_LEAD', to: 'COMMUNITY_LEAD', lead_ids: [String(host?.id)] });
    expect(out.moved).toBe(1);
    const community = await CommunityLeadModel.findById(host?.id).lean<{ notes?: string }>();
    expect(community?.notes).toContain('Moved from Host lead to Community lead');
    expect(community?.notes).not.toContain('Not shown on');
  });

  it('drops an unnamed venue from the note about unlinked hosts, and still unlinks it', async () => {
    const hostId = new Types.ObjectId();
    const id = await bareVenue({ city: 'Pune', linked_host_ids: [hostId] });
    expect(await unlinkHostFromVenues(hostId)).toEqual([]);
    expect((await VenueLeadModel.findById(id).lean())?.linked_host_ids).toEqual([]);
  });

  it('names categories and hosts for the note, blank for one stored without a name', async () => {
    const category = await CategoryModel.collection.insertOne({ name: 'Pottery', slug: 'pottery' });
    const unnamedCategory = await CategoryModel.collection.insertOne({ slug: 'unnamed' });
    const host = await crmService.createHostLead({ host_name: 'Run Club', city: 'Pune', contacts: [] });
    const unnamedHost = await HostLeadModel.collection.insertOne({ city: 'Pune' });
    const source = {
      category_ids: [category.insertedId, unnamedCategory.insertedId],
      sub_category_ids: 'not a list',
      linked_host_ids: [host?.id, unnamedHost.insertedId],
    };
    expect(await namesForNote(source, () => false)).toEqual({
      [String(category.insertedId)]: 'Pottery',
      [String(unnamedCategory.insertedId)]: '',
      [String(host?.id)]: 'Run Club',
      [String(unnamedHost.insertedId)]: '',
    });
    expect(await namesForNote({}, () => true)).toEqual({});
  });
});
