/**
 * Analytics `INTEL` against a real database: what is indexed, what staff asked,
 * how syncs ended (from the audit trail, which outlives the 30 days a run is
 * kept), the changes waiting for a person, and the state of files and
 * connectors. Deleted documents and files are not counted, and a mailbox is
 * never named by its address.
 */
import { Types } from 'mongoose';
import { IntelApprovalModel } from '@modules/ai/intel/approvals/intelApproval.model';
import { IntelAuditModel } from '@modules/ai/intel/audit/intelAudit.model';
import { IntelConnectorModel } from '@modules/ai/intel/connectors/intelConnector.model';
import { IntelDocumentModel } from '@modules/ai/intel/index/intelDocument.model';
import { IntelMediaModel } from '@modules/ai/intel/media/intelMedia.model';
import { IntelSyncRunModel } from '@modules/ai/intel/sync/intelSyncRun.model';
import { intelAnalytics } from '../../entity/intel.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);
const [ASHA, RAVI] = [new Types.ObjectId(), new Types.ObjectId()];
const [MONGO, SLACK, GMAIL, MCP] = Array.from({ length: 4 }, () => new Types.ObjectId());

const audit = (action: string, at: Date, over: object = {}) => ({
  type: 'CHAT',
  action,
  status: 'OK',
  user_id: ASHA,
  detail: 'SECRET DETAIL',
  hash: 'h',
  created_at: at,
  ...over,
});

let keys = 0;
const document = (source: string, created: Date, over: object = {}) => {
  keys += 1;
  return { key: `k${keys}`, source, connector_id: 'c', external_id: 'e', scope: 'SHARED', title: 'SECRET TITLE', status: 'INDEXED', created_at: created, ...over };
};

const run = (connector: Types.ObjectId, status: string, at: Date, seconds = 0, indexed = 0) => ({
  connector_id: String(connector),
  connector_name: 'x',
  kind: 'MONGODB',
  mode: 'FULL',
  trigger: 'SCHEDULE',
  status,
  stats: { seen: indexed, indexed, unchanged: 0, failed: 0, deleted: 0 },
  started_at: status === 'QUEUED' ? null : at,
  finished_at: seconds ? new Date(at.getTime() + seconds * 1000) : null,
  created_at: at,
});

const approval = (status: string, at: Date) => ({
  kind: 'MONGO_WRITE',
  status,
  requested_by: ASHA,
  connector_id: 'c',
  environment: 'PRODUCTION',
  action: 'update',
  request: 'SECRET REQUEST',
  expires_at: NOW,
  created_at: at,
});

const file = (index_status: string, deleted_at: Date | null = null) => ({
  owner_id: ASHA,
  name: 'SECRET FILE',
  mime: 'application/pdf',
  size: 1,
  file_id: new Types.ObjectId(),
  sha256: 's',
  deleted_at,
  index_status,
});

const connector = (_id: Types.ObjectId, kind: string, name: string, status: string, indexed_count: number) => ({
  _id,
  kind,
  name,
  environment: 'BOTH',
  env_entry_id: 'e',
  enabled: true,
  status,
  indexed_count,
});

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((item) => item.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === key)
    ?.values.reduce((sum, value) => sum + value, 0);

