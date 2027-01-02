import { Types } from 'mongoose';
import { EcommBrandModel } from '../../ecommBrand.model';
import { ecommBrandService } from '../../ecommBrand.service';

const newOwner = () => new Types.ObjectId().toString();
const draftWith = (owner: string, input: Record<string, unknown>) =>
  ecommBrandService.save(owner, null, { brand_name: 'Acme Co', ...input });

describe('ecommBrand GSTIN', () => {
  it('stores a well-formed GSTIN upper-cased and trimmed, and clears it when sent empty', async () => {
    const owner = newOwner();
    const draft = await draftWith(owner, { gstin: ' 27aaaaa0000a1z5 ' });
    expect(draft.gstin).toBe('27AAAAA0000A1Z5');
    await expect(ecommBrandService.save(owner, draft.id, { gstin: '' })).resolves.toMatchObject({ gstin: '' });
  });

  it('refuses a malformed GSTIN and names the field', async () => {
    await expect(draftWith(newOwner(), { gstin: '27AAAAA' })).rejects.toMatchObject({
      message: 'Enter a valid 15-character GSTIN',
      extensions: { code: 'BAD_USER_INPUT', field: 'gstin' },
    });
    expect(await EcommBrandModel.countDocuments()).toBe(0);
  });

  it('never blocks a save over a number stored before the check, while it is unchanged', async () => {
    const draft = await draftWith(newOwner(), {});
    await EcommBrandModel.collection.updateOne({ _id: new Types.ObjectId(draft.id) }, { $set: { gstin: 'OLD123' } });

    const saved = await ecommBrandService.adminUpdate(draft.id, { gstin: 'old123', description: 'Older record' });

    expect(saved.gstin).toBe('OLD123');
    await expect(ecommBrandService.adminUpdate(draft.id, { gstin: 'OLD124' })).rejects.toThrow(
      'Enter a valid 15-character GSTIN'
    );
  });
});
