import { logs } from '@duncit/logs';

import { graphqlRequest } from '@/services/graphql.client';
import { errorCode } from '@/utils/errors';

import {
  RuntimeRecordFootfallDocument,
  RuntimeStreamGapDocument,
  RuntimeTableOccupancyDocument,
} from '../queries';
import { nextEntry, settleEntry, type Outbox, type OutboxEntry } from './outbox';
import { OCCUPANCY_CHUNK } from './payloads';
import { syncProblemOf, type SyncProblem } from './syncErrors';

/** Sends one queue entry with the camera phone's session. */
async function sendEntry(entry: OutboxEntry, sourceId: string, token: string): Promise<void> {
  const base = { deviceSession: token, source_id: sourceId };
  if (entry.kind === 'footfall') {
    await graphqlRequest(RuntimeRecordFootfallDocument, {
      ...base,
      batch_id: entry.item.batchId,
      events: entry.item.events,
    });
  } else if (entry.kind === 'gap') {
    await graphqlRequest(RuntimeStreamGapDocument, {
      ...base,
      from: entry.item.from,
      to: entry.item.to,
    });
  } else {
    await graphqlRequest(RuntimeTableOccupancyDocument, { ...base, updates: entry.items });
  }
}

/** Where the queue lives while it is sent: read fresh before each entry, so counts added meanwhile stay queued. */
export interface OutboxCell {
  read: () => Outbox;
  write: (next: Outbox) => void;
}

/**
 * Sends the queue oldest first until it is empty, or until a call fails for a
 * reason worth waiting out (no internet, a server hiccup, the lease gone):
 * that reason is answered and the rest stays queued. An entry the server
 * refuses for good (too old, a table that no longer exists) is dropped and
 * counted, so it never blocks the queue.
 */
export async function drain(
  cell: OutboxCell,
  sourceId: string,
  token: string,
): Promise<SyncProblem | null> {
  for (
    let entry = nextEntry(cell.read(), OCCUPANCY_CHUNK);
    entry;
    entry = nextEntry(cell.read(), OCCUPANCY_CHUNK)
  ) {
    try {
      await sendEntry(entry, sourceId, token);
      cell.write(settleEntry(cell.read(), entry, false));
    } catch (error) {
      const problem = syncProblemOf(error);
      logs.mobileApp.warn('venue-smart', 'sync', {
        code: errorCode(error),
        problem,
        kind: entry.kind,
      });
      if (problem !== 'refused') return problem;
      cell.write(settleEntry(cell.read(), entry, true));
    }
  }
  return null;
}
