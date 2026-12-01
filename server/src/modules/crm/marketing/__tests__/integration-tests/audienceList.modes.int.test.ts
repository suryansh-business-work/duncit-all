jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '../../audienceList.service';
import { AudienceListModel } from '../../audienceList.model';
import { AudienceMemberModel } from '../../audienceMember.model';
import { audienceMemberService } from '../../audienceMember.service';
import { growAudienceLists, startAudienceListScheduler } from '../../audienceList.scheduler';

/**
 * How a list of Duncit accounts moves after it is saved: LIVE follows its
 * filters, FIXED never changes, GROWING only ever gains. Every way a list is
 * read — the count, the members page, the send list, the popup check — has to
 * agree on which it is.
 */

let seq = 0;
const seedUser = (city: string) => {
  seq += 1;
  return UserModel.create({
    auth: { email: `mode${seq}@x.com` },
    profile: { first_name: 'Ana', last_name: `M${seq}`, city },
    metadata: { status: 'ACTIVE', role_keys: ['USER'] },
  });
};
type Account = Awaited<ReturnType<typeof seedUser>>;

const puneOnly = [{ field: 'city', op: 'eq', value: 'Pune' }];
const pune = (mode?: string) => audienceListService.create({ name: 'Pune', owner: 'Asha', filters: puneOnly, mode });
const moveTo = (user: Account, city: string) => UserModel.updateOne({ _id: user._id }, { $set: { 'profile.city': city } });
const close = (user: Account) => UserModel.updateOne({ _id: user._id }, { $set: { 'metadata.deleted_at': new Date() } });

/** Who every read of the list says is in it, or a failure when they disagree. */
async function members(id: string, everybody: Account[]): Promise<string[]> {
  const sent = (await audienceListService.memberIds(id)).map(String).sort();
  const shown = (await audienceListService.membersTable(id, null)).rows.map((row: { id: string }) => row.id).sort();
  const checked: string[] = [];
  for (const user of everybody) if (await audienceListService.matchesUser(id, String(user._id))) checked.push(String(user._id));
  expect(shown).toEqual(sent);
  expect(checked.sort()).toEqual(sent);
  expect((await audienceListService.get(id))?.member_count).toBe(sent.length);
  const candidates = (await audienceListService.candidatesTable(id, null)).rows.map((row: { id: string }) => row.id);
  expect(candidates.filter((candidate: string) => sent.includes(candidate))).toEqual([]);
  return sent;
}
const ids = (...users: Account[]) => users.map((user) => String(user._id)).sort();

/** Let a GROWING list's stored members go stale, as time does. */
const longAgo = (id: string) => AudienceListModel.updateOne({ _id: id }, { $set: { members_synced_at: new Date(Date.now() - 11 * 60_000) } });

describe('a LIVE list', () => {
  it('is what a list is unless it says otherwise, and stores nobody', async () => {
    const user = await seedUser('Pune');
    const list = await pune();
    expect(list).toMatchObject({ kind: 'IN_APP', mode: 'LIVE', members_synced_at: null, lead_types: [], crm_match: 'ALL', crm_groups: [] });
    expect(await AudienceMemberModel.countDocuments()).toBe(0);
    expect(await members(list.id, [user])).toEqual(ids(user));
  });

  it('gains whoever starts matching and loses whoever stops', async () => {
    const stays = await seedUser('Pune');
    const leaves = await seedUser('Pune');
    const list = await pune('LIVE');
    const joins = await seedUser('Pune');
    await moveTo(leaves, 'Delhi');
    expect(await members(list.id, [stays, leaves, joins])).toEqual(ids(stays, joins));
  });
});

