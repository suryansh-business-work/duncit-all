/**
 * Sign-up survey picks lead the discovery reads: `pods`, `clubs`, the search,
 * the `matches_interests` flags and the response-cache key. Signed out, a
 * console and a member with no picks all get the order everybody gets.
 */
jest.mock('@config/redis', () => ({
  redisAvailable: jest.fn(() => true),
  cacheGet: jest.fn(async () => null),
  cacheSet: jest.fn(async () => undefined),
  cacheIncr: jest.fn(async () => 1),
}));

import { HeaderMap } from '@apollo/server';
import { Kind, parse } from 'graphql';
import { Types } from 'mongoose';
import { cacheGet } from '@config/redis';
import { redisResponseCachePlugin } from '@config/redisResponseCache';
import type { GraphQLContext } from '@context';
import { requestIdentity } from '@observability/requestIdentity';
import { UserInterestModel } from '@modules/access/user/relations';
import { ClubModel } from '@modules/clubs/club/club.model';
import { clubResolvers } from '@modules/clubs/club/club.resolver';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podMatchesViewer } from '@modules/pods/pod/pod.interests';
import { podResolvers } from '@modules/pods/pod/pod.resolver';
import { searchResolvers } from '@modules/pods/search/search.resolver';
import { makeContext } from '@test/harness';
import { CategoryModel } from '../../category.model';
import { matchedFirst, viewerInterests } from '../../category.interests';
import { categoryResolvers } from '../../category.resolver';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const onSurface = <T>(surface: string | undefined, run: () => Promise<T>) => requestIdentity.run({ surface }, run);
const member = (id: Types.ObjectId) => makeContext({ id: String(id), roles: ['USER'] });

async function category(name: string, level: 'SUPER' | 'CATEGORY' | 'SUB', parent: Types.ObjectId | null = null) {
  const doc = await CategoryModel.create({ name, slug: name.toLowerCase(), level, parent_id: parent });
  return doc._id as Types.ObjectId;
}

async function club(name: string, categoryId: Types.ObjectId | null, superId: Types.ObjectId | null = null) {
  const _id = new Types.ObjectId();
  await ClubModel.collection.insertOne({
    _id,
    club_id: name.toLowerCase(),
    club_name: name,
    category_id: categoryId,
    super_category_id: superId,
    is_active: true,
    created_at: new Date(),
    updated_at: new Date(),
  } as never);
  return _id;
}

async function pod(title: string, clubId: Types.ObjectId, startsIn: number, extra: Record<string, unknown> = {}) {
  await PodModel.collection.insertOne({
    _id: new Types.ObjectId(),
    pod_id: title.toLowerCase(),
    pod_title: title,
    pod_hosts_id: [],
    club_id: clubId,
    pod_attendees: [],
    pod_date_time: new Date(Date.now() + startsIn),
    pod_type: 'FREE',
    is_active: true,
    deleted_at: null,
    ...extra,
  } as never);
}

/** Sports > Racquet > (Badminton, Tennis), Sports > Ball; one club on each and one on none. */
async function seed() {
  const sports = await category('Sports', 'SUPER');
  const racquet = await category('Racquet', 'CATEGORY', sports);
  const badminton = await category('Badminton', 'SUB', racquet);
  const tennis = await category('Tennis', 'SUB', racquet);
  const ball = await category('Ball', 'CATEGORY', sports);
  const clubs = {
    aball: await club('Aball', ball, sports),
    badminton: await club('Birdie', badminton, sports),
    none: await club('Cafe', null),
    racquet: await club('Dracquet', racquet, sports),
    tennis: await club('Etennis', tennis, sports),
  };
  const fan = new Types.ObjectId();
  await UserInterestModel.create({ user_id: fan, interest_category_id: badminton });
  return { sports, racquet, badminton, tennis, ball, clubs, fan };
}

const clubQuery = clubResolvers.Query.clubs;
const podQuery = podResolvers.Query.pods;
const names = (rows: any[]) => rows.map((row) => row.club_name);
const titles = (rows: any[]) => rows.map((row) => row.pod_title);

