import { WaUserLeadModel } from '../../whatsapp.model';
import { leadSelectionFilter } from '../../whatsapp.filters';
import { waLeads } from '../../whatsapp.leads';
import { whatsappData } from '../../whatsapp.data';

/** Deleting a selection of WhatsApp leads: ticked ids, a range of rows, or every match. */
const KEY = { connection_key: 'default' };
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const BY_NAME = { sort_by: 'name', sort_dir: 'asc' };

/** Five leads named A to E, in two cities. */
async function seed() {
  const names = ['C', 'A', 'E', 'B', 'D'];
  return WaUserLeadModel.insertMany(
    names.map((name, index) => ({ ...KEY, name, phone: `9196${10_000_000 + index}`, city: name < 'D' ? 'Lucknow' : 'Delhi' }))
  );
}

const names = async () => (await WaUserLeadModel.find().sort({ name: 1 }).lean()).map((lead) => lead.name);

describe('deleting a selection of leads', () => {
  it('deletes the rows of a range in the order the view lists them', async () => {
    await seed();

    const removed = await whatsappData.deleteSelectedLeads({ row_from: 2, row_to: 4, query: BY_NAME }, 3);

    expect(removed).toBe(3);
    expect(await names()).toEqual(['A', 'E']);
  });

  it('counts the rows inside the filtered view, and stops at its last row', async () => {
    await seed();
    const query = { ...BY_NAME, search: '', advanced: { match: 'ALL', rules: [{ field: 'city', op: 'eq', value: 'Lucknow' }], groups: [] } };

    const removed = await whatsappData.deleteSelectedLeads({ row_from: 2, row_to: 40, query }, 2);

    expect(removed).toBe(2);
    expect(await names()).toEqual(['A', 'D', 'E']);
  });

  it('follows a descending sort', async () => {
    await seed();

    await whatsappData.deleteSelectedLeads({ row_from: 1, row_to: 2, query: { sort_by: 'name', sort_dir: 'desc' } }, 2);

    expect(await names()).toEqual(['A', 'B', 'C']);
  });

  it('deletes every match, and the ticked ids', async () => {
    const docs = await seed();

    expect(await whatsappData.deleteSelectedLeads({ ids: [String(docs[0]._id)] }, 1)).toBe(1);
    expect(await whatsappData.deleteSelectedLeads({ all_matching: true, query: {} }, 4)).toBe(4);
    expect(await WaUserLeadModel.countDocuments()).toBe(0);
  });

  it('deletes nothing when the selection no longer holds the number confirmed', async () => {
    await seed();

    await expect(whatsappData.deleteSelectedLeads({ all_matching: true, query: {} }, 4)).rejects.toMatchObject(badInput);
    expect(await WaUserLeadModel.countDocuments()).toBe(5);
  });

  it.each([
    ['no first row', { row_to: 3 }],
    ['no last row', { row_from: 3 }],
    ['a first row of zero', { row_from: 0, row_to: 3 }],
    ['a last row before the first', { row_from: 3, row_to: 2 }],
    ['rows past the end', { row_from: 9, row_to: 12 }],
  ])('refuses %s', async (_case, selection) => {
    await seed();

    await expect(whatsappData.deleteSelectedLeads(selection, 1)).rejects.toMatchObject(badInput);
    expect(await WaUserLeadModel.countDocuments()).toBe(5);
  });

  it('gives bulk edits the same rows as a delete', async () => {
    await seed();

    const changed = await waLeads.bulkUpdate({ selection: { row_from: 1, row_to: 2, query: BY_NAME }, add_tags: ['first'] }, 'Tester');

    expect(changed).toBe(2);
    const tagged = await WaUserLeadModel.find({ tags: 'first' }).sort({ name: 1 }).lean();
    expect(tagged.map((lead) => lead.name)).toEqual(['A', 'B']);
  });

  it('leaves selections without rows as they were', async () => {
    const docs = await seed();

    const filter = await leadSelectionFilter({ ids: [String(docs[1]._id)] });

    expect(await WaUserLeadModel.countDocuments(filter)).toBe(1);
  });
});
