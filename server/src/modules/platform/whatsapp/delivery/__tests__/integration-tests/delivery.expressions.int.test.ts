import mongoose from 'mongoose';
import { COMMUNICATION_STATE, MESSAGE_LOG_SOURCE, MESSAGE_LOG_STATE, RECIPIENT_STATE, SOURCE_BY_EVENT_KEY } from '../../delivery.expressions';
import { communicationState, messageLogState, recipientState, type DeliveryStamps } from '../../delivery.lifecycle';

/**
 * The log filters, sorts and counts by state inside MongoDB, and the drawer
 * works the state out in TypeScript. The same row must get the same answer
 * from both, so every row here goes through a real aggregate and the
 * TypeScript function, and the two are compared.
 */

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);
// Far enough either side of the 72-hour UNKNOWN line that the test's own run time cannot cross it.
const FRESH = ago(1);
const OLD = ago(100);

const STAMPS: { name: string; stamps: DeliveryStamps }[] = [
  { name: 'nothing heard', stamps: {} },
  { name: 'sent', stamps: { wa_sent_at: ago(0.9) } },
  { name: 'delivered', stamps: { wa_sent_at: ago(0.9), delivered_at: ago(0.8) } },
  { name: 'read', stamps: { delivered_at: ago(0.8), read_at: ago(0.7) } },
  { name: 'replied', stamps: { read_at: ago(0.7), replied_at: ago(0.6) } },
  { name: 'failed', stamps: { failed_at: ago(0.8) } },
  { name: 'expired', stamps: { expired_at: ago(0.8), wa_sent_at: ago(0.9) } },
  { name: 'failed then delivered', stamps: { failed_at: ago(0.8), delivered_at: ago(0.5) } },
  { name: 'stamps written as null', stamps: { delivered_at: null, read_at: null } },
];

const collection = (name: string) => mongoose.connection.db!.collection(name);

async function statesOf(name: string, rows: Record<string, unknown>[], expression: unknown) {
  const { insertedIds } = await collection(name).insertMany(rows.map((row) => ({ ...row })));
  const out = await collection(name)
    .aggregate<{ _id: unknown; state: string }>([{ $addFields: { state: expression } }, { $project: { state: 1 } }])
    .toArray();
  const byId = new Map(out.map((doc) => [String(doc._id), doc.state]));
  return Object.values(insertedIds).map((id) => byId.get(String(id)));
}

function messageRows(): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  for (const status of ['SENDING', 'SKIPPED', 'FAILED', 'SENT', 'SOMETHING_NEW']) {
    for (const created_at of [FRESH, OLD, undefined]) {
      for (const { stamps } of STAMPS) rows.push({ status, ...(created_at ? { created_at } : {}), ...stamps });
    }
  }
  return rows;
}

describe('MESSAGE_LOG_STATE and messageLogState', () => {
  it('give every message log row the same state', async () => {
    const rows = messageRows();
    const fromMongo = await statesOf('parity_message_log', rows, MESSAGE_LOG_STATE);
    const now = new Date();
    const fromCode = rows.map((row) => messageLogState(row as { status: string }, now));
    expect(fromMongo).toEqual(fromCode);
    // The comparison is only worth something if the rows cover the whole lifecycle.
    expect(new Set(fromCode)).toEqual(new Set(['QUEUED', 'SKIPPED', 'FAILED', 'REJECTED', 'SUBMITTED', 'UNKNOWN', 'SENT', 'DELIVERED', 'READ', 'REPLIED', 'EXPIRED', 'CREATED']));
  });
});

describe('RECIPIENT_STATE and recipientState', () => {
  it('give every campaign recipient row the same state', async () => {
    const rows: Record<string, unknown>[] = [];
    for (const status of ['PENDING', 'SENDING', 'SKIPPED', 'FAILED', 'SENT', 'CANCELLED']) {
      for (const sent_at of [FRESH, OLD, null, undefined]) {
        for (const { stamps } of STAMPS) rows.push({ status, ...(sent_at === undefined ? {} : { sent_at }), ...stamps });
      }
    }
    const fromMongo = await statesOf('parity_recipient', rows, RECIPIENT_STATE);
    const now = new Date();
    expect(fromMongo).toEqual(rows.map((row) => recipientState(row as { status: string }, now)));
    expect(fromMongo).toEqual(expect.arrayContaining(['QUEUED', 'UNKNOWN', 'SUBMITTED', 'REJECTED', 'FAILED', 'CREATED']));
  });
});

describe('COMMUNICATION_STATE and communicationState', () => {
  it('read every communication status word the same way', async () => {
    const statuses = ['QUEUED', 'BATCHED', 'SENDING', 'SUPPRESSED', 'SKIPPED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'DRAFT', ''];
    const fromMongo = await statesOf(
      'parity_communication',
      statuses.map((status) => ({ status })),
      COMMUNICATION_STATE
    );
    expect(fromMongo).toEqual(statuses.map(communicationState));
  });
});

describe('MESSAGE_LOG_SOURCE', () => {
  it('names a retry first, then the feature its event key belongs to, else the platform', async () => {
    const keys = [...Object.keys(SOURCE_BY_EVENT_KEY), 'POD_REMINDER'];
    const rows = [...keys.map((event_key) => ({ event_key, retry_of: null })), { event_key: 'AUTH_ONE_TIME_CODE', retry_of: new mongoose.Types.ObjectId() }, { event_key: 'OUTREACH' }];
    const fromMongo = await statesOf('parity_source', rows, MESSAGE_LOG_SOURCE);
    expect(fromMongo).toEqual(['TEST', 'TEST', 'OTP', 'OUTREACH', 'AUTOMATION', 'AUTOMATIC', 'RETRY', 'OUTREACH']);
  });
});
