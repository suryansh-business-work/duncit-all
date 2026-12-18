/**
 * Pairing a phone with a venue against the in-memory database: the owner's
 * code, the new phone's review, accept and decline, every way a code stops
 * working, and the per-caller brute-force guard.
 */
import crypto from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { Types } from 'mongoose';
import QRCode from 'qrcode';
import { consoleEditors } from '@modules/portals/console-access';
import { EntityChangeLogModel } from '@modules/platform/entityAudit/entityAudit.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { makeContext } from '@test/harness';
import { PAIRING_CALLER_MAX_FAILURES, PAIRING_CODE_MAX_ATTEMPTS, VENUE_DEVICE_POWERS } from '../../venueDevice.constants';
import { VenueDeviceModel } from '../../venueDevice.model';
import { venueDeviceResolvers } from '../../venueDevice.resolver';
import { VenuePairingCodeModel, VenuePairingThrottleModel } from '../../venuePairing.model';
import { guest, makeVenue, pairDevice, refusal, setVenueSmartFlags, type SmartVenue } from '../smartTestKit';

const { Query, Mutation } = venueDeviceResolvers;

const createCode = (venue: SmartVenue, role = 'REGISTER', name = 'Counter tablet', session?: string) =>
  Mutation.createVenuePairingCode({}, { input: { venue_id: venue.venueId, role, device_name: name }, deviceSession: session }, venue.owner);

const accept = (code: string, ctx = guest()) => Mutation.acceptVenuePairing({}, { code, device: { platform: 'IOS', model: ' iPad Air ' } }, ctx);

/** The dark (1) and light (0) squares a pairing picture really shows, read back from its PNG (RGBA rows, "Up" filter). */
function drawnModules(dataUrl: string, size: number): number[] {
  const png = Buffer.from(dataUrl.split(',')[1], 'base64');
  const width = png.readUInt32BE(16);
  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT') chunks.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4 + 1;
  const rows: Uint8Array[] = [];
  for (let y = 0; y < width; y += 1) {
    const row = Uint8Array.from(raw.subarray(y * stride + 1, (y + 1) * stride));
    expect(raw[y * stride]).toBe(2);
    if (y > 0) row.forEach((value, x) => { row[x] = value + rows[y - 1][x]; });
    rows.push(row);
  }
  const square = width / (size + 2);
  const middle = (index: number) => Math.floor((index + 1.5) * square);
  return Array.from({ length: size * size }, (_, index) => (rows[middle(Math.floor(index / size))][middle(index % size) * 4] === 0 ? 1 : 0));
}

/** A six-digit code no live code has. */
async function wrongCode(): Promise<string> {
  const live = await VenuePairingCodeModel.countDocuments({ status: 'ACTIVE' });
  return live === 0 ? '000000' : '999999';
}

