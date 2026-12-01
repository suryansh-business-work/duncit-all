/** The queue's worker: how many jobs it takes at once, and what a fault of one of them does to the rest. */
jest.mock('../../job/transcriptionJob.model', () => ({ SpeechJobModel: { findOneAndUpdate: jest.fn(), updateOne: jest.fn() } }));
jest.mock('../../job/speech.run', () => ({ runSpeechJob: jest.fn(), deliver: jest.fn(), LEASE_MS: 60_000, MAX_DELIVERIES: 5 }));
jest.mock('../../provider/whisper.config', () => ({ whisperConfig: jest.fn() }));
jest.mock('../../provider/whisper.pairing', () => ({ syncWhisper: jest.fn() }));
jest.mock('../../transcript/transcript.retention', () => ({ purgeExpired: jest.fn() }));
jest.mock('../../media/speech.media', () => ({ sweepSpool: jest.fn() }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));
jest.mock('@utils/schedulerLeader', () => ({ isSchedulerLeader: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn() } } }));

import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { isSchedulerLeader } from '@utils/schedulerLeader';
import { kickSpeechWorker } from '../../job/speech.kick';
import { runSpeechJob } from '../../job/speech.run';
import { claimNext, pump, startSpeechWorker } from '../../job/speech.worker';
import { SpeechJobModel } from '../../job/transcriptionJob.model';
import { whisperConfig } from '../../provider/whisper.config';

const take = SpeechJobModel.findOneAndUpdate as jest.Mock;
const work = runSpeechJob as jest.Mock;
const leader = isSchedulerLeader as jest.Mock;
const cluster = startClusterJob as jest.Mock;
const CREATED = new Date('2026-12-01T10:00:00Z');
const settle = () => new Promise((resolve) => setImmediate(resolve));
const queue = (...ids: string[]) => {
  const waiting = [...ids];
  take.mockImplementation(() => ({
    lean: async () => {
      const id = waiting.shift();
      return id ? { _id: id, created_at: CREATED } : null;
    },
  }));
};

/** Ends the job a test left running, so the next one starts with nothing in hand. */
const endings: (() => void)[] = [];
const untilEnded = () => new Promise<void>((resolve) => endings.push(resolve));

beforeEach(() => {
  jest.resetAllMocks();
  (whisperConfig as jest.Mock).mockResolvedValue({ engine: { max_concurrent_jobs: 1 } });
  leader.mockReturnValue(false);
  work.mockResolvedValue(undefined);
});
afterEach(async () => {
  endings.splice(0).forEach((end) => end());
  await settle();
});

it('claims a job with how long it waited, keeping the start of one tried before', async () => {
  queue('j1');
  const now = new Date('2026-12-01T10:00:30Z');
  expect(await claimNext(now)).toMatchObject({ _id: 'j1' });
  expect(SpeechJobModel.updateOne).toHaveBeenCalledWith({ _id: 'j1' }, { $set: { started_at: now, queue_ms: 30_000 } });

  const before = new Date('2026-12-01T10:00:05Z');
  take.mockReturnValue({ lean: async () => ({ _id: 'j2', created_at: CREATED, started_at: before }) });
  await claimNext(now);
  expect(SpeechJobModel.updateOne).toHaveBeenLastCalledWith({ _id: 'j2' }, { $set: { started_at: before, queue_ms: 5000 } });
});

it('takes as many as the engine works on and one more, and no more until one ends', async () => {
  work.mockImplementation(untilEnded);
  queue('j1', 'j2', 'j3');
  expect(await pump()).toBe(2);
  expect(work.mock.calls.map(([job]) => (job as { _id: string })._id)).toEqual(['j1', 'j2']);
  expect(await pump()).toBe(0);
  endings.shift()?.();
  await settle();
  expect(await pump()).toBe(1);
  expect(work).toHaveBeenLastCalledWith(expect.objectContaining({ _id: 'j3' }));
});

it('does nothing when nobody is waiting', async () => {
  queue();
  expect(await pump()).toBe(0);
  expect(work).not.toHaveBeenCalled();
});

it('logs a job that broke and gives its place to the next one', async () => {
  leader.mockReturnValue(true);
  let breakIt: (error: Error) => void = () => undefined;
  work.mockImplementationOnce(() => new Promise((_resolve, reject) => {
    breakIt = reject;
  }));
  queue('j1');
  await pump();
  queue('j2');
  breakIt(new Error('lost the database'));
  await settle();
  await settle();
  expect(logs.server.error).toHaveBeenCalledWith('speech', 'worker', expect.objectContaining({ job_id: 'j1' }));
  expect(work).toHaveBeenLastCalledWith(expect.objectContaining({ _id: 'j2' }));
});

describe('once it is started', () => {
  it('looks every few seconds, keeps the queue honest every minute, and stops both', () => {
    const stops = [jest.fn(), jest.fn()];
    cluster.mockReturnValueOnce(stops[0]).mockReturnValueOnce(stops[1]);
    startSpeechWorker()();
    expect(cluster.mock.calls.map(([job]) => (job as { operation: string; intervalMs: number })).map(({ operation, intervalMs }) => [operation, intervalMs])).toEqual([
      ['pump', 5000],
      ['sweep', 60_000],
    ]);
    stops.forEach((stop) => expect(stop).toHaveBeenCalledTimes(1));
  });

  it('starts a new job at once on the leader, and leaves it to the leader anywhere else', async () => {
    startSpeechWorker();
    queue('j1');
    kickSpeechWorker();
    await settle();
    expect(work).not.toHaveBeenCalled();
    leader.mockReturnValue(true);
    kickSpeechWorker();
    await settle();
    expect(work).toHaveBeenCalledWith(expect.objectContaining({ _id: 'j1' }));
  });

  it('logs a look that failed instead of taking the server down', async () => {
    startSpeechWorker();
    leader.mockReturnValue(true);
    (whisperConfig as jest.Mock).mockRejectedValue(new Error('no database'));
    kickSpeechWorker();
    await settle();
    expect(logs.server.error).toHaveBeenCalledWith('speech', 'pump', expect.objectContaining({ error: expect.any(Error) }));
  });
});
