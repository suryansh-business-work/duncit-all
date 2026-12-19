import { ACTOR, backgroundOf, clayWorld, configOf, connection, jobAt, outside, placed, quietWorld, readEntity, readJob, relation, runResearch, starter, step, strategicOn, USER_ID, viewer } from '../fixtures.upper';
import { Types } from 'mongoose';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { BackgroundJobModel } from '@modules/platform/backgroundJob/backgroundJob.model';
import { scheduleJob } from '@modules/platform/backgroundJob/backgroundJob.runner';
import { StrategicEntityModel, StrategicJobModel, StrategicRelationModel, type StrategicEntityDoc } from '../../strategic.model';
import { cancelResearch, jobById, jobViews, refreshResearch, researchHistory, retryResearch, settleJobs, startResearch } from '../../strategic.jobs';

beforeEach(async () => {
  quietWorld();
  await strategicOn();
});

const venue = (name: string, north = 0) => placed('VENUE', name, north, { onboarding_status: 'ONBOARDED' });
const running = (anchor: StrategicEntityDoc) => StrategicJobModel.countDocuments({ anchor_id: String(anchor._id), status: 'RUNNING' });

describe('starting a research', () => {
  it('gives it a background job and says so on the anchor', async () => {
    const anchor = await venue('The Barn');
    const [job] = await startResearch([anchor], configOf(), starter());
    expect(job).toMatchObject({ anchor_name: 'The Barn', status: 'RUNNING', phase: 'LOCATE', requested_by: ACTOR, schedule_id: null });
    expect(await backgroundOf(job)).toMatchObject({
      kind: 'STRATEGIC_RESEARCH',
      label: 'Strategic research: The Barn',
      url: `/external-lead-discovery?anchor=${String(anchor._id)}`,
      params: { job_id: String(job._id) },
      total: 100,
      status: 'RUNNING',
      actor: { id: USER_ID },
    });
    expect(scheduleJob).toHaveBeenCalledWith(job.background_job_id);
    expect(await readEntity(anchor)).toMatchObject({ research_status: 'RUNNING', last_job_id: String(job._id) });
  });

  it('answers with the research that is already running instead of a second one', async () => {
    const anchor = await venue('The Barn');
    const [first] = await startResearch([anchor], configOf(), starter());
    const [second] = await startResearch([anchor], configOf({ radius_km: 10 }), starter());
    expect(second._id).toEqual(first._id);
    await expect(running(anchor)).resolves.toBe(1);
  });

  it('keeps one research when two people press Start at the same moment', async () => {
    const anchor = await venue('The Barn');
    const [[one], [two]] = await Promise.all([startResearch([anchor], configOf(), starter()), startResearch([anchor], configOf(), starter())]);
    expect(one._id).toEqual(two._id);
    await expect(running(anchor)).resolves.toBe(1);
    await expect(BackgroundJobModel.countDocuments()).resolves.toBe(1);
  });

  it('holds one person to five at once', async () => {
    const anchors = await Promise.all(Array.from({ length: 6 }, (_, index) => venue(`Venue ${index}`, index)));
    await startResearch(anchors.slice(0, 1), configOf(), starter());
    await expect(startResearch(anchors.slice(1), configOf(), starter())).rejects.toThrow('You have 1 research running and at most 5 can run at once.');
    await startResearch(anchors.slice(1, 5), configOf(), starter());
    await expect(startResearch(anchors.slice(5), configOf(), starter())).rejects.toMatchObject({ message: expect.stringContaining('You have 5 researches running'), extensions: { code: 'CONFLICT' } });
    const other = { user: { ...viewer().user, id: String(new Types.ObjectId()) }, actor: ACTOR };
    await expect(startResearch(anchors.slice(5), configOf(), other)).resolves.toHaveLength(1);
  });

  it('passes on a failure that is not two starts at once', async () => {
    const anchor = await venue('The Barn');
    jest.spyOn(BackgroundJobModel, 'create').mockRejectedValueOnce(new Error('database is read-only'));
    await expect(startResearch([anchor], configOf(), starter())).rejects.toThrow('database is read-only');
  });
});