describe('viewerInterests', () => {
  it('matches the picks, what is under them and what they are under, never a sibling or the super', async () => {
    const s = await seed();
    const interests = await onSurface('MWEB', () => viewerInterests(member(s.fan)));

    expect(interests!.signature).toBe(String(s.badminton));
    expect(interests!.matchesCategory(s.badminton)).toBe(true);
    expect(interests!.matchesCategory(s.racquet)).toBe(true);
    expect(interests!.matchesCategory(s.tennis)).toBe(false);
    expect(interests!.matchesCategory(s.ball)).toBe(false);
    expect(interests!.matchesCategory(s.sports)).toBe(false);
    expect(interests!.matchesClub(null)).toBe(false);
  });

  it('covers every activity under a picked category, and everything under a picked super', async () => {
    const s = await seed();
    const both = new Types.ObjectId();
    await UserInterestModel.create({ user_id: both, interest_category_id: s.racquet });
    await UserInterestModel.create({ user_id: both, interest_category_id: s.badminton });
    const superFan = new Types.ObjectId();
    await UserInterestModel.create({ user_id: superFan, interest_category_id: s.sports });

    const racquet = await onSurface('NATIVE', () => viewerInterests(member(both)));
    expect(racquet!.matchesCategory(s.tennis)).toBe(true);
    expect(racquet!.matchesCategory(s.ball)).toBe(false);
    expect(racquet!.signature).toBe([String(s.racquet), String(s.badminton)].sort((a, b) => a.localeCompare(b)).join(','));

    const everything = await onSurface('NATIVE', () => viewerInterests(member(superFan)));
    expect(everything!.matchesClub({ category_id: null, super_category_id: s.sports })).toBe(true);
    expect(everything!.matchesCategory(s.ball)).toBe(true);
  });

  it('is null signed out, off the member apps, with no picks and for an id that is not one', async () => {
    const s = await seed();
    await expect(onSurface('MWEB', () => viewerInterests(makeContext()))).resolves.toBeNull();
    await expect(onSurface('ADMIN_PORTAL', () => viewerInterests(member(s.fan)))).resolves.toBeNull();
    await expect(onSurface(undefined, () => viewerInterests(member(s.fan)))).resolves.toBeNull();
    await expect(viewerInterests(member(s.fan))).resolves.toBeNull();
    await expect(onSurface('MWEB', () => viewerInterests(member(new Types.ObjectId())))).resolves.toBeNull();
    await expect(onSurface('MWEB', () => viewerInterests(makeContext({ id: 'u1' })))).resolves.toBeNull();
  });

  it('reads the picks once per request', async () => {
    const s = await seed();
    const find = jest.spyOn(UserInterestModel, 'find');
    const ctx = member(s.fan);
    await onSurface('MWEB', () => Promise.all([viewerInterests(ctx), viewerInterests(ctx)]));
    expect(find).toHaveBeenCalledTimes(1);
    find.mockRestore();
  });
});