beforeAll(async () => {
  await VenuePairingCodeModel.init();
  await VenuePairingThrottleModel.init();
});

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('the owner makes a pairing code', () => {
  it('answers six digits and a QR, and stores only a hash of the code', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue, 'KITCHEN', '  Kitchen tablet ');
    expect(made.code).toMatch(/^\d{6}$/);
    expect(made.qr_payload).toBe(`duncitvenue://pair?code=${made.code}`);
    expect(made.qr_data_url).toMatch(/^data:image\/png;base64,/);
    expect(drawnModules(made.qr_data_url, QRCode.create(made.qr_payload).modules.size)).toEqual([...QRCode.create(made.qr_payload).modules.data]);
    expect(made).toMatchObject({ role: 'KITCHEN', device_name: 'Kitchen tablet' });
    const expiresIn = Date.parse(made.expires_at) - Date.now();
    expect(expiresIn).toBeGreaterThan(4 * 60_000);
    expect(expiresIn).toBeLessThanOrEqual(5 * 60_000);
    const stored = await VenuePairingCodeModel.findOne().lean();
    expect(stored).toMatchObject({ status: 'ACTIVE', created_by_kind: 'OWNER', created_by_label: 'Owner', created_by_id: venue.ownerId });
    expect(JSON.stringify(stored)).not.toContain(made.code);
  });

  it('replaces the same maker’s earlier unused code, and sweeps expired ones', async () => {
    const venue = await makeVenue();
    const first = await createCode(venue);
    const other = await makeVenue('Other cafe');
    const theirs = await createCode(other);
    await VenuePairingCodeModel.updateOne({ venue_id: new Types.ObjectId(other.venueId) }, { $set: { expires_at: new Date(Date.now() - 1000) } });
    const second = await createCode(venue);
    expect((await refusal(() => accept(first.code))).code).toBe('VENUE_PAIRING_CODE_INVALID');
    const statuses = await VenuePairingCodeModel.find().sort({ created_at: 1 }).select('status').lean();
    expect(statuses.map((row) => row.status).sort()).toEqual(['ACTIVE', 'EXPIRED', 'REPLACED']);
    expect((await accept(second.code)).device.role).toBe('REGISTER');
    expect(theirs.code).toMatch(/^\d{6}$/);
  });

  it('refuses a bad role or device name, field by field', async () => {
    const venue = await makeVenue();
    expect(await refusal(() => createCode(venue, 'CASHIER'))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'Choose what this device will do',
      fields: { role: 'Choose what this device will do' },
    });
    expect(await refusal(() => createCode(venue, 'REGISTER', '   '))).toMatchObject({ fields: { device_name: 'Name the device' } });
    expect((await refusal(() => createCode(venue, 'REGISTER', 'x'.repeat(61)))).message).toBe('Use at most 60 characters for the device name');
    expect((await refusal(() => Mutation.createVenuePairingCode({}, { input: { venue_id: 'nope', role: 'REGISTER', device_name: 'A' } }, venue.owner))).fields).toEqual({
      venue_id: 'Choose a venue',
    });
  });

  it('is the venue owner’s, or Venues console staff’s — nobody else’s', async () => {
    const venue = await makeVenue();
    const stranger = makeContext({ id: new Types.ObjectId().toHexString(), roles: ['USER'] });
    const input = { venue_id: venue.venueId, role: 'REGISTER', device_name: 'Till' };
    expect((await refusal(() => Mutation.createVenuePairingCode({}, { input }, stranger))).code).toBe('FORBIDDEN');
    expect((await refusal(() => Mutation.createVenuePairingCode({}, { input }, guest()))).code).toBe('UNAUTHENTICATED');
    const staff = makeContext({ id: new Types.ObjectId().toHexString(), roles: consoleEditors('VENUE') });
    await Mutation.createVenuePairingCode({}, { input }, staff);
    expect((await VenuePairingCodeModel.findOne().lean())?.created_by_label).toBe('Duncit staff');
  });

  it('may be made by a manager device, but not by a register', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Floor manager');
    const register = await pairDevice(venue, 'REGISTER');
    const made = await createCode(venue, 'CAMERA', 'Door camera', manager.session);
    const joined = await accept(made.code);
    expect(joined.device).toMatchObject({ role: 'CAMERA', paired_by: 'Floor manager', group: 'LOCAL_AI', model: 'iPad Air', platform: 'IOS' });
    expect((await VenuePairingCodeModel.findOne({ role: 'CAMERA' }).lean())?.created_by_kind).toBe('DEVICE');
    expect(await refusal(() => createCode(venue, 'CAMERA', 'Door', register.session))).toEqual({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'This device cannot do that',
      fields: undefined,
    });
  });

  it('refuses a device session for another venue', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other cafe');
    const manager = await pairDevice(other, 'MANAGER');
    expect(await refusal(() => createCode(venue, 'CAMERA', 'Door', manager.session))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'This device is not paired with this venue',
    });
  });

  it('draws again when a code clashes with a live one, and gives up after five clashes', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other cafe');
    const random = jest.spyOn(crypto, 'randomInt') as unknown as jest.SpyInstance<number, []>;
    random.mockReturnValue(424242);
    await createCode(other);
    random.mockReturnValueOnce(424242).mockReturnValueOnce(424242).mockReturnValueOnce(77);
    expect((await createCode(venue)).code).toBe('000077');
    random.mockReturnValue(424242);
    const third = await makeVenue('Third cafe');
    expect(await refusal(() => createCode(third))).toMatchObject({ code: 'CONFLICT', message: 'A code could not be made right now — try again' });
  });

  it('passes on a failure that is not a clash', async () => {
    const venue = await makeVenue();
    jest.spyOn(VenuePairingCodeModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    await expect(createCode(venue)).rejects.toThrow('disk full');
  });
});

