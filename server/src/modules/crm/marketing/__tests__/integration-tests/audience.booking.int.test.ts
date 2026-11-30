import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { audienceService } from '../../audience.service';
import type { TableFilterInput } from '@utils/table-query';

/** Who booked, when they last did and how many pods they came to, read off their tickets. */

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const day = (days: number) => daysAgo(days).toISOString();

async function member(first_name: string, profile: Record<string, unknown> = {}) {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, auth: {}, profile: { first_name, ...profile }, metadata: { status: 'ACTIVE', role_keys: ['USER'], deleted_at: null } } as never);
  return _id;
}
const ticket = (user_id: Types.ObjectId, over: Record<string, unknown> = {}) => {
  const own = new Types.ObjectId();
  return TicketModel.collection.insertOne({ user_id, pod_id: own, membership_id: own, ticket_code: own.toHexString(), status: 'VALID', created_at: new Date(), ...over } as never);
};

const ask = (field: string, op: string, rest: Partial<TableFilterInput> = {}): TableFilterInput => ({ field, op: op as TableFilterInput['op'], ...rest });
const who = async (...filters: TableFilterInput[]) => (await audienceService.table({ filters, sort_by: 'first_name', sort_dir: 'asc' })).rows.map((row) => row.full_name);
const EVERYBODY = ['Came Often', 'Came Once', 'Gave It Up', 'Never'];

beforeEach(async () => {
  const often = await member('Came Often');
  const once = await member('Came Once');
  const gaveUp = await member('Gave It Up');
  await member('Never');
  for (const days of [40, 20, 2]) await ticket(often, { status: 'CHECKED_IN', created_at: daysAgo(days) });
  const pod = new Types.ObjectId();
  // Two seats at one pod are one pod.
  await ticket(once, { status: 'CHECKED_IN', pod_id: pod, created_at: daysAgo(90) });
  await ticket(once, { status: 'CHECKED_IN', pod_id: pod, created_at: daysAgo(90) });
  await ticket(gaveUp, { status: 'CANCELLED', created_at: daysAgo(1) });
});

describe('whether somebody booked', () => {
  it('is by a spot they kept', async () => {
    expect(await who(ask('has_booked', 'is_true'))).toEqual(['Came Often', 'Came Once']);
    expect(await who(ask('has_booked', 'is_false'))).toEqual(['Gave It Up', 'Never']);
    expect(await who(ask('has_booked', 'eq', { value: 'yes' }))).toEqual(EVERYBODY);
  });
});

describe('when they last did', () => {
  it('is the newest booking they kept, in a range open at either end', async () => {
    expect(await who(ask('last_booked_at', 'gte', { value: day(30) }))).toEqual(['Came Often']);
    expect(await who(ask('last_booked_at', 'lte', { value: day(30) }))).toEqual(['Came Once']);
    expect(await who(ask('last_booked_at', 'between', { values: [day(100), day(1)] }))).toEqual(['Came Often', 'Came Once']);
    expect(await who(ask('last_booked_at', 'eq', { value: day(30) }))).toEqual([]);
  });

  it('asks nothing without a date it can read', async () => {
    for (const filter of [ask('last_booked_at', 'gte', { value: 'soon' }), ask('last_booked_at', 'lte'), ask('last_booked_at', 'between'), ask('last_booked_at', 'contains', { value: '2026' })]) {
      expect(await who(filter)).toEqual(EVERYBODY);
    }
  });
});

describe('how many pods they came to', () => {
  it('counts each pod once, and whoever came to none where none is allowed', async () => {
    expect(await who(ask('pods_attended', 'gte', { value: '2' }))).toEqual(['Came Often']);
    expect(await who(ask('pods_attended', 'between', { values: ['1', '2'] }))).toEqual(['Came Once']);
    expect(await who(ask('pods_attended', 'eq', { value: '3' }))).toEqual(['Came Often']);
    expect(await who(ask('pods_attended', 'lte', { value: '1' }))).toEqual(['Came Once', 'Gave It Up', 'Never']);
    expect(await who(ask('pods_attended', 'eq', { value: '0' }))).toEqual(['Gave It Up', 'Never']);
  });

  it('asks nothing without a number it can read', async () => {
    for (const filter of [ask('pods_attended', 'gte', { value: 'many' }), ask('pods_attended', 'gte', { value: '-1' }), ask('pods_attended', 'lte', { value: ' ' }), ask('pods_attended', 'between')]) {
      expect(await who(filter)).toEqual(EVERYBODY);
    }
  });
});

describe('by age', () => {
  it('the table is sorted youngest or oldest first', async () => {
    const born = (year: number) => ({ dob: new Date(`${year}-01-01T00:00:00Z`) });
    await member('Young', born(2004));
    await member('Old', born(1960));
    const order = async (sort_dir: string) => (await audienceService.table({ search: 'o', sort_by: 'age', sort_dir })).rows.map((row) => row.full_name).filter((name) => ['Young', 'Old'].includes(name));
    expect(await order('asc')).toEqual(['Young', 'Old']);
    expect(await order('desc')).toEqual(['Old', 'Young']);
  });
});
