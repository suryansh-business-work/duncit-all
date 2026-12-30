import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import '../../search.register';
import { closeSearchClient, searchClient } from '../../search.config';

/** A replica-set MongoDB (change streams need one) and this run's own index prefix on the real node. */
export async function startCluster(prefix: string) {
  const url = process.env.OPENSEARCH_TEST_URL;
  if (!url) throw new Error('Set OPENSEARCH_TEST_URL to an OpenSearch node with analysis-icu (see infra/opensearch/README.md).');
  process.env.OPENSEARCH_URL = url;
  process.env.OPENSEARCH_INDEX_PREFIX = `${prefix}-${process.pid}`;
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri('search-cluster'));
  return {
    stop: async () => {
      await searchClient().indices.delete({ index: `${process.env.OPENSEARCH_INDEX_PREFIX}-*` });
      await closeSearchClient();
      await mongoose.disconnect();
      await mongo.stop();
    },
  };
}

/** Wait for `check` to hold, as a caller waits for a change to become searchable. Returns how long it took. */
export async function eventually(check: () => Promise<boolean>, withinMs = 10_000): Promise<number> {
  const startedAt = Date.now();
  while (!(await check())) {
    if (Date.now() - startedAt > withinMs) throw new Error(`not true within ${withinMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return Date.now() - startedAt;
}