describe('the new phone reviews, accepts or declines', () => {
  it('shows what the code joins before anything is joined', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue, 'REGISTER', 'Counter tablet');
    const preview = await Query.previewVenuePairing({}, { code: ` ${made.code} ` }, guest());
    expect(preview).toEqual({
      venue_id: venue.venueId,
      venue_name: 'Brew Lab',
      area: 'Hazratganj',
      location: '12 MG Road, Hazratganj, Lucknow',
      role: 'REGISTER',
      device_name: 'Counter tablet',
      paired_by: 'Owner',
      permissions: [...VENUE_DEVICE_POWERS.REGISTER],
      expires_at: made.expires_at,
    });
    expect(await VenueDeviceModel.countDocuments()).toBe(0);
  });

  it('shows a blank venue when the venue has gone', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue);
    await VenueModel.deleteOne({ _id: venue.venueId });
    expect(await Query.previewVenuePairing({}, { code: made.code }, guest())).toMatchObject({ venue_name: '', area: '', location: '' });
  });

  it('accepts once: the device, its session, and a line in the venue’s change log', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue, 'KITCHEN', 'Kitchen tablet');
    const joined = await accept(made.code);
    expect(joined.device_session.split('.')).toHaveLength(3);
    expect(joined.device).toMatchObject({ venue_id: venue.venueId, name: 'Kitchen tablet', role: 'KITCHEN', online: true, revoked_at: null });
    expect((await refusal(() => accept(made.code))).code).toBe('VENUE_PAIRING_CODE_INVALID');
    const log = await EntityChangeLogModel.findOne({ entity_id: venue.venueId, field: 'venue_smart.device' }).lean();
    expect(log).toMatchObject({ field_label: 'Paired Device', old_value: '', new_value: 'Kitchen tablet · KITCHEN (paired by Owner)' });
    expect(JSON.stringify(log)).not.toContain(made.code);
  });

  it('refuses a bad platform or a long model name without spending the code', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue);
    expect((await refusal(() => Mutation.acceptVenuePairing({}, { code: made.code, device: { platform: 'PALM' } }, guest()))).fields).toEqual({
      platform: 'Unknown platform',
    });
    expect((await refusal(() => Mutation.acceptVenuePairing({}, { code: made.code, device: { platform: 'WEB', model: 'm'.repeat(81) } }, guest()))).message).toBe(
      'Use at most 80 characters for the model'
    );
    expect((await Mutation.acceptVenuePairing({}, { code: made.code, device: { platform: 'WEB' } }, guest())).device.model).toBe('');
  });

  it('gives the code back when the device cannot be saved', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue);
    jest.spyOn(VenueDeviceModel, 'create').mockRejectedValueOnce(new Error('write failed'));
    await expect(accept(made.code)).rejects.toThrow('write failed');
    expect(await VenuePairingCodeModel.findOne().lean()).toMatchObject({ status: 'ACTIVE', used_at: null });
    expect((await accept(made.code)).device.role).toBe('REGISTER');
  });

  it('declines: the code stops working', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue);
    expect(await Mutation.declineVenuePairing({}, { code: made.code }, guest())).toBe(true);
    expect((await refusal(() => accept(made.code))).code).toBe('VENUE_PAIRING_CODE_INVALID');
    expect((await refusal(() => Mutation.declineVenuePairing({}, { code: made.code }, guest()))).code).toBe('VENUE_PAIRING_CODE_INVALID');
  });

  it('stops a code after five minutes, and after it has been looked at ten times', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue);
    for (let look = 0; look < PAIRING_CODE_MAX_ATTEMPTS; look += 1) await Query.previewVenuePairing({}, { code: made.code }, guest());
    expect((await refusal(() => Query.previewVenuePairing({}, { code: made.code }, guest()))).code).toBe('VENUE_PAIRING_CODE_INVALID');
    const late = await createCode(venue);
    await VenuePairingCodeModel.updateOne({ status: 'ACTIVE' }, { $set: { expires_at: new Date(Date.now() - 1) } });
    expect((await refusal(() => accept(late.code))).message).toBe('This code is not valid or has expired. Ask for a new one.');
  });

  it('refuses anything but six digits before looking anything up', async () => {
    expect(await refusal(() => Query.previewVenuePairing({}, { code: '12ab56' }, guest()))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'Enter the 6-digit code',
    });
    expect(await VenuePairingThrottleModel.countDocuments()).toBe(0);
  });
});

