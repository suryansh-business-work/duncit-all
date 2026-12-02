jest.mock('@modules/platform/backgroundJob/backgroundJob.runner', () => ({ scheduleJob: jest.fn() }));

import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { BackgroundJobModel, type LeanBackgroundJob } from '@modules/platform/backgroundJob/backgroundJob.model';
import { scheduleJob } from '@modules/platform/backgroundJob/backgroundJob.runner';
import { AppEventModel } from '../../../appEvent.model';
import type { ClickstreamActor } from '../../access/clickstreamAccess';
import { ClickstreamAuditModel } from '../../audit/clickstreamAudit.model';
import { CLICKSTREAM_PERMISSIONS } from '../../clickstream.permissions';
import { DeletionPreviewModel } from '../../data/clickstreamDeletion.model';
import { HeatmapCellModel } from '../../heatmap/clickstreamHeatmap.model';
import { executeDeletion, previewDeletion } from '../../data/clickstreamDeletion.service';
import { clickstreamDeleteStep, type DeletionJobParams } from '../../data/clickstreamDeletion.step';

/**
 * Bulk deletion end to end: the dry run counts, a confirmed preview starts one
 * background job, and its steps remove exactly what the preview covered —
 * never a row made after the click, never a field-level type's events.
 */

const DAY = 24 * 3_600_000;
const PERSON = new Types.ObjectId();
const OTHER = new Types.ObjectId();

const actor: ClickstreamActor = { id: new Types.ObjectId().toHexString(), roles: ['SUPER_ADMIN'], kind: 'HUMAN', permissions: new Set(CLICKSTREAM_PERMISSIONS) };
const user: AuthUser = { id: actor.id, email: 'ops@duncit.com', roles: ['SUPER_ADMIN'] };

let counter = 0;
const event = (over: Record<string, unknown>) => {
  counter += 1;
  return {
    user_id: PERSON,
    device_id: 'device-del',
    event_type: 'EVENT',
    event_name: 'element_tap',
    client_event_id: `del-${counter}`,
    session_id: 's-del',
    platform: 'android',
    screen_name: 'Home',
    data_class: 'RAW',
    occurred_at: new Date(Date.now() - 10 * DAY),
    ...over,
  };
};

/** An _id stamped `seconds` after now: a row made after the preview was taken. */
const futureId = (seconds: number) =>
  new Types.ObjectId(`${Math.floor(Date.now() / 1000 + seconds).toString(16).padStart(8, '0')}${new Types.ObjectId().toHexString().slice(8)}`);

const codeOf = async (work: Promise<unknown>) => {
  try {
    await work;
    return 'OK';
  } catch (error) {
    return String((error as { extensions?: { code?: unknown } }).extensions?.code ?? error);
  }
};

async function runToEnd(jobId: string): Promise<number> {
  let steps = 0;
  for (; steps < 20; steps += 1) {
    const job = await BackgroundJobModel.findById(jobId).lean<LeanBackgroundJob>();
    if (!job || !(await clickstreamDeleteStep(job))) break;
  }
  return steps;
}

describe('previewDeletion', () => {
  it('counts what the spec covers and keeps the preview', async () => {
    await AppEventModel.create([event({}), event({}), event({ occurred_at: new Date(Date.now() - DAY) }), event({ data_class: 'BASIC', event_name: 'screen_view' })]);

    const preview = await previewDeletion({ data_types: ['raw_clickstream'], condition: 'OLDER_THAN', older_than_days: 5 }, actor);

    expect(preview).toMatchObject({ environment: 'staging', total_rows: 2, total_files: 0, skipped: [], timezone: 'Asia/Kolkata' });
    expect(preview.counts).toEqual([expect.objectContaining({ data_type: 'raw_clickstream', rows: 2, files: 0, action: 'DELETE' })]);
    expect(await DeletionPreviewModel.countDocuments()).toBe(1);
    expect(await ClickstreamAuditModel.countDocuments({ category: 'DELETION', action: 'previewClickstreamDelete' })).toBe(1);
    // A dry run deletes nothing.
    expect(await AppEventModel.countDocuments()).toBe(4);
  });

  it('skips aggregates when a person is named, and refuses an invalid spec', async () => {
    await AppEventModel.create([event({}), event({ user_id: OTHER })]);
    const preview = await previewDeletion({ data_types: ['raw_clickstream', 'heatmap_aggregates'], condition: 'USER', user_id: String(PERSON) }, actor);
    expect(preview.counts.map((count) => [count.data_type, count.rows])).toEqual([['raw_clickstream', 1]]);
    expect(preview.skipped).toEqual(['heatmap_aggregates']);
    expect(await codeOf(previewDeletion({ data_types: ['raw_clickstream'], condition: 'BEFORE' }, actor))).toBe('BAD_USER_INPUT');
  });
});