describe('matchedFirst', () => {
  it('keeps the order inside each half, so the same rows always come back the same way', () => {
    const rows = [1, 2, 3, 4, 5];
    const even = (n: number) => n % 2 === 0;
    expect(matchedFirst(rows, even)).toEqual([2, 4, 1, 3, 5]);
    expect(matchedFirst(rows, even)).toEqual(matchedFirst(rows, even));
    expect(rows).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('clubs', () => {
  it('lists the matching clubs first, name order inside each half, and flags them', async () => {
    const s = await seed();
    await onSurface('MWEB', async () => {
      const ctx = member(s.fan);
      const rows = await clubQuery({}, {}, ctx);
      expect(names(rows)).toEqual(['Birdie', 'Dracquet', 'Aball', 'Cafe', 'Etennis']);
      const flags = await Promise.all(rows.map((row: any) => clubResolvers.Club.matches_interests(row, {}, ctx)));
      expect(flags).toEqual([true, true, false, false, false]);
    });
  });

  it('keeps the name order and flags nothing when signed out', async () => {
    await seed();
    await onSurface('MWEB', async () => {
      const ctx = makeContext();
      const rows = await clubQuery({}, {}, ctx);
      expect(names(rows)).toEqual(['Aball', 'Birdie', 'Cafe', 'Dracquet', 'Etennis']);
      await expect(clubResolvers.Club.matches_interests(rows[1] as never, {}, ctx)).resolves.toBe(false);
    });
  });

  it('flags a category on the branch of a pick, and none without picks', async () => {
    const s = await seed();
    await onSurface('NATIVE', async () => {
      const flag = (id: Types.ObjectId, ctx: GraphQLContext) =>
        categoryResolvers.Category.matches_interests({ id: String(id) }, {}, ctx);
      const ctx = member(s.fan);
      await expect(flag(s.racquet, ctx)).resolves.toBe(true);
      await expect(flag(s.ball, ctx)).resolves.toBe(false);
      await expect(flag(s.racquet, makeContext())).resolves.toBe(false);
    });
  });
});

describe('pods', () => {
  async function seedPods() {
    const s = await seed();
    await pod('ball-soon', s.clubs.aball, DAY);
    await pod('birdie-later', s.clubs.badminton, 3 * DAY);
    await pod('ball-late', s.clubs.aball, 5 * DAY);
    await pod('birdie-running', s.clubs.badminton, -HOUR);
    await pod('birdie-over', s.clubs.badminton, -2 * DAY);
    await pod('birdie-ended', s.clubs.badminton, -2 * HOUR, { pod_end_date_time: new Date(Date.now() - HOUR) });
    return s;
  }
  const DATE_ORDER = ['ball-late', 'birdie-later', 'ball-soon', 'birdie-running', 'birdie-ended', 'birdie-over'];

  it('lifts the matching pods still to come or running; history keeps its place', async () => {
    const s = await seedPods();
    await onSurface('NATIVE', async () => {
      const ctx = member(s.fan);
      const rows = await podQuery({}, {}, ctx);
      expect(titles(rows)).toEqual(['birdie-later', 'birdie-running', 'ball-late', 'ball-soon', 'birdie-ended', 'birdie-over']);
      const flags = await Promise.all(rows.map((row: any) => podResolvers.Pod.matches_interests(row, {}, ctx)));
      expect(flags).toEqual([true, true, false, false, false, false]);
    });
  });

  it('keeps the date order for a signed-out caller and for a console', async () => {
    const s = await seedPods();
    await onSurface('MWEB', async () => {
      expect(titles(await podQuery({}, {}, makeContext()))).toEqual(DATE_ORDER);
    });
    await onSurface('PORTAL', async () => {
      expect(titles(await podQuery({}, {}, member(s.fan)))).toEqual(DATE_ORDER);
    });
  });

  it('counts an undated pod as still to come, and never matches a club that is gone', async () => {
    const s = await seed();
    await onSurface('MWEB', async () => {
      const ctx = member(s.fan);
      await expect(podMatchesViewer(ctx, { club_id: String(s.clubs.badminton) })).resolves.toBe(true);
      await expect(podMatchesViewer(ctx, { club_id: String(new Types.ObjectId()) })).resolves.toBe(false);
    });
  });

  it("leaves one club's, venue's or host's own list alone", async () => {
    const s = await seedPods();
    await onSurface('MWEB', async () => {
      const rows = await podQuery({}, { filter: { club_id: String(s.clubs.badminton) } }, member(s.fan));
      expect(titles(rows)).toEqual(['birdie-later', 'birdie-running', 'birdie-ended', 'birdie-over']);
    });
  });
});

describe('searchDiscovery', () => {
  it('leads both groups with the picks, ahead of the popularity order', async () => {
    const s = await seed();
    await pod('tennis-night', s.clubs.tennis, DAY);
    await pod('birdie-night', s.clubs.badminton, 2 * DAY);
    const input = { category_id: String(s.sports) };

    await onSurface('MWEB', async () => {
      const mine = await searchResolvers.Query.searchDiscovery({}, { input }, member(s.fan));
      expect(mine.happening.map((r) => r.club!.club_name)).toEqual(['Birdie', 'Etennis']);
      expect(mine.more_clubs[0]!.club!.club_name).toBe('Dracquet');

      const anyone = await searchResolvers.Query.searchDiscovery({}, { input }, makeContext());
      expect(anyone.happening.map((r) => r.club!.club_name)).toEqual(['Etennis', 'Birdie']);
    });
  });
});

describe('the response-cache key', () => {
  const keyFor = async (query: string, ctx: GraphQLContext, surface: string) => {
    const definition = parse(query).definitions[0];
    if (definition?.kind !== Kind.OPERATION_DEFINITION) throw new Error('not an operation');
    const request = {
      operation: definition,
      contextValue: ctx,
      request: { query, variables: {}, operationName: null },
      response: { http: { headers: new HeaderMap() } },
    };
    (cacheGet as jest.Mock).mockClear();
    const hooks = await redisResponseCachePlugin.requestDidStart!(request as never);
    await onSurface(surface, async () => {
      await hooks!.responseForOperation!(request as never);
    });
    return (cacheGet as jest.Mock).mock.calls[0]![0] as string;
  };

  it('splits the entry by picks only where the answer depends on them', async () => {
    const s = await seed();
    const twin = new Types.ObjectId();
    await UserInterestModel.create({ user_id: twin, interest_category_id: s.badminton });
    const clubs = '{ clubs { id } }';
    const flagged = '{ categories { id matches_interests } }';
    const plain = '{ categories { id } }';

    const shared = await keyFor(clubs, makeContext(), 'MWEB');
    const mine = await keyFor(clubs, member(s.fan), 'MWEB');
    expect(mine).not.toBe(shared);
    expect(await keyFor(clubs, member(twin), 'NATIVE')).toBe(mine);
    expect(await keyFor(clubs, member(new Types.ObjectId()), 'MWEB')).toBe(shared);
    expect(await keyFor(clubs, member(s.fan), 'PORTAL')).toBe(shared);
    expect(await keyFor(flagged, member(s.fan), 'MWEB')).not.toBe(await keyFor(flagged, makeContext(), 'MWEB'));
    expect(await keyFor(plain, member(s.fan), 'MWEB')).toBe(await keyFor(plain, makeContext(), 'MWEB'));
  });
});
