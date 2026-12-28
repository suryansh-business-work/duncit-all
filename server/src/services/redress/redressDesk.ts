import { GraphQLError } from 'graphql';
import { Types, type Model } from 'mongoose';
import { logs } from '@observability/log';
import { alertStaff, type StaffDesk } from '@services/notify/staffAlert';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { acknowledgeDueAt, DAY_MS, DUE_WARNING_DAYS, redressDueAt } from './redress.clock';
import { trimmed } from './redress.intake';
import { OPEN_REDRESS_STATUSES, REDRESS_STATUSES, type RedressRecord, type RedressStatus } from './redress.model';

/** An acknowledgement that did not go out is retried this long; after that staff write by hand. */
const ACKNOWLEDGE_RETRY_DAYS = 7;
const SWEEP_LIMIT = 100;
/** Leaves the acknowledgement being sent with the complaint itself alone. */
const FIRST_RETRY_MS = 10 * 60_000;

const fail = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

const iso = (date: Date | null | undefined): string | null => date?.toISOString() ?? null;

export interface RedressDeskConfig<T extends RedressRecord, Input> {
  /** This desk's own collection. Nothing here ever reads another desk's. */
  model: Model<T>;
  /** The log component its warnings are filed under. */
  component: string;
  desk: StaffDesk;
  /** Days this desk allows itself to redress a complaint. */
  redressDays: number;
  /** What staff see it called: "grievance", "store complaint". */
  noun: string;
  table: TableEntityConfig;
  /** Validates what the complainant typed into the fields to store. */
  clean: (input: Input) => Record<string, unknown>;
  /** This desk's own fields on the record staff read. */
  extra: (doc: T) => Record<string, unknown>;
  /** Extra lines for the staff alert about a new complaint. */
  alertLines: (doc: T) => string[];
  /** Emails the complainant their copy. True when it was handed to a mail provider. */
  acknowledge: (doc: T) => Promise<boolean>;
  /** Emails the complainant that the status moved. */
  announce: (doc: T) => Promise<void>;
}

/**
 * One complaints desk: intake, queue, answer, tracking and the legal clock.
 * Called once per desk, each with its own collection, staff role and emails.
 */