async function seed() {
  await IntelAuditModel.collection.insertMany([
    audit('chat.turn', ago(1)),
    audit('chat.turn', ago(2), { user_id: RAVI }),
    audit('chat.turn', ago(3), { status: 'FAILED' }),
    audit('chat.turn', ago(3), { user_id: null }),
    audit('sync.full', ago(1), { type: 'SYNC' }),
    audit('sync.incremental', ago(2), { type: 'SYNC' }),
    audit('sync.incremental', ago(3), { type: 'SYNC' }),
    audit('sync.full', ago(4), { type: 'SYNC', status: 'FAILED' }),
    // Not an answer and not a sync.
    audit('index.rebuild', ago(1), { type: 'SYNC' }),
    audit('mongo.read', ago(1), { type: 'TOOL' }),
    // The previous period, and one before it.
    audit('chat.turn', ago(40)),
    audit('sync.full', ago(40), { type: 'SYNC', status: 'FAILED' }),
    audit('sync.full', ago(41), { type: 'SYNC' }),
    audit('chat.turn', ago(70), { user_id: RAVI }),
  ]);
  await IntelDocumentModel.collection.insertMany([
    document('GITHUB', ago(1)),
    document('GITHUB', ago(2), { scope: 'PRODUCTION' }),
    document('SLACK', ago(40)),
    document('MEDIA', ago(100)),
    document('GITHUB', ago(3), { status: 'FAILED' }),
    // Gone from its source, so gone from every count.
    document('SLACK', ago(1), { status: 'DELETED' }),
  ]);
  await IntelSyncRunModel.collection.insertMany([
    run(MONGO, 'SUCCESS', ago(1), 10, 5),
    run(MONGO, 'PARTIAL', ago(2), 30, 7),
    run(MONGO, 'FAILED', ago(3), 300, 1),
    run(SLACK, 'SUCCESS', ago(4), 20, 2),
    run(GMAIL, 'SKIPPED', ago(5)),
    run(GMAIL, 'QUEUED', ago(0)),
  ]);
  await IntelApprovalModel.collection.insertMany([
    approval('PENDING', ago(1)),
    approval('EXECUTED', ago(2)),
    approval('REJECTED', ago(3)),
    approval('EXECUTED', ago(40)),
    approval('PENDING', ago(80)),
  ]);
  await IntelMediaModel.collection.insertMany([file('INDEXED'), file('INDEXED'), file('FAILED'), file('INDEXED', ago(1))]);
  await IntelConnectorModel.collection.insertMany([
    connector(MONGO, 'MONGODB', 'Duncit database', 'OK', 12),
    connector(SLACK, 'SLACK', 'Duncit Slack', 'ERROR', 40),
    connector(GMAIL, 'GMAIL', 'founder@duncit.com', 'IDLE', 3),
    connector(MCP, 'MCP', 'Duncit MCP', 'OK', 3),
  ]);
}

