import mongoose, { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { audienceListService } from '../../../audienceList.service';
import { AudienceMemberModel } from '../../../audienceMember.model';
import { removeAudienceMembers } from '../../crmAudience.removal';
import { crmAudienceResolvers } from '../../crmAudience.resolver';
import { venue, waLead } from '../fixtures';

/** Removing leads from a saved CRM audience, on a real database. */
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const marketer = makeContext({ id: new Types.ObjectId().toString(), roles: ['MARKETING_MANAGER'] });
const member = makeContext({ id: new Types.ObjectId().toString(), roles: ['USER'] });
const BY_NAME = { sort_by: 'name', sort_dir: 'asc' as const };

async function seed(mode: 'LIVE' | 'FIXED' | 'GROWING' = 'LIVE') {
  const venues = [await venue('Alpha'), await venue('Bravo'), await venue('Charlie'), await venue('Delta')];
  const list = await audienceListService.createCrm(
    { name: `${mode} list`, owner: 'Asha', mode, definition: { lead_types: ['VENUE_LEAD', 'WA_USER_LEAD'] } },
    new Types.ObjectId().toString()
  );
  return { listId: String(list.id), venues };
}

const names = async (listId: string) =>
  (await audienceListService.crmMembersTable(listId, true, BY_NAME)).rows.map((row) => row.name);
const ref = (doc: { _id: unknown }) => ({ lead_type: 'VENUE_LEAD' as const, id: String(doc._id) });

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

describe('removing leads from a CRM audience', () => {
  it('takes the ticked leads out of a live list, and a newly matching lead still joins', async () => {
    const { listId, venues } = await seed();

    expect(await removeAudienceMembers(listId, { members: [ref(venues[1]), ref(venues[3])] }, 2, 'u1')).toBe(2);
    await venue('Echo');

    expect(await names(listId)).toEqual(['Alpha', 'Charlie', 'Echo']);
    expect((await audienceListService.crmCounts(listId)).total).toBe(3);
  });

  it('removes rows From to To in the order of the table, across lead types', async () => {
    const { listId } = await seed();
    await waLead('919800000001', { name: 'Bravo two' });

    expect(await removeAudienceMembers(listId, { row_from: 2, row_to: 3, query: BY_NAME }, 2, 'u1')).toBe(2);

    expect(await names(listId)).toEqual(['Alpha', 'Charlie', 'Delta']);
  });

  it('removes every match of the search, and only those', async () => {
    const { listId } = await seed();

    expect(await removeAudienceMembers(listId, { all_matching: true, query: { search: 'lta' } }, 1, 'u1')).toBe(1);

    expect(await names(listId)).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('keeps a removed lead out of a growing list when it next syncs', async () => {
    const { listId, venues } = await seed('GROWING');

    await removeAudienceMembers(listId, { members: [ref(venues[0])] }, 1, 'u1');
    await audienceListService.growAll();

    expect(await names(listId)).toEqual(['Bravo', 'Charlie', 'Delta']);
    expect(await AudienceMemberModel.countDocuments({ list_id: listId, removed: true })).toBe(1);
  });

  it('leaves the removed out of a fixed copy', async () => {
    const { listId, venues } = await seed();
    await removeAudienceMembers(listId, { members: [ref(venues[0])] }, 1, 'u1');

    const copy = await audienceListService.duplicateAsFixed(listId, 'Copy', new Types.ObjectId().toString());

    expect(await names(String(copy.id))).toEqual(['Bravo', 'Charlie', 'Delta']);
  });

  it('removes nothing when the selection no longer holds the number confirmed', async () => {
    const { listId } = await seed();

    await expect(removeAudienceMembers(listId, { all_matching: true }, 3, 'u1')).rejects.toMatchObject(badInput);

    expect((await names(listId)).length).toBe(4);
  });

  it.each([
    ['no first row', { row_to: 2 }],
    ['no last row', { row_from: 2 }],
    ['a first row of zero', { row_from: 0, row_to: 2 }],
    ['a backwards range', { row_from: 3, row_to: 2 }],
    ['nothing picked', {}],
    ['a lead the list does not hold', { members: [{ lead_type: 'HOST_LEAD' as const, id: new Types.ObjectId().toString() }] }],
    ['an id that is not one', { members: [{ lead_type: 'VENUE_LEAD' as const, id: 'x' }] }],
  ])('refuses %s', async (_case, selection) => {
    const { listId } = await seed();

    await expect(removeAudienceMembers(listId, selection, 1, 'u1')).rejects.toMatchObject(badInput);
    expect((await names(listId)).length).toBe(4);
  });

  it('refuses a fixed list, an in-app list and a list that is gone', async () => {
    const { listId } = await seed('FIXED');
    const inApp = await audienceListService.create({ name: 'People', owner: 'Asha' }, new Types.ObjectId().toString());

    await expect(removeAudienceMembers(listId, { all_matching: true }, 4, 'u1')).rejects.toMatchObject(badInput);
    await expect(removeAudienceMembers(String(inApp.id), { all_matching: true }, 1, 'u1')).rejects.toMatchObject(badInput);
    const gone = { extensions: { code: 'NOT_FOUND' } };
    await expect(removeAudienceMembers(new Types.ObjectId().toString(), {}, 1, 'u1')).rejects.toMatchObject(gone);
    await expect(removeAudienceMembers('nope', {}, 1, 'u1')).rejects.toMatchObject(gone);
  });

  it('is only for someone who works with CRM audiences', async () => {
    const { listId } = await seed();
    const remove = crmAudienceResolvers.Mutation.removeCrmAudienceMembers;
    const args = { list_id: listId, selection: { all_matching: true }, expected: 4 };

    expect(() => remove(null, args, member)).toThrow('Access Denied');
    expect(await remove(null, args, marketer)).toBe(4);
  });
});