describe('the brute-force guard', () => {
  it('locks a caller out after ten wrong codes, even for the right one, per IP and per device', async () => {
    const venue = await makeVenue();
    const made = await createCode(venue);
    const wrong = await wrongCode();
    const caller = { ...makeContext(null), req: { ip: '203.0.113.9' } as never, device_id: 'duid-1' };
    for (let attempt = 0; attempt < PAIRING_CALLER_MAX_FAILURES; attempt += 1) {
      expect((await refusal(() => Query.previewVenuePairing({}, { code: wrong }, caller))).code).toBe('VENUE_PAIRING_CODE_INVALID');
    }
    expect(await refusal(() => accept(made.code, caller))).toMatchObject({
      code: 'VENUE_PAIRING_LOCKED',
      message: 'Too many wrong codes. Wait a few minutes and try again.',
    });
    // The same phone on another network is still the same device.
    const sameDevice = { ...makeContext(null), req: { ip: '198.51.100.1' } as never, device_id: 'duid-1' };
    expect((await refusal(() => accept(made.code, sameDevice))).code).toBe('VENUE_PAIRING_LOCKED');
    // Another caller is not held back, and no IP address is stored.
    expect((await accept(made.code)).device.role).toBe('REGISTER');
    expect(JSON.stringify(await VenuePairingThrottleModel.find().lean())).not.toContain('203.0.113.9');
  });

  it('starts counting again once the window has ended', async () => {
    const wrong = await wrongCode();
    await refusal(() => Query.previewVenuePairing({}, { code: wrong }, guest()));
    await VenuePairingThrottleModel.updateMany({}, { $set: { failures: PAIRING_CALLER_MAX_FAILURES, window_ends_at: new Date(Date.now() - 1000) } });
    await refusal(() => Query.previewVenuePairing({}, { code: wrong }, guest()));
    expect((await VenuePairingThrottleModel.findOne().lean())?.failures).toBe(1);
  });

  it('counts on the winner’s row when two wrong codes race to create it, and passes on other failures', async () => {
    const wrong = await wrongCode();
    const clash = Object.assign(new Error('E11000'), { code: 11000 });
    const write = jest.spyOn(VenuePairingThrottleModel, 'updateOne');
    write.mockRejectedValueOnce(clash);
    await refusal(() => Query.previewVenuePairing({}, { code: wrong }, guest()));
    expect((await VenuePairingThrottleModel.findOne().lean())?.failures).toBe(1);
    write.mockRejectedValueOnce(new Error('down'));
    await expect(Query.previewVenuePairing({}, { code: wrong }, guest())).rejects.toThrow('down');
  });
});

describe('the Devices flag', () => {
  it('answers FEATURE_DISABLED while Venue Smart devices are off', async () => {
    const venue = await makeVenue();
    await setVenueSmartFlags(false);
    expect((await refusal(() => createCode(venue))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Query.previewVenuePairing({}, { code: '123456' }, guest()))).code).toBe('FEATURE_DISABLED');
  });
});
