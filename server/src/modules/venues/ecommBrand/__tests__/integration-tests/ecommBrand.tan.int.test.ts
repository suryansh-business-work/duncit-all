import { Types } from 'mongoose';
import { EcommBrandModel } from '../../ecommBrand.model';
import { ecommBrandService } from '../../ecommBrand.service';

const newOwner = () => new Types.ObjectId().toString();
const draftWith = (owner: string, input: Record<string, unknown>) =>
  ecommBrandService.save(owner, null, { brand_name: 'Acme Co', ...input });

describe('ecommBrand TAN', () => {
  it('stores a TAN upper-cased and trimmed', async () => {
    const draft = await draftWith(newOwner(), { tan: '  pnea12345b ' });
    expect(draft.tan).toBe('PNEA12345B');
  });

  it('is optional: a brand saved without one has an empty TAN', async () => {
    const draft = await draftWith(newOwner(), {});
    expect(draft.tan).toBe('');
  });

  it.each(['PNEA1234B', 'PNE112345B', 'PNEA12345', 'PNEA123456', 'PNEA-2345B'])(
    'refuses the malformed TAN %s and names the field',
    async (tan) => {
      await expect(draftWith(newOwner(), { tan })).rejects.toMatchObject({
        message: 'Enter a valid 10-character TAN',
        extensions: { code: 'BAD_USER_INPUT', field: 'tan' },
      });
    }
  );

  it('keeps the stored TAN when an older client saves without the field', async () => {
    const owner = newOwner();
    const draft = await draftWith(owner, { tan: 'PNEA12345B' });
    const again = await ecommBrandService.save(owner, draft.id, { description: 'Updated' });
    expect(again.tan).toBe('PNEA12345B');
  });

  it('reads an empty TAN for a brand stored before the field existed', async () => {
    const draft = await draftWith(newOwner(), {});
    await EcommBrandModel.collection.updateOne({ _id: new Types.ObjectId(draft.id) }, { $unset: { tan: '' } });
    const again = await ecommBrandService.adminUpdate(draft.id, { description: 'Older record' });
    expect(again.tan).toBe('');
  });

  it('reads an empty TAN for a brand whose stored value is null', async () => {
    const draft = await draftWith(newOwner(), {});
    await EcommBrandModel.collection.updateOne({ _id: new Types.ObjectId(draft.id) }, { $set: { tan: null } });
    const again = await ecommBrandService.adminUpdate(draft.id, { description: 'Null record' });
    expect(again.tan).toBe('');
  });

  it('clears the TAN only when an empty value is sent', async () => {
    const owner = newOwner();
    const draft = await draftWith(owner, { tan: 'PNEA12345B' });
    const cleared = await ecommBrandService.save(owner, draft.id, { tan: '' });
    expect(cleared.tan).toBe('');
  });

  it('is editable by an admin and never shown on the public brand card', async () => {
    const draft = await draftWith(newOwner(), {});
    const edited = await ecommBrandService.adminUpdate(draft.id, { tan: 'DELB54321C' });
    expect(edited.tan).toBe('DELB54321C');
    const card = await ecommBrandService.publicCard(draft.id);
    expect(card?.tan).toBe('');
  });
});
