import { Types } from 'mongoose';
import { productOrderResolvers } from '../../productOrder.resolver';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';

const named = new Types.ObjectId();
const unnamed = new Types.ObjectId();
const gone = new Types.ObjectId();

/** Answers the one brand read with the brands still on record. */
function brandsOnRecord() {
  const lean = jest.fn().mockResolvedValue([{ _id: named, brand_name: 'Paw Co' }, { _id: unnamed }]);
  const select = jest.fn().mockReturnValue({ lean });
  return jest.spyOn(EcommBrandModel, 'find').mockReturnValue({ select } as never);
}

const brandName = (brandId: unknown, ctx: object) =>
  productOrderResolvers.OrderLineItem.brand_name({ brand_id: brandId as string }, {}, ctx as never);

afterEach(() => jest.restoreAllMocks());

describe('OrderLineItem.brand_name', () => {
  it('reads every line’s brand in one query and names the ones on record', async () => {
    const find = brandsOnRecord();
    const ctx = {};
    const names = await Promise.all([
      brandName(String(named), ctx),
      brandName(String(unnamed), ctx),
      brandName(String(gone), ctx),
      brandName(String(named), ctx),
    ]);
    expect(names).toEqual(['Paw Co', '', '', 'Paw Co']);
    expect(find).toHaveBeenCalledTimes(1);
    expect(find).toHaveBeenCalledWith({ _id: { $in: [String(named), String(unnamed), String(gone)] } });
  });

  it('answers a Duncit line without reading brands, and skips a malformed id', async () => {
    const find = brandsOnRecord();
    expect(await brandName(null, {})).toBe('');
    expect(find).not.toHaveBeenCalled();
    expect(await brandName('not-an-id', {})).toBe('');
    expect(find).toHaveBeenCalledWith({ _id: { $in: [] } });
  });
});