describe('a FIXED list', () => {
  it('holds whoever matched when it was saved, whatever happens after', async () => {
    const stays = await seedUser('Pune');
    const moved = await seedUser('Pune');
    const list = await pune('FIXED');
    expect(list).toMatchObject({ mode: 'FIXED', member_count: 2 });
    expect(list.members_synced_at).not.toBeNull();

    const late = await seedUser('Pune');
    await moveTo(moved, 'Delhi');
    await longAgo(list.id);
    await audienceListService.growAll();

    expect(await members(list.id, [stays, moved, late])).toEqual(ids(stays, moved));
  });

  it('still never reaches an account that has since closed', async () => {
    const stays = await seedUser('Pune');
    const gone = await seedUser('Pune');
    const list = await pune('FIXED');
    await close(gone);
    expect((await audienceListService.memberIds(list.id)).map(String)).toEqual(ids(stays));
    expect((await audienceListService.get(list.id))?.member_count).toBe(1);
  });

  it('refuses to have anybody added or removed, and stays as it was', async () => {
    const inside = await seedUser('Pune');
    const outside = await seedUser('Delhi');
    const list = await pune('FIXED');
    const refused = { message: 'A fixed list never changes: nobody can be added or removed', extensions: { code: 'BAD_USER_INPUT' } };
    await expect(audienceListService.addMembers(list.id, [String(outside._id)])).rejects.toMatchObject(refused);
    await expect(audienceListService.removeMember(list.id, String(inside._id))).rejects.toMatchObject(refused);
    expect(await members(list.id, [inside, outside])).toEqual(ids(inside));
  });

  it('may hold nobody', async () => {
    await seedUser('Delhi');
    const list = await pune('FIXED');
    expect(list.member_count).toBe(0);
    await seedUser('Pune');
    expect(await audienceListService.memberIds(list.id)).toEqual([]);
  });
});

describe('a GROWING list', () => {
  it('gains whoever starts matching and never loses anybody', async () => {
    const first = await seedUser('Pune');
    const list = await pune('GROWING');
    const late = await seedUser('Pune');
    await moveTo(first, 'Delhi');
    await longAgo(list.id);
    expect(await members(list.id, [first, late])).toEqual(ids(first, late));
  });

  it('keeps somebody who matched only while nobody was looking, once the hourly job has run', async () => {
    const list = await pune('GROWING');
    const brief = await seedUser('Pune');
    expect(await audienceListService.growAll()).toBe(1);
    await moveTo(brief, 'Delhi');
    expect(await members(list.id, [brief])).toEqual(ids(brief));
  });

  it('is read as it stands until it is ten minutes old, but a send always looks again', async () => {
    const list = await pune('GROWING');
    const late = await seedUser('Pune');
    expect((await audienceListService.get(list.id))?.member_count).toBe(0);
    expect(await audienceListService.matchesUser(list.id, String(late._id))).toBe(false);

    expect((await audienceListService.memberIds(list.id)).map(String)).toEqual(ids(late));
    expect((await audienceListService.get(list.id))?.member_count).toBe(1);
  });

  it('remembers when it last grew, without looking edited', async () => {
    const list = await pune('GROWING');
    await longAgo(list.id);
    const before = await AudienceListModel.findById(list.id).lean();
    await audienceListService.growAll();
    const after = await AudienceListModel.findById(list.id).lean();
    expect(after?.members_synced_at?.getTime()).toBeGreaterThan(before?.members_synced_at?.getTime() ?? Infinity);
    expect(after?.updated_at).toEqual(before?.updated_at);
  });

  it('takes people by hand, and keeps out whoever is removed even though it stored them', async () => {
    const matched = await seedUser('Pune');
    const picked = await seedUser('Delhi');
    const list = await pune('GROWING');

    expect((await audienceListService.addMembers(list.id, [String(picked._id)])).member_count).toBe(2);
    expect(await members(list.id, [matched, picked])).toEqual(ids(matched, picked));

    expect((await audienceListService.removeMember(list.id, String(matched._id))).member_count).toBe(1);
    await audienceListService.growAll();
    expect(await members(list.id, [matched, picked])).toEqual(ids(picked));

    await audienceListService.removeMember(list.id, String(picked._id));
    expect(await members(list.id, [matched, picked])).toEqual([]);

    // Adding somebody back lifts the removal, as it does on a live list.
    expect((await audienceListService.addMembers(list.id, [String(matched._id)])).member_count).toBe(1);
    expect(await members(list.id, [matched, picked])).toEqual(ids(matched));
  });

  it('stores each person once however often it grows', async () => {
    await seedUser('Pune');
    const list = await pune('GROWING');
    await audienceListService.growAll();
    await audienceListService.growAll();
    expect(await AudienceMemberModel.countDocuments({ list_id: list.id })).toBe(1);
  });
});