describe('executeDeletion and the background step', () => {
  it('starts one job from a confirmed preview and deletes exactly what it covered', async () => {
    const [oldA, oldB, recent, basic] = await AppEventModel.create([
      event({}),
      event({ event_name: 'scroll_ended' }),
      event({ occurred_at: new Date(Date.now() - DAY) }),
      event({ data_class: 'BASIC', event_name: 'screen_view' }),
    ]);
    const preview = await previewDeletion({ data_types: ['raw_clickstream'], condition: 'OLDER_THAN', older_than_days: 5 }, actor);
    // Made after the click, with an old timestamp: outside the scope that was confirmed.
    const late = await AppEventModel.create(event({ _id: futureId(120) }));

    const started = await executeDeletion({ preview_id: preview.preview_id, confirm: true, reason: 'Clean up test data' }, actor, user);
    expect(started.already_started).toBe(false);
    expect(scheduleJob).toHaveBeenCalledWith(started.job_id);
    const job = await BackgroundJobModel.findById(started.job_id).lean<LeanBackgroundJob>();
    expect(job).toMatchObject({ kind: 'CLICKSTREAM_DELETE', total: 2, status: 'RUNNING', actor: { id: actor.id } });
    expect((job?.params as unknown as DeletionJobParams).types).toEqual(['raw_clickstream']);

    expect(await executeDeletion({ preview_id: preview.preview_id, confirm: true, reason: 'Clicked twice' }, actor, user)).toEqual({ job_id: started.job_id, already_started: true });
    expect(await BackgroundJobModel.countDocuments({ kind: 'CLICKSTREAM_DELETE' })).toBe(1);

    expect(await runToEnd(started.job_id)).toBeLessThan(20);

    const left = (await AppEventModel.find().select('_id').lean()).map((row) => String(row._id)).sort();
    expect(left).toEqual([recent, basic, late].map((row) => String(row._id)).sort());
    expect(left).not.toContain(String(oldA._id));
    expect(left).not.toContain(String(oldB._id));
    const done = await BackgroundJobModel.findById(started.job_id).lean<LeanBackgroundJob>();
    expect(done?.succeeded).toBe(2);
    expect((done?.params as unknown as DeletionJobParams).report.raw_clickstream).toMatchObject({ rows: 2, files: 0 });
    expect(await ClickstreamAuditModel.findOne({ action: 'clickstreamDeleteCompleted' }).lean()).toMatchObject({ category: 'DELETION', actor_id: actor.id, reason: 'Clean up test data' });
  });

  it('previews and deletes a whole aggregate collection when nothing narrows it', async () => {
    const cell = { platform: 'android', screen: 'Home', layout_key: 'v1|phone|portrait', kind: 'TAP', bx: 1, by: 1, count: 3 };
    await HeatmapCellModel.create([{ ...cell, date: '2026-11-01' }, { ...cell, date: '2026-11-02', platform: 'ios' }, { ...cell, date: '2026-11-03' }]);
    await AppEventModel.create(event({}));

    const preview = await previewDeletion({ data_types: ['heatmap_aggregates'], condition: 'ALL_MATCHING' }, actor);
    expect(preview.counts).toEqual([expect.objectContaining({ data_type: 'heatmap_aggregates', rows: 3, action: 'DELETE' })]);
    // Made after the click: outside the confirmed scope even though nothing narrows the type.
    await HeatmapCellModel.create({ ...cell, _id: futureId(120), date: '2026-11-04' });

    const started = await executeDeletion({ preview_id: preview.preview_id, confirm: true, reason: 'Rebuild every heatmap' }, actor, user);
    expect(await runToEnd(started.job_id)).toBeLessThan(20);

    expect((await HeatmapCellModel.find().lean()).map((row) => row.date)).toEqual(['2026-11-04']);
    // Only the aggregate type was named: the events stay.
    expect(await AppEventModel.countDocuments()).toBe(1);
  });

  it('removes only the fields of a field-level type, keeping the events', async () => {
    const [withNetwork, without] = await AppEventModel.create([
      event({ micro: { x: 0.4, network_type: 'wifi' } }),
      event({ micro: { x: 0.6 } }),
    ]);
    const preview = await previewDeletion({ data_types: ['network_metadata'], condition: 'OLDER_THAN', older_than_days: 5 }, actor);
    expect(preview.counts).toEqual([expect.objectContaining({ data_type: 'network_metadata', rows: 1, action: 'UNSET' })]);
    expect(preview.recoverable_bytes).toBe(0);

    const started = await executeDeletion({ preview_id: preview.preview_id, confirm: true, reason: 'Drop network types' }, actor, user);
    await runToEnd(started.job_id);

    expect(await AppEventModel.countDocuments()).toBe(2);
    expect((await AppEventModel.findById(withNetwork._id).lean())?.micro).toEqual({ x: 0.4 });
    expect((await AppEventModel.findById(without._id).lean())?.micro).toEqual({ x: 0.6 });
  });

  it('refuses without a confirmation, a reason or a live preview', async () => {
    await AppEventModel.create(event({}));
    const preview = await previewDeletion({ data_types: ['raw_clickstream'], condition: 'ALL_MATCHING', platform: 'android' }, actor);
    expect(await codeOf(executeDeletion({ preview_id: preview.preview_id, confirm: false, reason: 'Clean up' }, actor, user))).toBe('BAD_USER_INPUT');
    expect(await codeOf(executeDeletion({ preview_id: preview.preview_id, confirm: true, reason: ' x ' }, actor, user))).toBe('BAD_USER_INPUT');
    expect(await codeOf(executeDeletion({ preview_id: 'not-an-id', confirm: true, reason: 'Clean up' }, actor, user))).toBe('NOT_FOUND');
    expect(await codeOf(executeDeletion({ preview_id: new Types.ObjectId().toHexString(), confirm: true, reason: 'Clean up' }, actor, user))).toBe('NOT_FOUND');
    expect(await BackgroundJobModel.countDocuments()).toBe(0);
    expect(await AppEventModel.countDocuments()).toBe(1);
  });

  it('refuses a preview or a job of another environment', async () => {
    const foreign = await DeletionPreviewModel.create({
      environment: 'production',
      spec: { data_types: ['raw_clickstream'], condition: 'ALL_MATCHING', timezone: 'UTC' },
      counts: [{ data_type: 'raw_clickstream', rows: 1, bytes: 0, files: 0, action: 'DELETE' }],
      as_of: new Date(),
      actor_id: actor.id,
    });
    expect(await codeOf(executeDeletion({ preview_id: String(foreign._id), confirm: true, reason: 'Wrong place' }, actor, user))).toBe('FORBIDDEN');

    await AppEventModel.create(event({}));
    const job = await BackgroundJobModel.create({
      kind: 'CLICKSTREAM_DELETE',
      actor: { id: actor.id },
      params: { environment: 'production', spec: foreign.spec, as_of: new Date().toISOString(), types: ['raw_clickstream'], type_index: 0, dates: [], report: {}, reason: 'Wrong place' },
    });
    await expect(clickstreamDeleteStep(job.toObject() as unknown as LeanBackgroundJob)).rejects.toThrow(/another environment/);
    expect(await AppEventModel.countDocuments()).toBe(1);
  });
});