describe('a research whose background job ended without it', () => {
  const stranded = async (background: Record<string, unknown> | null) => {
    const job = await jobAt(await venue(`Venue ${String(new Types.ObjectId())}`), 'DISCOVER');
    if (background) await BackgroundJobModel.updateOne({ _id: job.background_job_id }, { $set: background });
    else await BackgroundJobModel.deleteOne({ _id: job.background_job_id });
    return job;
  };

  it('is closed the way its background job was, so its anchor is free again', async () => {
    await expect(settleJobs()).resolves.toBe(0);
    const cancelled = await stranded({ status: 'CANCELLED' });
    const failed = await stranded({ status: 'FAILED', error_message: 'Out of memory' });
    const ended = await stranded({ status: 'COMPLETED' });
    const lost = await stranded(null);
    const alive = await stranded({ status: 'RUNNING' });

    await expect(settleJobs()).resolves.toBe(4);

    expect(await readJob(cancelled._id)).toMatchObject({ status: 'CANCELLED', error_message: '' });
    expect(await readJob(failed._id)).toMatchObject({ status: 'FAILED', error_message: 'Out of memory' });
    const unfinished = 'The research stopped before it finished. Retry it to carry on.';
    expect(await readJob(ended._id)).toMatchObject({ status: 'FAILED', error_message: unfinished });
    expect(await readJob(lost._id)).toMatchObject({ status: 'FAILED', error_message: unfinished });
    expect((await readJob(alive._id)).status).toBe('RUNNING');
  });

  it('is left alone for its first minute, while the background job is being written', async () => {
    const anchor = await venue('The Barn');
    const job = await jobAt(anchor, 'LOCATE');
    const bare = { $set: { background_job_id: null } };
    await StrategicJobModel.updateOne({ _id: job._id }, bare);
    await expect(settleJobs()).resolves.toBe(0);
    await StrategicJobModel.collection.updateOne({ _id: job._id as Types.ObjectId }, { $set: { created_at: new Date(Date.now() - 61_000) } });
    await expect(settleJobs({ anchor_id: String(anchor._id) })).resolves.toBe(1);
    expect((await readJob(job._id)).status).toBe('FAILED');
  });
});

describe('a provider failure', () => {
  it('leaves a research that can be retried, and the retry carries on from the stored step', async () => {
    clayWorld();
    const anchor = await venue('The Barn');
    await placed('HOST', 'Meera', 1, { onboarding_status: 'ONBOARDED' });
    const [started] = await startResearch([anchor], configOf({ targets: ['HOST'] }), starter());
    const planning = await runResearch(started, (now) => now.phase === 'PLAN');
    outside.serperReady.mockRejectedValueOnce(new Error('Serper is down'));

    await expect(step(planning)).rejects.toThrow('Serper is down');

    const failed = await readJob(started._id);
    expect(failed).toMatchObject({ status: 'FAILED', phase: 'PLAN', error_message: 'Serper is down', retries: 0 });
    expect((await readEntity(anchor)).research_status).toBe('FAILED');

    const again = await retryResearch(failed, starter());
    expect(again).toMatchObject({ status: 'RUNNING', phase: 'PLAN', error_message: '', finished_at: null, retries: 1, stats: planning.stats });
    expect(again.background_job_id).not.toBe(started.background_job_id);
    const done = await runResearch(again);
    expect(done).toMatchObject({ status: 'COMPLETED', stats: { from_partners: 1, crm_created: 1, connections: 2 } });
  });

  it.each([
    ['RUNNING', 'That research is still running.', 'CONFLICT'],
    ['COMPLETED', 'That research finished. Refresh it to look again.', 'BAD_USER_INPUT'],
  ])('cannot be retried while %s', async (status, message, code) => {
    const job = await jobAt(await venue('The Barn'), 'DISCOVER', { status });
    await expect(retryResearch(job, starter())).rejects.toMatchObject({ message, extensions: { code } });
  });

  it('cannot be retried twice, or beside another research of the same record', async () => {
    const anchor = await venue('The Barn');
    const job = await jobAt(anchor, 'DISCOVER', { status: 'FAILED' });
    const [first, second] = await Promise.allSettled([retryResearch(job, starter()), retryResearch(job, starter())]);
    expect([first.status, second.status].sort((a, b) => a.localeCompare(b))).toEqual(['fulfilled', 'rejected']);
    expect([first, second].find((row) => row.status === 'rejected')).toMatchObject({ reason: { message: 'Someone else just acted on that research.' } });

    const older = await jobAt(anchor, 'DISCOVER', { status: 'CANCELLED' });
    await expect(retryResearch(older, starter())).rejects.toMatchObject({ message: 'Another research around this record is already running.', extensions: { code: 'CONFLICT' } });
    await expect(running(anchor)).resolves.toBe(1);
  });
});