describe('matchesUser', () => {
  it('is false for a list, an account or an id that does not exist, in every mode', async () => {
    const user = await seedUser('Pune');
    for (const mode of ['LIVE', 'FIXED', 'GROWING']) {
      const list = await pune(mode);
      expect(await audienceListService.matchesUser(list.id, 'not-an-id')).toBe(false);
      expect(await audienceListService.matchesUser(list.id, String(new Types.ObjectId()))).toBe(false);
      expect(await audienceListService.matchesUser(list.id, String(user._id))).toBe(true);
      await audienceListService.remove(list.id);
      expect(await audienceListService.matchesUser(list.id, String(user._id))).toBe(false);
    }
    expect(await audienceListService.matchesUser('not-an-id', String(user._id))).toBe(false);
  });
});

describe('the mode', () => {
  it('has to be one of the three', async () => {
    await expect(pune('SOMETIMES')).rejects.toMatchObject({ message: 'Pick how the list updates', extensions: { code: 'BAD_USER_INPUT' } });
    expect(await AudienceListModel.countDocuments()).toBe(0);
  });

  it('can be filtered by in the table', async () => {
    await pune('LIVE');
    await pune('FIXED');
    const fixed = await audienceListService.table({ filters: [{ field: 'mode', op: 'eq', value: 'FIXED' }] });
    expect(fixed.rows.map((row) => row.mode)).toEqual(['FIXED']);
    expect(fixed.total).toBe(1);
  });
});

