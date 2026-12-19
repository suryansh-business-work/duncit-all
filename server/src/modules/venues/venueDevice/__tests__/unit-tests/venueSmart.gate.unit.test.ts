/**
 * Sign-in comes first on every Venue Smart call. No database runs here: a
 * guarded field that read a flag, a camera or a table before refusing would
 * hang on it instead of answering UNAUTHENTICATED.
 */
import type { GraphQLError } from 'graphql';
import { makeContext } from '@test/harness';
import { venueCameraResolvers } from '@modules/venues/venueCamera/venueCamera.resolver';
import { venueLiveResolvers } from '@modules/venues/venueLive/venueLive.resolver';
import { venuePosResolvers } from '@modules/venues/venuePos/venuePos.resolver';
import { venueTableResolvers } from '@modules/venues/venueTable/venueTable.resolver';
import { venueDeviceResolvers } from '../../venueDevice.resolver';
import { signedInFirst } from '../../venueSmart.gate';

type Field = (parent: unknown, args: unknown, ctx: unknown, info?: unknown) => Promise<unknown>;

const codeOf = async (run: () => unknown) => {
  try {
    await run();
  } catch (error) {
    return (error as GraphQLError).extensions?.code;
  }
  return 'ANSWERED';
};

/** What identifies its caller another way: a pairing code, a table QR token, or a device session it must carry. */
const OPEN = [
  'acceptVenuePairing',
  'callVenueStaff',
  'declineVenuePairing',
  'heartbeatVenueDevice',
  'previewVenuePairing',
  'recordVenueFootfall',
  'reportVenueStreamGap',
  'reportVenueTableOccupancy',
  'venueTableByQr',
];

const FIELDS = [venueDeviceResolvers, venueTableResolvers, venueCameraResolvers, venueLiveResolvers, venuePosResolvers].flatMap((map) =>
  [map.Query, map.Mutation].flatMap((root) => Object.entries(root as unknown as Record<string, Field>))
);
const guarded = FIELDS.filter(([field]) => !OPEN.includes(field));

describe('every Venue Smart field', () => {
  it('is guarded unless it is one of the named open ones', () => {
    const names = FIELDS.map(([field]) => field);
    expect(OPEN.filter((field) => !names.includes(field))).toEqual([]);
    expect(guarded.length).toBeGreaterThan(40);
    expect(guarded.map(([field]) => field)).toEqual(expect.arrayContaining(['venueLiveSettings', 'setVenueLiveMode']));
  });

  it.each(guarded)('%s refuses a caller with no session before anything else', async (_field, resolve) => {
    expect(await codeOf(() => resolve({}, {}, makeContext(null)))).toBe('UNAUTHENTICATED');
    expect(await codeOf(() => resolve({}, { deviceSession: '  ' }, makeContext(null)))).toBe('UNAUTHENTICATED');
  });
});

describe('signedInFirst', () => {
  const resolve = jest.fn((...args: unknown[]) => args);
  const map = signedInFirst({ Query: { read: resolve, code: resolve }, Mutation: { save: resolve }, Type: { name: 'kept' } }, ['code']);

  it('hands the call on unchanged to a signed-in person or a device session', async () => {
    const owner = makeContext({ id: '64b7f0c2a1e4c9d3f0a1b2c9', roles: ['USER'] });
    const nobody = makeContext(null);
    const read = map.Query.read as Field;
    const save = map.Mutation.save as Field;
    expect(await read('parent', { id: '1' }, owner, 'info')).toEqual(['parent', { id: '1' }, owner, 'info']);
    expect(await save('parent', { deviceSession: 'token' }, nobody, 'info')).toEqual(['parent', { deviceSession: 'token' }, nobody, 'info']);
  });

  it('refuses a call without arguments, leaves an open field alone, and keeps the rest of the map', async () => {
    expect(await codeOf(() => (map.Query.read as Field)({}, undefined, makeContext(null)))).toBe('UNAUTHENTICATED');
    expect(resolve).not.toHaveBeenCalled();
    expect(map.Query.code).toBe(resolve);
    expect(map.Type).toEqual({ name: 'kept' });
  });
});