export function createRedressDesk<T extends RedressRecord, Input>(config: RedressDeskConfig<T, Input>) {
  const { model, component } = config;

  /** What the complainant may read about their own complaint. */
  const toTrack = (doc: T) => ({
    // Minted by the desk's own pre-save hook, so a saved complaint always has one.
    grievance_no: String(doc.grievance_no),
    subject: doc.subject,
    status: doc.status,
    // The answer is theirs once it is one; a note on an open complaint is staff's.
    resolution: OPEN_REDRESS_STATUSES.includes(doc.status) ? '' : doc.resolution,
    created_at: doc.created_at.toISOString(),
    acknowledged_at: iso(doc.acknowledged_at),
    redress_due_at: redressDueAt(doc.created_at, config.redressDays).toISOString(),
    resolved_at: iso(doc.resolved_at),
  });

  const toPub = (doc: T) => ({
    ...toTrack(doc),
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone,
    description: doc.description,
    resolution: doc.resolution,
    acknowledge_due_at: acknowledgeDueAt(doc.created_at).toISOString(),
    // Ids the GraphQL field resolvers turn into names.
    handled_by: doc.handled_by ?? null,
    // A record from before the history was kept has none.
    history: (doc.events ?? []).map((event) => ({ status: event.status, note: event.note, by: event.by, at: event.at.toISOString() })),
    updated_at: doc.updated_at.toISOString(),
    ...config.extra(doc),
  });

  /**
   * Send the acknowledgement and record that it went. Best-effort: the complaint
   * is already saved, so a mail provider having a bad minute must not tell the
   * complainant it failed. The sweep tries again until it does go.
   */
  async function acknowledge(doc: T): Promise<void> {
    try {
      if (!(await config.acknowledge(doc))) return;
      doc.acknowledged_at = new Date();
      await doc.save();
    } catch (error) {
      logs.server.warn(component, 'acknowledge', { error, msg: 'acknowledgement email failed', grievance_no: doc.grievance_no });
    }
  }

  async function findOrFail(id: string): Promise<T> {
    if (!Types.ObjectId.isValid(id)) fail('BAD_USER_INPUT', 'Invalid grievance id');
    const doc = await model.findById(id);
    return doc ?? fail('NOT_FOUND', 'Grievance not found');
  }

  return {
    toPub,

    /**
     * Raise a complaint. Reachable without an account, because a person with a
     * complaint may well have closed theirs. When a signed-in person raises it
     * the account is recorded beside the details they typed.
     */
    async submit(userId: string | null, input: Input) {
      const doc = await model.create({
        ...config.clean(input),
        user_id: userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null,
        events: [{ status: 'RECEIVED' }],
      } as unknown as T);
      await acknowledge(doc);
      await alertStaff({
        desk: config.desk,
        title: `New ${config.noun}: ${doc.grievance_no}`,
        lines: [`Subject: ${doc.subject}`, ...config.alertLines(doc)],
      });
      return toPub(doc);
    },

    async table(input?: TableQueryInput | null) {
      const { docs, total, page, page_size } = await runTableQuery<T>(model, {}, input, config.table);
      return { rows: docs.map(toPub), total, page, page_size };
    },

    async getById(id: string) {
      if (!Types.ObjectId.isValid(id)) fail('BAD_USER_INPUT', 'Invalid grievance id');
      const doc = await model.findById(id);
      return doc ? toPub(doc) : null;
    },

    /** How the queue is doing, and how many open complaints are past their limit. */
    async stats() {
      const [grouped, overdue] = await Promise.all([
        model.aggregate<{ _id: RedressStatus; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        model.countDocuments({
          status: { $in: OPEN_REDRESS_STATUSES },
          created_at: { $lte: new Date(Date.now() - config.redressDays * DAY_MS) },
        }),
      ]);
      const counts = new Map(grouped.map((group) => [group._id, group.count]));
      return {
        total: grouped.reduce((sum, group) => sum + group.count, 0),
        overdue,
        by_status: REDRESS_STATUSES.map((status) => ({ status, count: counts.get(status) ?? 0 })),
      };
    },

    /**
     * Move a complaint along, and record who moved it. Closing one needs the
     * reason: it is emailed to the complainant, and "rejected" without a why is
     * not redress. `resolved_at` is stamped the first time it reaches an end
     * state and cleared when it is reopened.
     */
    async updateStatus(userId: string, id: string, input: { status?: RedressStatus | null; resolution?: string | null }) {
      const doc = await findOrFail(id);
      const previous = doc.status;
      if (input.resolution != null) doc.resolution = trimmed(input.resolution).slice(0, 5000);
      if (input.status) {
        if (!REDRESS_STATUSES.includes(input.status)) fail('BAD_USER_INPUT', 'Unknown grievance status');
        const closed = !OPEN_REDRESS_STATUSES.includes(input.status);
        if (closed && !doc.resolution) fail('BAD_USER_INPUT', 'Write what was decided and why before closing it');
        doc.status = input.status;
        doc.resolved_at = closed ? (doc.resolved_at ?? new Date()) : null;
      }
      doc.handled_by = new Types.ObjectId(userId);
      doc.events.push({ status: doc.status, note: doc.resolution, by: doc.handled_by, at: new Date() });
      await doc.save();
      // Only a real move mails: saving a note on an unchanged status is staff
      // editing their record, not news for the complainant.
      if (doc.status !== previous) {
        try {
          await config.announce(doc);
        } catch (error) {
          logs.server.warn(component, 'updateStatus', { error, msg: 'status email failed', grievance_no: doc.grievance_no });
        }
      }
      return toPub(doc);
    },

    /**
     * Where a complaint stands, for whoever holds both its number and the email
     * it was raised with. A wrong pair and a missing one read the same.
     */
    async track(grievanceNo: string, email: string) {
      const doc = await model.findOne({ grievance_no: trimmed(grievanceNo).toUpperCase(), email: trimmed(email).toLowerCase() });
      return doc ? toTrack(doc) : null;
    },

    /** The signed-in person's own complaints, newest first. */
    async mine(userId: string) {
      const docs = await model.find({ user_id: new Types.ObjectId(userId) }).sort({ created_at: -1 }).limit(50);
      return docs.map(toTrack);
    },

    /**
     * The clock. Sends again any acknowledgement that has not gone out, and warns
     * staff once about each complaint whose limit is near or past.
     */
    async sweep(now = new Date()) {
      const unacknowledged = await model
        // $type, not null: a complaint from before this field existed was
        // acknowledged the old way and must not be written to again.
        .find({ acknowledged_at: { $type: 'null' }, created_at: { $gte: new Date(now.getTime() - ACKNOWLEDGE_RETRY_DAYS * DAY_MS), $lte: new Date(now.getTime() - FIRST_RETRY_MS) } })
        .sort({ created_at: 1 })
        .limit(SWEEP_LIMIT);
      for (const doc of unacknowledged) await acknowledge(doc);

      const due = await model
        .find({
          status: { $in: OPEN_REDRESS_STATUSES },
          due_alerted_at: null,
          created_at: { $lte: new Date(now.getTime() - (config.redressDays - DUE_WARNING_DAYS) * DAY_MS) },
        })
        .sort({ created_at: 1 })
        .limit(SWEEP_LIMIT);
      if (due.length > 0) {
        await alertStaff({
          desk: config.desk,
          title: `${due.length} ${config.noun}(s) close to the legal time limit`,
          lines: due.map((doc) => `${doc.grievance_no}: ${doc.subject} (due ${redressDueAt(doc.created_at, config.redressDays).toISOString().slice(0, 10)})`),
        });
        await model.updateMany({ _id: { $in: due.map((doc) => doc._id) } }, { $set: { due_alerted_at: now } });
      }
      return { acknowledged: unacknowledged.filter((doc) => doc.acknowledged_at).length, due: due.length };
    },
  };
}