describe('duplicateAsFixed', () => {
  it('keeps exactly who the list holds now — hand-picked in, removed out — and nobody after', async () => {
    const matched = await seedUser('Pune');
    const removed = await seedUser('Pune');
    const picked = await seedUser('Delhi');
    const source = await audienceListService.create({ name: 'Pune', description: 'Regulars', owner: 'Asha', filters: puneOnly });
    await audienceListService.addMembers(source.id, [String(picked._id)]);
    await audienceListService.removeMember(source.id, String(removed._id));

    const by = new Types.ObjectId();
    const copy = await audienceListService.duplicateAsFixed(source.id, '  Pune, 30 Nov  ', String(by));
    expect(copy).toMatchObject({ name: 'Pune, 30 Nov', kind: 'IN_APP', mode: 'FIXED', description: 'Regulars', owner: 'Asha', member_count: 2, manual_member_count: 0, excluded_member_count: 0 });
    // The filters stay as the record of how it was built.
    expect(copy.filters).toEqual(source.filters);
    expect(String((await AudienceListModel.findById(copy.id))?.created_by)).toBe(String(by));

    const late = await seedUser('Pune');
    await moveTo(matched, 'Delhi');
    const everybody = [matched, removed, picked, late];
    expect(await members(copy.id, everybody)).toEqual(ids(matched, picked));
    // The original goes on as it was.
    expect(await members(source.id, everybody)).toEqual(ids(picked, late));
  });

  it('of a GROWING list looks for new matches first', async () => {
    const list = await pune('GROWING');
    const late = await seedUser('Pune');
    const copy = await audienceListService.duplicateAsFixed(list.id, 'Copy');
    expect(await members(copy.id, [late])).toEqual(ids(late));
  });

  it('of a FIXED list is the same people again', async () => {
    const user = await seedUser('Pune');
    const list = await pune('FIXED');
    await moveTo(user, 'Delhi');
    const copy = await audienceListService.duplicateAsFixed(list.id, 'Copy');
    expect(await members(copy.id, [user])).toEqual(ids(user));
  });

  it('needs a name and a list that exists', async () => {
    const list = await pune();
    await expect(audienceListService.duplicateAsFixed(list.id, '   ')).rejects.toMatchObject({ message: 'List name is required', extensions: { code: 'BAD_USER_INPUT' } });
    await expect(audienceListService.duplicateAsFixed('not-an-id', 'Copy')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(audienceListService.duplicateAsFixed(String(new Types.ObjectId()), 'Copy')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    expect(await AudienceListModel.countDocuments()).toBe(1);
  });
});

describe('deleting a list', () => {
  it('forgets who it held, and nobody else’s members', async () => {
    const user = await seedUser('Pune');
    const gone = await pune('FIXED');
    const kept = await pune('GROWING');
    await audienceListService.remove(gone.id);
    expect(await AudienceMemberModel.countDocuments({ list_id: gone.id })).toBe(0);
    expect((await audienceMemberService.ids(new Types.ObjectId(kept.id), 'USER')).map(String)).toEqual(ids(user));
  });
});

describe('lists saved before kinds and modes', () => {
  const legacy = async () => {
    const at = new Date('2026-01-01T00:00:00Z');
    const { insertedId } = await AudienceListModel.collection.insertOne({
      name: 'Old list',
      description: '',
      owner: 'Asha',
      filters: puneOnly.map((filter) => ({ ...filter, values: [] })),
      search: '',
      manual_user_ids: [],
      excluded_user_ids: [],
      created_at: at,
      updated_at: at,
    });
    return String(insertedId);
  };

  it('are LIVE lists of accounts, and are found as ones', async () => {
    const user = await seedUser('Pune');
    const id = await legacy();
    expect(await audienceListService.get(id)).toMatchObject({ kind: 'IN_APP', mode: 'LIVE', member_count: 1, lead_types: [], crm_groups: [], members_synced_at: null });
    expect(await audienceListService.kindOf(id)).toBe('IN_APP');
    expect(await members(id, [user])).toEqual(ids(user));
    expect((await audienceListService.list()).map((list) => list.id)).toEqual([id]);
    expect((await audienceListService.table(null)).rows.map((row) => row.id)).toEqual([id]);
    expect((await audienceListService.table(null, 'CRM')).rows).toEqual([]);
    const late = await seedUser('Pune');
    expect(await members(id, [user, late])).toEqual(ids(user, late));
  });

  it('are told so once, without looking edited', async () => {
    const id = await legacy();
    await audienceListService.backfill();
    const stored = await AudienceListModel.collection.findOne({ _id: new Types.ObjectId(id) });
    expect(stored).toMatchObject({ kind: 'IN_APP', mode: 'LIVE', updated_at: new Date('2026-01-01T00:00:00Z') });
    expect((await audienceListService.table({ filters: [{ field: 'mode', op: 'eq', value: 'LIVE' }] })).total).toBe(1);
  });

  it('backfilling leaves a list that already says what it is alone', async () => {
    const fixed = await pune('FIXED');
    await audienceListService.backfill();
    await audienceListService.backfill();
    expect(await audienceListService.get(fixed.id)).toMatchObject({ mode: 'FIXED', kind: 'IN_APP' });
  });
});

describe('the hourly job', () => {
  it('backfills old lists, grows every GROWING one and touches nothing else', async () => {
    const growing = await pune('GROWING');
    const fixed = await pune('FIXED');
    const user = await seedUser('Pune');
    await growAudienceLists();
    expect((await audienceMemberService.ids(new Types.ObjectId(growing.id), 'USER')).map(String)).toEqual(ids(user));
    expect(await audienceMemberService.ids(new Types.ObjectId(fixed.id), 'USER')).toEqual([]);
  });

  it('says how many lists it grew and mapped the contacts of, and nothing when there are none', async () => {
    const said = jest.spyOn(logs.server, 'info').mockImplementation(() => undefined);
    const grown = () => said.mock.calls.filter(([component]) => component === 'audienceList');
    try {
      await growAudienceLists();
      expect(grown()).toEqual([]);
      await pune('GROWING');
      await growAudienceLists();
      expect(grown()).toEqual([
        ['audienceList', 'grow', { lists: 1 }],
        ['audienceList', 'mapContacts', { lists: 1 }],
      ]);
    } finally {
      said.mockRestore();
    }
  });

  it('a list that cannot be read is reported, and the others still grow', async () => {
    const broken = await pune('GROWING');
    const fine = await pune('GROWING');
    const user = await seedUser('Pune');
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const add = audienceMemberService.add;
    const store = jest.spyOn(audienceMemberService, 'add').mockImplementation(async (listId, members) => {
      if (String(listId) === broken.id) throw new Error('Mongo is not answering');
      return add.call(audienceMemberService, listId, members);
    });
    try {
      expect(await audienceListService.growAll()).toBe(1);
      expect((await audienceMemberService.ids(new Types.ObjectId(fine.id), 'USER')).map(String)).toEqual(ids(user));
      expect(reported).toHaveBeenCalledWith('audienceList', 'grow', { error: expect.any(Error), list_id: broken.id });
    } finally {
      store.mockRestore();
      reported.mockRestore();
    }
  });

  it('never starts a clock in a test', () => {
    const stop = startAudienceListScheduler();
    expect(stop()).toBeUndefined();
  });
});

describe('a list that cannot be counted', () => {
  it('shows nobody beside the others, and is reported', async () => {
    await seedUser('Pune');
    const broken = await pune('FIXED');
    const fine = await pune('FIXED');
    const reported = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const read = audienceMemberService.ids;
    const store = jest.spyOn(audienceMemberService, 'ids').mockImplementation(async (listId, type) => {
      if (String(listId) === broken.id) throw new Error('Mongo is not answering');
      return read.call(audienceMemberService, listId, type);
    });
    try {
      const { rows } = await audienceListService.table(null, 'IN_APP');
      expect(Object.fromEntries(rows.map((row) => [row.id, row.member_count]))).toEqual({ [broken.id]: 0, [fine.id]: 1 });
      expect(reported).toHaveBeenCalledWith('audienceList', 'size', { error: expect.any(Error), list_id: broken.id });
    } finally {
      store.mockRestore();
      reported.mockRestore();
    }
  });
});

describe('kindOf', () => {
  it('is what a list holds, or nothing when there is no such list', async () => {
    const list = await pune();
    expect(await audienceListService.kindOf(list.id)).toBe('IN_APP');
    expect(await audienceListService.kindOf('not-an-id')).toBeNull();
    expect(await audienceListService.kindOf(String(new Types.ObjectId()))).toBeNull();
  });
});

describe('storing members', () => {
  it('walks any number of them and keeps whoever was already there', async () => {
    const listId = new Types.ObjectId();
    const refs = Array.from({ length: 1001 }, () => ({ entity_type: 'USER' as const, entity_id: new Types.ObjectId() }));
    await audienceMemberService.add(listId, refs.slice(0, 1));
    const [{ created_at: before }] = await AudienceMemberModel.find({ list_id: listId }).lean();
    await audienceMemberService.add(listId, refs);
    expect(await AudienceMemberModel.countDocuments({ list_id: listId })).toBe(1001);
    const [first] = await AudienceMemberModel.find({ list_id: listId, entity_id: refs[0].entity_id }).lean();
    expect(first.created_at).toEqual(before);
    expect(await audienceMemberService.holds(listId, 'USER', refs[1000].entity_id)).toBe(true);
    expect(await audienceMemberService.holds(listId, 'VENUE_LEAD', refs[1000].entity_id)).toBe(false);
    await audienceMemberService.add(listId, []);
  });
});
