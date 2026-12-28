/**
 * "Your spaces": what each space is for, its photo and its AI switch, a table
 * space staying one thing with the floor plan's table whichever page saves it,
 * and an app from before all this never losing what it does not know about.
 */
import { Types } from 'mongoose';
import { LocationModel } from '@modules/platform/location/location.model';
import { makeVenue, refusal, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { venueTableResolvers } from '@modules/venues/venueTable/venueTable.resolver';
import { VenueModel } from '../../venue.model';
import { venueService } from '../../venue.service';

const PHOTO = 'https://ik.imagekit.io/duncit/table-5.jpg';
type Space = Record<string, unknown>;

const saveSpaces = (venue: SmartVenue, items: (Space | null)[]) => venueService.updateSetup(venue.ownerId, venue.venueId, { capacity_items: items });
const liveTables = (venue: SmartVenue) => VenueTableModel.find({ venue_id: venue.venueId, active: true }).sort({ label_key: 1 }).lean();
const refused = async (venue: SmartVenue, item: Space) => (await refusal(() => saveSpaces(venue, [item]))).message;

beforeAll(async () => {
  await VenueTableModel.init();
});

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('what a space is for', () => {
  it('keeps the kind, the photo and the words for Other, and adds up the total', async () => {
    const venue = await makeVenue();
    const saved = await saveSpaces(venue, [
      { label: 'Banquet', capacity: 120, kind: 'HALL', photo_url: ` ${PHOTO} ` },
      { label: 'Deck', capacity: 30, kind: 'OTHER', kind_other: ' Pool side ' },
    ]);
    expect(saved.capacity).toBe(150);
    expect(saved.capacity_items).toEqual([
      { label: 'Banquet', capacity: 120, kind: 'HALL', kind_other: '', photo_url: PHOTO, ai_enabled: false, table_id: null },
      { label: 'Deck', capacity: 30, kind: 'OTHER', kind_other: 'Pool side', photo_url: '', ai_enabled: false, table_id: null },
    ]);
    expect(await liveTables(venue)).toHaveLength(0);
  });

  it('refuses a kind it does not know, Other with no words or too many, and a photo that is not a web address', async () => {
    const venue = await makeVenue();
    expect(await refused(venue, { label: 'A', capacity: 5, kind: 'SHIP' })).toBe('Choose what this capacity is for');
    expect(await refused(venue, { label: 'A', capacity: 5, kind: 'OTHER', kind_other: '  ' })).toBe('Say what this space is');
    expect(await refused(venue, { label: 'A', capacity: 5, kind: 'OTHER', kind_other: 'x'.repeat(41) })).toBe('Use at most 40 characters to say what the space is');
    expect(await refused(venue, { label: 'A', capacity: 5, kind: 'HALL', photo_url: 'javascript:alert(1)' })).toBe('Add the photo of "A" again');
  });

  it('refuses the AI switch on anything but a table', async () => {
    const venue = await makeVenue();
    expect(await refused(venue, { label: 'Banquet', capacity: 90, kind: 'HALL', ai_enabled: true })).toBe('AI table status is only for a table');
    const saved = await saveSpaces(venue, [{ label: 'Banquet', capacity: 90, kind: 'HALL', ai_enabled: false }]);
    expect(saved.capacity_items[0].ai_enabled).toBe(false);
  });

  it('serves the kinds and limits the form needs', () => {
    expect(venueService.registrationConfig()).toMatchObject({
      space_kinds: ['TABLE', 'HALL', 'ROOM', 'ROOFTOP', 'GARDEN', 'STUDIO', 'COURT', 'OTHER'],
      space_kind_other_max_length: 40,
      space_label_max_length: 80,
      space_capacity_max: 100_000,
      table_label_max_length: 20,
      table_seats_max: 50,
    });
  });
});

describe('an app from before spaces had a kind', () => {
  it('reads a venue whose list of spaces was stored as nothing', async () => {
    const venue = await makeVenue();
    await VenueModel.collection.updateOne({ _id: new Types.ObjectId(venue.venueId) }, { $set: { capacity_items: null } });
    const read = await venueService.getMine(venue.ownerId, venue.venueId);
    expect(read?.capacity_items).toEqual([]);
  });

  it('sends only a name and a number, and loses nothing', async () => {
    const venue = await makeVenue();
    const [table, other] = (
      await saveSpaces(venue, [
        { label: 'Table number 5', capacity: 4, kind: 'TABLE', photo_url: PHOTO, ai_enabled: false },
        { label: 'Deck', capacity: 30, kind: 'OTHER', kind_other: 'Pool side' },
      ])
    ).capacity_items;
    const saved = await saveSpaces(venue, [
      { label: 'table NUMBER 5', capacity: 6 },
      { label: 'Deck', capacity: 35 },
    ]);
    expect(saved.capacity_items).toEqual([
      { ...table, label: 'table NUMBER 5', capacity: 6 },
      { ...other, capacity: 35 },
    ]);
    expect(await liveTables(venue)).toMatchObject([{ label: 'table NUMBER 5', seats: 6, ai_status_enabled: false }]);
  });

  it('lets a newer app clear the photo and the kind on purpose', async () => {
    const venue = await makeVenue();
    await saveSpaces(venue, [{ label: 'Banquet', capacity: 90, kind: 'HALL', photo_url: PHOTO }]);
    const saved = await saveSpaces(venue, [{ label: 'Banquet', capacity: 90, kind: null, photo_url: '' }]);
    expect(saved.capacity_items[0]).toMatchObject({ kind: null, photo_url: '' });
  });
});

describe('a table space and the floor plan', () => {
  it('adds the table with its own QR, AI on unless turned off', async () => {
    const venue = await makeVenue();
    const saved = await saveSpaces(venue, [
      { label: 'Table number 5', capacity: 4, kind: 'TABLE' },
      { label: 'Table 6', capacity: 2, kind: 'TABLE', ai_enabled: false },
    ]);
    const tables = await liveTables(venue);
    expect(tables).toMatchObject([
      { label: 'Table 6', seats: 2, ai_status_enabled: false },
      { label: 'Table number 5', seats: 4, ai_status_enabled: true, status: 'AVAILABLE' },
    ]);
    expect(tables[0].qr_token).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(saved.capacity_items.map((item) => [item.ai_enabled, item.table_id])).toEqual([
      [true, String(tables[1]._id)],
      [false, String(tables[0]._id)],
    ]);
  });

  it('takes over a table already on the floor plan under that name, keeping its QR', async () => {
    const venue = await makeVenue();
    const table = await venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label: 'T1', seats: 2, area: 'Patio' } }, venue.owner);
    const saved = await saveSpaces(venue, [{ label: 't1', capacity: 4, kind: 'TABLE' }]);
    expect(saved.capacity_items[0].table_id).toBe(table.id);
    expect(await liveTables(venue)).toMatchObject([{ label: 't1', seats: 4, area: 'Patio', qr_token: table.qr_token }]);
  });

  it('renames the same table when its id comes back, and never follows an id that is not the space it stored', async () => {
    const venue = await makeVenue();
    const stranger = await makeVenue('Other cafe');
    const [theirs] = (await saveSpaces(stranger, [{ label: 'T1', capacity: 2, kind: 'TABLE' }])).capacity_items;
    const [mine] = (await saveSpaces(venue, [{ label: 'T1', capacity: 2, kind: 'TABLE' }])).capacity_items;

    const renamed = await saveSpaces(venue, [{ label: 'Window', capacity: 2, kind: 'TABLE', table_id: mine.table_id }]);
    expect(renamed.capacity_items[0].table_id).toBe(mine.table_id);

    const forged = await saveSpaces(venue, [{ label: 'Stolen', capacity: 9, kind: 'TABLE', table_id: theirs.table_id }]);
    expect(forged.capacity_items[0].table_id).not.toBe(theirs.table_id);
    expect(await liveTables(stranger)).toMatchObject([{ label: 'T1', seats: 2 }]);
  });

  it('follows the floor plan rules: name length, letters, seats, and one name each', async () => {
    const venue = await makeVenue();
    expect(await refused(venue, { label: 'T'.repeat(21), capacity: 2, kind: 'TABLE' })).toContain('Use at most 20 characters for the table name');
    expect(await refused(venue, { label: 'Table no. 5', capacity: 2, kind: 'TABLE' })).toBe('Use letters, numbers, spaces, - or _ for the table name "Table no. 5"');
    expect(await refused(venue, { label: 'T1', capacity: 51, kind: 'TABLE' })).toBe('A table holds at most 50 people');
    const twice = await refusal(() => saveSpaces(venue, [{ label: 'T1', capacity: 2, kind: 'TABLE' }, { label: 't1', capacity: 4, kind: 'HALL' }]));
    expect(twice.message).toBe('Two spaces are called T1. Give each its own name');
    expect(await liveTables(venue)).toHaveLength(0);
  });

  it('refuses a rename onto a table that is on the floor plan already', async () => {
    const venue = await makeVenue();
    await venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label: 'Bar', seats: 2 } }, venue.owner);
    const [mine] = (await saveSpaces(venue, [{ label: 'T1', capacity: 2, kind: 'TABLE' }])).capacity_items;
    expect(await refusal(() => saveSpaces(venue, [{ label: 'bar', capacity: 2, kind: 'TABLE', table_id: mine.table_id }]))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'There is already a table called bar',
    });
    expect((await venueService.getMine(venue.ownerId, venue.venueId))?.capacity_items[0].label).toBe('T1');
  });

  it('passes on a failure that is not about the name', async () => {
    const venue = await makeVenue();
    jest.spyOn(VenueTableModel, 'create').mockRejectedValueOnce(new Error('database is away'));
    await expect(saveSpaces(venue, [{ label: 'T1', capacity: 2, kind: 'TABLE' }])).rejects.toThrow('database is away');
  });

  it('leaves a deleted table deleted until its space changes, and keeps the table of a removed space', async () => {
    const venue = await makeVenue();
    const [mine] = (await saveSpaces(venue, [{ label: 'T1', capacity: 2, kind: 'TABLE' }])).capacity_items;
    await venueTableResolvers.Mutation.deleteVenueTable({}, { id: mine.table_id as string }, venue.owner);

    await saveSpaces(venue, [{ ...mine }, { label: 'Hall', capacity: 40, kind: 'HALL' }]);
    expect(await liveTables(venue)).toHaveLength(0);

    const changed = await saveSpaces(venue, [{ ...mine, capacity: 3 }, { label: 'Hall', capacity: 40, kind: 'HALL' }]);
    expect(changed.capacity_items[0].table_id).not.toBe(mine.table_id);
    expect(await liveTables(venue)).toMatchObject([{ label: 'T1', seats: 3 }]);

    await saveSpaces(venue, [{ label: 'Hall', capacity: 40, kind: 'HALL' }]);
    expect(await liveTables(venue)).toHaveLength(1);
  });

  it('follows a rename and new seats made on the Tables page, total included', async () => {
    const venue = await makeVenue();
    const [mine] = (await saveSpaces(venue, [{ label: 'T1', capacity: 2, kind: 'TABLE' }, { label: 'Hall', capacity: 40, kind: 'HALL' }])).capacity_items;
    await venueTableResolvers.Mutation.saveVenueTable({}, { input: { id: mine.table_id, venue_id: venue.venueId, label: 'Window', seats: 6 } }, venue.owner);
    const after = await venueService.getMine(venue.ownerId, venue.venueId);
    expect(after).toMatchObject({ capacity: 46, capacity_items: [{ label: 'Window', capacity: 6, kind: 'TABLE' }, { label: 'Hall', capacity: 40 }] });
  });

  it('is not shown to guests: neither the AI switch nor the table id', async () => {
    const venue = await makeVenue();
    await saveSpaces(venue, [{ label: 'T1', capacity: 2, kind: 'TABLE', photo_url: PHOTO }]);
    expect((await venueService.getPublicById(venue.venueId))?.capacity_items).toEqual([
      { label: 'T1', capacity: 2, kind: 'TABLE', kind_other: '', photo_url: PHOTO, ai_enabled: false, table_id: null },
    ]);
  });
});

