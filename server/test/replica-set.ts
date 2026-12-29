import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { resetTransactionSupportProbe } from '@utils/mongoTransaction';

/**
 * Runs one integration suite against a replica set, as production does.
 *
 * The shared in-memory MongoDB (global-setup) is a standalone, where
 * `withTransaction` degrades to plain writes. Whatever only a transaction does —
 * roll back, conflict, abort on a duplicate key — is invisible there, so a money
 * flow that relies on it needs this. Call once at the top of the suite.
 */
export function useReplicaSet(): void {
  let replicaSet: MongoMemoryReplSet | undefined;
  // The first test also loads the modules the services import lazily.
  jest.setTimeout(30_000);

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' }, instanceOpts: [{ launchTimeout: 60_000 }] });
    await mongoose.disconnect();
    await mongoose.connect(replicaSet.getUri('money'));
    resetTransactionSupportProbe();
    // A transaction cannot create a unique index it depends on, so every one exists first.
    await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).createIndexes()));
  }, 120_000);

  afterAll(async () => {
    await mongoose.disconnect();
    resetTransactionSupportProbe();
    await replicaSet?.stop();
  });
}
