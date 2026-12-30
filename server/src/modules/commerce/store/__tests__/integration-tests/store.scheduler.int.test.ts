jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

import { startClusterJob } from '@utils/clusterJob';
import { storeAdminCatalogService } from '../../store.admin.catalog.service';
import { storeAutoshipService } from '../../store.autoship.service';
import { storeOrderService } from '../../store.order.service';
import { migrateStoreCatalogue } from '../../store.migration';
import { startStoreScheduler } from '../../store.scheduler';
import { StoreProductModel } from '../../storeProduct.model';

/** The half-hourly sweep: each part runs whatever happened to the one before it. */

const sweep = async () => {
  startStoreScheduler();
  await jest.mocked(startClusterJob).mock.calls.at(-1)![0].run();
};

afterEach(() => jest.restoreAllMocks());

describe('the pet store sweep', () => {
  it('finishes what a restart cut off, then warns buyers of coming orders before it books the due ones', async () => {
    const order: string[] = [];
    jest.spyOn(storeOrderService, 'resumeSettlements').mockImplementation(async () => order.push('settle'));
    jest.spyOn(storeAdminCatalogService, 'sendBackInStock').mockImplementation(async () => order.push('stock'));
    jest.spyOn(storeAutoshipService, 'remindUpcoming').mockImplementation(async () => order.push('notice'));
    jest.spyOn(storeAutoshipService, 'runDue').mockImplementation(async () => order.push('book'));
    await sweep();
    expect(order).toEqual(['settle', 'stock', 'notice', 'book']);
  });

  it('still books the due orders when the other passes fail, or find nothing', async () => {
    jest.spyOn(storeOrderService, 'resumeSettlements').mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce(0);
    jest.spyOn(storeAdminCatalogService, 'sendBackInStock').mockRejectedValueOnce(new Error('mail down')).mockResolvedValueOnce(0);
    jest.spyOn(storeAutoshipService, 'remindUpcoming').mockRejectedValueOnce(new Error('mail down')).mockResolvedValueOnce(0);
    const book = jest.spyOn(storeAutoshipService, 'runDue').mockResolvedValue(0);
    await sweep();
    await sweep();
    expect(book).toHaveBeenCalledTimes(2);
  });
});

describe('the boot repair', () => {
  it('starts the price history of what is on sale, and does nothing the second time', async () => {
    await StoreProductModel.create({ product_name: 'Bowl', sku: 'BOWL-1', unit_cost: 90, status: 'PUBLISHED', store: { slug: 'bowl' } });
    expect(await migrateStoreCatalogue()).toMatchObject({ price_histories_started: 1 });
    expect(await migrateStoreCatalogue()).toMatchObject({ price_histories_started: 0 });
  });
});