describe('every other way a venue is saved', () => {
  const step1 = (items: Space[]) => ({ city: 'Lucknow', venue_name: 'Brew Lab', capacity_items: items });
  const step3 = { owner_name: 'Asha Rao', owner_email: 'asha@example.com', owner_phone: '9876543210' };

  beforeEach(async () => {
    await LocationModel.create({ location_id: `loc-${new Types.ObjectId()}`, location_name: 'Lucknow', city: 'Lucknow', location_image: 'https://img.example.test/lko.jpg', location_pincode: '226001' });
  });

  it('links tables from the approved edit, and changes no table when another part of the edit is refused', async () => {
    const venue = await makeVenue();
    const items = [{ label: 'T1', capacity: 2, kind: 'TABLE' }];
    await expect(venueService.updateApproved(venue.ownerId, venue.venueId, { capacity_items: items, gstin: 'nope' })).rejects.toThrow('GSTIN');
    expect(await liveTables(venue)).toHaveLength(0);
    const saved = await venueService.updateApproved(venue.ownerId, venue.venueId, { capacity_items: items });
    expect(saved.capacity_items[0].table_id).toBe(String((await liveTables(venue))[0]._id));
  });

  it('links tables from a console create and a console edit', async () => {
    const ownerUserId = new Types.ObjectId().toHexString();
    const created = await venueService.adminCreate({ ownerUserId, step1: step1([{ label: 'T1', capacity: 2, kind: 'TABLE' }]), step2: {}, step3 });
    const [table] = await VenueTableModel.find({ venue_id: created.id }).lean();
    expect(created.capacity_items[0].table_id).toBe(String(table._id));

    const edited = await venueService.adminUpdate(created.id, { step1: step1([{ label: 'T1', capacity: 8 }]), step2: {}, step3 });
    expect(edited.capacity_items[0]).toMatchObject({ kind: 'TABLE', capacity: 8, table_id: String(table._id) });
    expect((await VenueTableModel.findById(table._id).lean())?.seats).toBe(8);
    expect((await VenueModel.findById(created.id).lean())?.capacity).toBe(8);
  });

  it('links tables from the owner registration step', async () => {
    const owner = new Types.ObjectId().toHexString();
    const saved = await venueService.submitStep1(owner, step1([{ label: 'T1', capacity: 2, kind: 'TABLE' }]));
    expect(await VenueTableModel.countDocuments({ _id: saved.capacity_items[0].table_id, venue_id: saved.id })).toBe(1);
  });
});
