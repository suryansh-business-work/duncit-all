/**
 * A camera set up together with its phone, against the in-memory database: the
 * pairing code says what the camera is, and the camera exists once the phone
 * has joined.
 */
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { guest, makeVenue, putOnPlan, refusal, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { venueDeviceResolvers } from '@modules/venues/venueDevice/venueDevice.resolver';
import { VenuePairingCodeModel } from '@modules/venues/venueDevice/venuePairing.model';
import { logs } from '@observability/log';
import { venueCameraResolvers } from '../../venueCamera.resolver';
import { VenueCameraSourceModel } from '../../venueCameraSource.model';

const { Mutation } = venueDeviceResolvers;

type Camera = { name: string; area?: string; purpose: string };

const codeFor = async (venue: SmartVenue, camera: Camera | null, role = 'CAMERA') =>
  (await Mutation.createVenuePairingCode({}, { input: { venue_id: venue.venueId, role, device_name: 'Old Pixel', camera } }, venue.owner)).code;
const join = (code: string) => Mutation.acceptVenuePairing({}, { code, device: { platform: 'ANDROID' } }, guest());
const joinAs = async (venue: SmartVenue, camera: Camera) => join(await codeFor(venue, camera));
const cameras = async (venue: SmartVenue) => (await venueCameraResolvers.Query.venueCameraSources({}, { venue_id: venue.venueId }, venue.owner)).sources;

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('a phone that joins as a camera', () => {
  it('is a door camera that counts at once, added exactly once and only when the phone joins', async () => {
    const venue = await makeVenue();
    const code = await codeFor(venue, { name: ' Front door ', purpose: 'ENTRY' });
    await venueDeviceResolvers.Query.previewVenuePairing({}, { code }, guest());
    expect(await cameras(venue)).toEqual([]);
    const { device } = await join(code);
    expect((await refusal(() => join(code))).code).toBe('VENUE_PAIRING_CODE_INVALID');
    const added = await cameras(venue);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({
      name: 'Front door',
      area: 'Front door',
      kind: 'PHONE',
      purpose: 'ENTRY',
      capture_device_id: device.id,
      processor_device_id: device.id,
      counting_line: { x1: 0.05, y1: 0.55, x2: 0.95, y2: 0.55, in_side: 'RIGHT' },
      is_primary: true,
    });
  });

  it('is a table camera without a line or a door', async () => {
    const venue = await makeVenue();
    await joinAs(venue, { name: 'Hall', purpose: 'TABLES' });
    expect(await cameras(venue)).toEqual([expect.objectContaining({ name: 'Hall', area: '', purpose: 'TABLES', counting_line: null, is_primary: false })]);
  });

  it('is the second camera of a door that has a main one, so its visitors are counted once', async () => {
    const venue = await makeVenue();
    await joinAs(venue, { name: 'Left', area: 'Front', purpose: 'ENTRY' });
    await joinAs(venue, { name: 'Right', area: 'front', purpose: 'ENTRY' });
    await joinAs(venue, { name: 'Back', area: 'Back', purpose: 'ENTRY' });
    expect((await cameras(venue)).map((camera) => [camera.name, camera.is_primary])).toEqual([
      ['Left', true],
      ['Right', false],
      ['Back', true],
    ]);
  });

  it('is still added when another phone became the door’s main camera in the same moment', async () => {
    const venue = await makeVenue();
    await joinAs(venue, { name: 'Left', area: 'Front', purpose: 'ENTRY' });
    // What the second phone read just before the first one's camera was written.
    jest.spyOn(VenueCameraSourceModel, 'exists').mockResolvedValueOnce(null);
    await joinAs(venue, { name: 'Right', area: 'Front', purpose: 'ENTRY' });
    expect((await cameras(venue)).map((camera) => [camera.name, camera.is_primary])).toEqual([
      ['Left', true],
      ['Right', false],
    ]);
  });

  it('joins even when its camera cannot be saved, and the failure is logged', async () => {
    const venue = await makeVenue();
    const code = await codeFor(venue, { name: 'Front door', purpose: 'ENTRY' });
    const logged = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    jest.spyOn(VenueCameraSourceModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    const joined = await join(code);
    expect(joined.device.role).toBe('CAMERA');
    expect(joined.device_session.split('.')).toHaveLength(3);
    expect(await cameras(venue)).toEqual([]);
    expect(logged).toHaveBeenCalledWith(
      expect.any(String),
      'pairing-camera',
      expect.objectContaining({ venueId: venue.venueId, deviceId: joined.device.id, error: expect.objectContaining({ message: 'disk full' }) })
    );
  });

  it('adds no camera when the code says nothing about one, as older apps send it', async () => {
    const venue = await makeVenue();
    await join(await codeFor(venue, null));
    const made = await Mutation.createVenuePairingCode({}, { input: { venue_id: venue.venueId, role: 'CAMERA', device_name: 'Old app' } }, venue.owner);
    await join(made.code);
    expect(await VenueDeviceModel.countDocuments({ role: 'CAMERA' })).toBe(2);
    expect(await cameras(venue)).toEqual([]);
  });
});

describe('a code with a camera is refused before it is handed out', () => {
  it('for any device but a camera phone', async () => {
    const venue = await makeVenue();
    expect((await refusal(() => codeFor(venue, { name: 'Door', purpose: 'ENTRY' }, 'MANAGER'))).fields).toEqual({
      camera: 'Only a camera phone comes with a camera',
    });
  });

  it('for a camera without a name or a known purpose', async () => {
    const venue = await makeVenue();
    expect((await refusal(() => codeFor(venue, { name: '  ', purpose: 'PARKING' }))).fields).toEqual({
      'camera.name': 'Name the camera',
      'camera.purpose': 'Choose what the camera watches',
    });
  });

  it('when the kind of camera, or what it counts, is switched off', async () => {
    const venue = await makeVenue();
    const door = { name: 'Door', purpose: 'ENTRY' };
    const hall = { name: 'Hall', purpose: 'TABLES' };
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.FOOTFALL]);
    expect((await refusal(() => codeFor(venue, door))).code).toBe('FEATURE_DISABLED');
    expect(await codeFor(venue, hall)).toMatch(/^\d{6}$/);
    await setVenueSmartFlags(true);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.TABLE_MONITORING]);
    expect((await refusal(() => codeFor(venue, hall))).code).toBe('FEATURE_DISABLED');
    expect(await codeFor(venue, door)).toMatch(/^\d{6}$/);
    await setVenueSmartFlags(true);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.PHONE_CAMERAS]);
    expect((await refusal(() => codeFor(venue, door))).code).toBe('FEATURE_DISABLED');
  });

  it('when the venue’s plan has devices but no cameras, keeping the code it made before', async () => {
    const venue = await makeVenue('Small cafe', 'SMART');
    await codeFor(venue, null);
    expect((await refusal(() => codeFor(venue, { name: 'Door', purpose: 'ENTRY' }))).code).toBe('VENUE_PLAN_REQUIRED');
    expect(await VenuePairingCodeModel.countDocuments({ status: 'ACTIVE' })).toBe(1);
    await putOnPlan(venue.venueId);
    expect(await codeFor(venue, { name: 'Door', purpose: 'ENTRY' })).toMatch(/^\d{6}$/);
  });
});