describe('cancelling', () => {
  it('keeps what was found so far: the leads, the connections and the counts', async () => {
    clayWorld();
    const anchor = await venue('The Barn');
    const [started] = await startResearch([anchor], configOf({ targets: ['HOST'] }), starter());
    const partial = await runResearch(started, (now) => now.phase === 'ENRICH');

    const cancelled = await cancelResearch(partial);

    expect(cancelled).toMatchObject({ status: 'CANCELLED', phase: 'ENRICH', stats: { crm_created: 1 } });
    expect(await backgroundOf(cancelled)).toMatchObject({ status: 'CANCELLED', lease_until: null });
    await expect(HostLeadModel.countDocuments()).resolves.toBe(1);
    await expect(StrategicRelationModel.countDocuments({ job_ids: String(started._id) })).resolves.toBe(1);
    expect((await readEntity(anchor)).research_status).toBe('CANCELLED');
    await expect(cancelResearch(cancelled)).rejects.toThrow('That research is no longer running.');

    const host = (await StrategicEntityModel.findOne({ entity_type: 'HOST' }).lean()) as unknown as StrategicEntityDoc;
    const done = await runResearch(await retryResearch(cancelled, starter()));
    expect(done).toMatchObject({ status: 'COMPLETED', stats: { crm_created: 1, connections: 1 } });
    expect((await relation(anchor, host)).a_to_b).not.toBeNull();
  });
});

describe('refreshing', () => {
  it('asks again with the last full request, or the usual one when there was none', async () => {
    const anchor = await venue('The Barn');
    const id = String(anchor._id);
    const usual = await refreshResearch(id, starter());
    expect(usual.config).toMatchObject({ targets: ['HOST', 'VENUE', 'COMMUNITY'], radius_km: 5, only_entity_id: null });
    await cancelResearch(usual);
    const [asked] = await startResearch([anchor], configOf({ targets: ['HOST'], radius_km: 12 }), starter());
    await cancelResearch(asked);
    expect((await refreshResearch(id, starter())).config).toMatchObject({ targets: ['HOST'], radius_km: 12 });
  });

  it('can be about one result, which is then read again whatever its age', async () => {
    const [anchor, host] = [await venue('The Barn'), await placed('HOST', 'Meera', 1, { enriched_at: new Date() })];
    await connection(anchor, host);
    const job = await refreshResearch(String(anchor._id), starter(), String(host._id));
    expect(job.config).toMatchObject({ only_entity_id: String(host._id) });
    expect((await readEntity(host)).enriched_at).toBeNull();
    await expect(refreshResearch(String(anchor._id), starter(), String(new Types.ObjectId()))).rejects.toThrow('not found');
  });
});

describe('reading researches', () => {
  it('finds one by id, and says when there is none', async () => {
    const job = await jobAt(await venue('The Barn'), 'PLAN');
    await expect(jobById(String(job._id))).resolves.toMatchObject({ anchor_name: 'The Barn' });
    for (const id of ['nonsense', String(new Types.ObjectId())]) await expect(jobById(id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('lists the newest first, for one anchor or for all, at most as many as asked', async () => {
    const [barn, loft] = [await venue('The Barn'), await venue('The Loft', 1)];
    const old = await jobAt(barn, 'DONE', { status: 'COMPLETED' });
    const latest = await jobAt(barn, 'PLAN');
    await jobAt(loft, 'PLAN');
    expect((await researchHistory(String(barn._id), 10)).map((job) => job._id)).toEqual([latest._id, old._id]);
    await expect(researchHistory(null, 500)).resolves.toHaveLength(3);
    await expect(researchHistory(null, 0)).resolves.toHaveLength(1);
  });

  it('adds up what the AI cost each one', async () => {
    const [one, two] = [await jobAt(await venue('The Barn'), 'PLAN'), await jobAt(await venue('The Loft', 1), 'PLAN')];
    const call = (detail: string, total_tokens: number, cost_usd: number) => ({ task: 'crm.strategic_facts', model: 'gpt', status: 'SUCCESS', detail, total_tokens, cost_usd });
    await OpenAiUsageLogModel.insertMany([call(`strategic ${String(one._id)}`, 100, 0.01), call(`strategic ${String(one._id)}`, 50, 0.02), call('something else', 999, 9)]);
    const views = await jobViews([one, two]);
    expect(views.map(({ ai_tokens, ai_cost_usd }) => [ai_tokens, ai_cost_usd])).toEqual([[150, expect.closeTo(0.03)], [0, 0]]);
  });
});
