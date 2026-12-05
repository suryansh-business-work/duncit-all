import { FeatureFlagModel } from '@modules/platform/settings/settings.model';
import {
  invalidateFeatureFlagCache,
  PRODUCT_VISIBILITY_FLAG,
} from '@modules/platform/settings/featureFlag.gate';
import { FLAG_GROUP, SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';

/**
 * Turns the product system flag ON for a suite.
 *
 * `is_product_visible` ships OFF, and the server honours it — product
 * operations refuse, and a pod checkout cannot carry shop lines while it is
 * off. A suite that exercises the shop is describing a server with the feature
 * enabled, and says so here. Collections are wiped between tests, so this
 * belongs in a `beforeEach`.
 *
 * Deliberately NOT in `@test/harness`: that module builds the whole Apollo
 * schema on import, which is far more than a suite needs to flip one flag.
 */
export async function enableProducts(): Promise<void> {
  await FeatureFlagModel.updateOne(
    { key: PRODUCT_VISIBILITY_FLAG },
    { $set: { name: 'Product Features Visible', enabled: true, is_system: true } },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
}

/** The other half: the shop switched off, for a suite asserting the refusal. */
export async function disableProducts(): Promise<void> {
  await FeatureFlagModel.updateOne(
    { key: PRODUCT_VISIBILITY_FLAG },
    { $set: { name: 'Product Features Visible', enabled: false, is_system: true } },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
}

/**
 * Turns Support and every one of its micro flags ON for a suite, as the seed
 * ships them. A key with no row is off, so on a wiped test database Support's
 * resolvers answer FEATURE_DISABLED before their own sign-in and role checks
 * run. A suite about those checks describes a server with Support on.
 * Collections are wiped between tests, so this belongs in a `beforeEach`
 * (or the `beforeAll` that does the work).
 */
export async function enableSupport(): Promise<void> {
  await FeatureFlagModel.updateOne(
    { key: FLAG_GROUP.SUPPORT },
    { $set: { name: 'Support', enabled: true, is_system: true, parent_key: null } },
    { upsert: true },
  );
  await FeatureFlagModel.bulkWrite(
    Object.values(SUPPORT_FLAG).map((key) => ({
      updateOne: {
        filter: { key },
        update: { $set: { name: key, enabled: true, is_system: true, parent_key: FLAG_GROUP.SUPPORT } },
        upsert: true,
      },
    })),
  );
  invalidateFeatureFlagCache();
}