describe('intelAnalytics', () => {
  it('counts what is indexed now and what was added, without deleted documents', async () => {
    await seed();
    const page = await intelAnalytics(window);

    expect(kpi(page, 'itl_documents')).toMatchObject({ value: 4, previous: null });
    expect(kpi(page, 'itl_documents_new')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'itl_documents_failed')).toMatchObject({ value: 1, previous: null, higher_is_better: false });
    expect(series(page, 'itl_documents_new', 'itl_documents_new')).toBe(2);
    expect(slices(page, 'itl_docs_by_source')).toEqual({ MONGODB: 0, MCP: 0, GITHUB: 2, SLACK: 1, GMAIL: 0, MEDIA: 1, COMPETITORS: 0 });
    expect(slices(page, 'itl_docs_by_scope')).toEqual({ STAGING: 0, PRODUCTION: 1, SHARED: 3 });
  });

  it('counts questions and the people asking, with the previous period beside them', async () => {
    await seed();
    const page = await intelAnalytics(window);

    expect(kpi(page, 'itl_questions')).toMatchObject({ value: 4, previous: 1 });
    expect(kpi(page, 'itl_people')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'itl_failed_answers')).toMatchObject({ value: 1, previous: 0, higher_is_better: false });
    expect(series(page, 'itl_use', 'itl_questions')).toBe(4);
    expect(series(page, 'itl_use', 'itl_failed_answers')).toBe(1);
  });

  it('counts the syncs that ended, and times the finished runs still kept', async () => {
    await seed();
    const page = await intelAnalytics(window);

    expect(kpi(page, 'itl_syncs')).toMatchObject({ value: 4, previous: 2 });
    expect(kpi(page, 'itl_sync_success_rate')).toMatchObject({ value: 75, previous: 50, format: 'PERCENT' });
    // 10 s, 30 s and 20 s; the failed run’s five minutes are not how long a sync takes.
    expect(kpi(page, 'itl_sync_time')).toMatchObject({ value: 20_000, previous: null, format: 'DURATION' });
    expect(series(page, 'itl_syncs', 'itl_sync_ok')).toBe(3);
    expect(series(page, 'itl_syncs', 'itl_sync_failed')).toBe(1);
    expect(slices(page, 'itl_run_results')).toEqual({ SUCCESS: 2, PARTIAL: 1, FAILED: 1, SKIPPED: 1, QUEUED: 1, RUNNING: 0 });
  });

  it('counts proposed changes by period, and every one still waiting', async () => {
    await seed();
    const page = await intelAnalytics(window);

    expect(kpi(page, 'itl_approvals')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'itl_approvals_pending')).toMatchObject({ value: 2, previous: null });
    expect(slices(page, 'itl_approval_status')).toEqual({ PENDING: 1, EXECUTING: 0, EXECUTED: 1, FAILED: 0, REJECTED: 1, EXPIRED: 0 });
  });

  it('reads the state of files and connectors as it is now', async () => {
    await seed();
    const page = await intelAnalytics(window);

    expect(slices(page, 'itl_files')).toEqual({ INDEXED: 2, PENDING: 0, INDEXING: 0, FAILED: 1, SKIPPED: 0 });
    expect(slices(page, 'itl_connector_states')).toEqual({ OK: 2, SYNCING: 0, IDLE: 1, ERROR: 1 });
    expect(kpi(page, 'itl_connectors_error')).toMatchObject({ value: 1, previous: null });
  });

  it('ranks connectors by documents, then by name, and hides a mailbox’s address', async () => {
    await seed();
    const page = await intelAnalytics(window);

    expect(page.leaderboard?.rows.map((row) => [row.name, ...row.values])).toEqual([
      ['Duncit Slack', 40, 1, 0, 2, 20_000],
      ['Duncit database', 12, 3, 1, 13, 20_000],
      // Never ran, then a mailbox whose runs were only skipped or waiting.
      ['Duncit MCP', 3, 0, 0, 0, null],
      ['Gmail', 3, 2, 0, 0, null],
    ]);
  });

  it('compares with the same dates a year earlier when asked to', async () => {
    await IntelAuditModel.collection.insertMany([
      audit('chat.turn', ago(1)),
      audit('chat.turn', ago(40)),
      audit('chat.turn', ago(370)),
      audit('chat.turn', ago(371), { user_id: RAVI }),
    ]);
    const page = await intelAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));

    expect(kpi(page, 'itl_questions')).toMatchObject({ value: 1, previous: 2 });
    expect(kpi(page, 'itl_people')).toMatchObject({ value: 1, previous: 2 });
  });

  it('links every widget to the Intel console and carries nothing anybody wrote', async () => {
    await seed();
    const page = await intelAnalytics(window);
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    const body = JSON.stringify(page);

    expect(page.link).toEqual({ surface: 'intel', path: '/knowledge' });
    expect(kpi(page, 'itl_syncs')?.link).toEqual({ surface: 'intel', path: '/sync' });
    expect(kpi(page, 'itl_approvals')?.link).toEqual({ surface: 'intel', path: '/approvals' });
    expect(widgets.every((item) => item?.link)).toBe(true);
    expect(body).not.toContain('SECRET');
    expect(body).not.toContain('founder@duncit.com');
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await intelAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(Array.from({ length: 12 }, () => 0));
    expect(page.trends.every((item) => item.series.every((line) => line.values.every((value) => value === 0)))).toBe(true);
    expect(page.breakdowns.every((item) => item.slices.every((slice) => slice.value === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
