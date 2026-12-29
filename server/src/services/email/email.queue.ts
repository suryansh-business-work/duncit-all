/**
 * The same notice to many addresses, off the request that caused it.
 *
 * With the job queue up every address becomes a job and the caller returns at
 * once; without it (no REDIS_QUEUE_URL, or the queue refused them) the sends
 * run here, as they did before. Only notices whose arguments are plain strings
 * belong in this map: a job is stored in Redis, so no codes, passwords or files.
 */
import { enqueue, startWorker } from '@config/queue';
import { currentEmailSource, withEmailSource } from '@modules/content/emailLog/emailLog.service';
import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { sendPodRefundEmail, sendPodUpdatedEmail, sendPolicyUpdatedEmail } from './email.service';

interface MailArgs {
  'policy-updated': Parameters<typeof sendPolicyUpdatedEmail>[0];
  'pod-updated': Parameters<typeof sendPodUpdatedEmail>[0];
  'pod-refund': Parameters<typeof sendPodRefundEmail>[0];
}

type Mailer = keyof MailArgs;

const MAILERS: { [K in Mailer]: (args: MailArgs[K]) => Promise<unknown> } = {
  'policy-updated': (args) => sendPolicyUpdatedEmail(args),
  'pod-updated': (args) => sendPodUpdatedEmail(args),
  'pod-refund': (args) => sendPodRefundEmail(args),
};

const QUEUE = 'email';
/** How many addresses one inline pass hands the mail service at a time. */
const INLINE_BATCH = 20;
/** The SMTP transport keeps two connections. */
const CONCURRENCY = 2;

interface MailJob<K extends Mailer = Mailer> {
  kind: K;
  args: MailArgs[K];
  source: ReturnType<typeof currentEmailSource>;
}

async function send<K extends Mailer>(kind: K, args: MailArgs[K]): Promise<unknown> {
  return MAILERS[kind](args);
}

/**
 * Send one notice to each entry of `list`. Returns what failed while sending
 * inline, for the caller to log in its own words; queued sends return nothing
 * here and report through the queue.
 */
export async function mailEach<K extends Mailer>(kind: K, list: readonly MailArgs[K][]): Promise<unknown[]> {
  const source = currentEmailSource();
  const jobs = list.map((args) => ({ name: kind, data: { kind, args, source } }));
  if (await enqueue(QUEUE, jobs)) return [];
  const results = await inSequence(chunks(list, INLINE_BATCH), (batch) =>
    Promise.allSettled(batch.map((args) => send(kind, args)))
  );
  return results.flat().flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
}

/** Consume the notice queue in this process (a no-op without REDIS_QUEUE_URL). */
export function startEmailWorker(): void {
  startWorker<MailJob>(
    QUEUE,
    (job) => withEmailSource(job.data.source, () => send(job.data.kind, job.data.args)),
    { globalConcurrency: CONCURRENCY, maxStalledCount: 0 }
  );
}
