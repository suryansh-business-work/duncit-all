import { ACTOR, cityViewer, entity, person, quietWorld, USER_ID, viewer } from '../fixtures.upper';
import { Types } from 'mongoose';
import { StrategicAuditModel, StrategicEntityModel, StrategicShortlistModel } from '../../strategic.model';
import { shortlistService } from '../../strategic.shortlist';

beforeEach(quietWorld);

async function around() {
  await person('Asha', ['ONBOARDING_MANAGER'], { id: USER_ID });
  const anchor = await entity('VENUE', 'The Barn');
  const [one, two] = [await entity('HOST', 'Meera'), await entity('HOST', 'Ravi')];
  return { anchor_id: String(anchor._id), one: String(one._id), two: String(two._id) };
}

describe('a shortlist', () => {
  it('keeps the picked records in order, once each, with who made it', async () => {
    const { anchor_id, one, two } = await around();
    const saved = await shortlistService.save(viewer(), { name: '  First visits ', anchor_id, entity_ids: [two, one, two], note: ' Call on Monday ' });
    expect(saved).toMatchObject({ name: 'First visits', note: 'Call on Monday', anchor_id, created_by: ACTOR.name, entities: [{ name: 'Ravi' }, { name: 'Meera' }] });
    await expect(shortlistService.list(viewer(), anchor_id)).resolves.toEqual([saved]);
    expect(await StrategicAuditModel.findOne({ action: 'SAVE_SHORTLIST' }).lean()).toMatchObject({ entity_id: anchor_id, detail: 'First visits: 2', actor: ACTOR });
  });

  it('is replaced by its id, under its own anchor only', async () => {
    const { anchor_id, one, two } = await around();
    const { id } = await shortlistService.save(viewer(), { name: 'First', anchor_id, entity_ids: [one] });
    await expect(shortlistService.save(viewer(), { id, name: 'Second', anchor_id, entity_ids: [two] })).resolves.toMatchObject({ id, name: 'Second', note: '', entities: [{ name: 'Ravi' }] });
    const missing = { message: 'Shortlist not found', extensions: { code: 'NOT_FOUND' } };
    await expect(shortlistService.save(viewer(), { id, name: 'Moved', anchor_id: one, entity_ids: [two] })).rejects.toMatchObject(missing);
    await expect(shortlistService.save(viewer(), { id: 'nonsense', name: 'Second', anchor_id, entity_ids: [two] })).rejects.toMatchObject(missing);
    await expect(StrategicShortlistModel.countDocuments()).resolves.toBe(1);
  });

  it('needs a name and 1 to 200 records', async () => {
    const { anchor_id, one } = await around();
    const save = (over: object) => shortlistService.save(viewer(), { name: 'First', anchor_id, entity_ids: [one], ...over });
    await expect(save({ name: '  ' })).rejects.toThrow('Give the shortlist a name.');
    await expect(save({ entity_ids: [] })).rejects.toThrow('A shortlist holds 1 to 200 records.');
    await expect(save({ entity_ids: Array.from({ length: 201 }, () => String(new Types.ObjectId())) })).rejects.toThrow('A shortlist holds 1 to 200 records.');
    await expect(save({ entity_ids: [String(new Types.ObjectId())] })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(StrategicShortlistModel.countDocuments()).resolves.toBe(0);
  });

  it('drops a record that no longer exists, and one saved by nobody still opens', async () => {
    const { anchor_id, one, two } = await around();
    await shortlistService.save(viewer(), { name: 'First', anchor_id, entity_ids: [one, two] });
    await StrategicEntityModel.deleteOne({ _id: one });
    await StrategicShortlistModel.collection.updateMany({}, { $unset: { created_by: 1 } });
    await expect(shortlistService.list(viewer(), anchor_id)).resolves.toMatchObject([{ created_by: '', entities: [{ name: 'Ravi' }] }]);
  });

  it('is deleted once, leaving its records alone', async () => {
    const { anchor_id, one } = await around();
    const { id } = await shortlistService.save(viewer(), { name: 'First', anchor_id, entity_ids: [one] });
    await expect(shortlistService.remove(viewer(), id)).resolves.toBe(true);
    for (const gone of [id, 'nonsense']) await expect(shortlistService.remove(viewer(), gone)).rejects.toThrow('Shortlist not found');
    await expect(StrategicEntityModel.countDocuments()).resolves.toBe(3);
    expect(await StrategicAuditModel.findOne({ action: 'DELETE_SHORTLIST' }).lean()).toMatchObject({ entity_id: anchor_id, detail: 'First' });
  });

  it('is not shown outside the viewer\'s city', async () => {
    const { anchor_id } = await around();
    await expect(shortlistService.list(cityViewer('Pune'), anchor_id)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});
