import { logs } from '@observability/log';
import { PostgresJobModel, type PostgresJobDoc } from './postgresAdmin.model';
import { badInput } from './postgresAdmin.names';

const BEAT_MS = 20_000;
const CUT_OFF_MS = 120_000;
const CUT_OFF = 'The server restarted while this was running, so it did not finish. Start it again.';

const iso = (at: Date | null): string | null => (at ? at.toISOString() : null);

export const toPublicJob = (job: PostgresJobDoc) => ({
  id: String(job._id),
  kind: job.kind,
  target: job.target,
  source: job.source,
  status: job.status,
  error: job.error,
  startedBy: job.started_by,
  startedAt: iso(job.started_at),
  finishedAt: iso(job.finished_at),
});
export type PublicPostgresJob = ReturnType<typeof toPublicJob>;

const end = (id: unknown, status: PostgresJobDoc['status'], error: string | null) =>
  PostgresJobModel.updateOne({ _id: id }, { $set: { status, error, finished_at: new Date() } }).exec();

/** The last backup or copy, with one that a restart cut off told as failed. */
export async function lastJob(): Promise<PostgresJobDoc | null> {
  await PostgresJobModel.updateMany(
    { status: 'RUNNING', heartbeat_at: { $lt: new Date(Date.now() - CUT_OFF_MS) } },
    { $set: { status: 'FAILED', error: CUT_OFF, finished_at: new Date() } }
  ).exec();
  return PostgresJobModel.findOne().sort({ started_at: -1 }).lean<PostgresJobDoc>().exec();
}

/** What a program that failed said, without the command it was. */
function reasonOf(error: unknown): string {
  const { stderr, message } = error as { stderr?: string; message: string };
  return (stderr?.trim() || message).slice(0, 500);
}

type NewJob = Pick<PostgresJobDoc, 'kind' | 'target' | 'source' | 'started_by'>;

const DUPLICATE_KEY = 11000;

/** Writes the work down, or refuses while other work goes on. */
async function begin(job: NewJob): Promise<PostgresJobDoc> {
  await lastJob();
  const now = new Date();
  try {
    return (await PostgresJobModel.create({ ...job, started_at: now, heartbeat_at: now })).toObject() as unknown as PostgresJobDoc;
  } catch (error) {
    if ((error as { code?: number }).code === DUPLICATE_KEY) throw badInput('A backup or a copy is already being made. Wait until it is done.');
    throw error;
  }
}

/** Starts the work and answers at once. */
export async function startJob(job: NewJob, work: () => Promise<void>): Promise<PublicPostgresJob> {
  const doc = await begin(job);
  const beat = setInterval(() => {
    PostgresJobModel.updateOne({ _id: doc._id }, { $set: { heartbeat_at: new Date() } })
      .exec()
      .catch((error: unknown) => logs.server.warn('postgresAdmin', 'heartbeat', { error }));
  }, BEAT_MS);
  beat.unref();
  work()
    .then(() => end(doc._id, 'SUCCEEDED', null))
    .catch((error: unknown) => {
      logs.server.error('postgresAdmin', job.kind, { error, target: job.target });
      return end(doc._id, 'FAILED', reasonOf(error));
    })
    .catch((error: unknown) => logs.server.error('postgresAdmin', 'finish', { error, target: job.target }))
    .finally(() => clearInterval(beat));
  return toPublicJob(doc);
}
