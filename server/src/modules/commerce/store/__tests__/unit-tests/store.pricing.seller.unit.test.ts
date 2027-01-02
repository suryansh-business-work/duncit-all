import { Types } from 'mongoose';
import { resolveStoreLines } from '../../store.pricing';
import { StoreProductModel } from '../../storeProduct.model';
import { StoreSettingsModel } from '../../storeSettings.model';

/** The seller a product page states travels with the priced line, so the invoice can name them. */
describe('resolveStoreLines and the seller', () => {
  const id = new Types.ObjectId();
  const shelf = (facts?: Record<string, string>) =>
    jest.spyOn(StoreProductModel, 'find').mockReturnValue({
      lean: async () => [
        { _id: id, product_name: 'Rope toy', unit_cost: 200, stock: 5, images: [], variants: [], store: { title: 'Rope toy', slug: 'rope-toy', ...(facts ? { facts } : {}) } },
      ],
    } as never);

  afterEach(() => jest.restoreAllMocks());

  it('copies the stated seller onto the line', async () => {
    shelf({ seller: 'Paws Traders, Gomti Nagar, Lucknow' });
    const [line] = await resolveStoreLines([{ product_id: id.toHexString(), qty: 1 }], new StoreSettingsModel({}));
    expect(line).toMatchObject({ name: 'Rope toy', seller: 'Paws Traders, Gomti Nagar, Lucknow' });
  });

  it('leaves it blank while the page states none', async () => {
    shelf();
    const [line] = await resolveStoreLines([{ product_id: id.toHexString(), qty: 1 }], new StoreSettingsModel({}));
    expect(line.seller).toBe('');
  });
});
