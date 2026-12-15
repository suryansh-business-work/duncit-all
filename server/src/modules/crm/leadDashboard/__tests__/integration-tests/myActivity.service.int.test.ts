import { Types } from 'mongoose';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { TableChangeLogModel } from '@modules/platform/tableChangeLog/tableChangeLog.model';
import { getAppTimeZone } from '@utils/app-time';
import { myActivityService } from '../../myActivity.service';

/**
 * CRM home › Your recent activity on a real database: only the caller's own
 * outbound calls, lead stage moves and manual-log work count, each on the day
 * the admin's time zone puts it, and a bad window is refused.
 */

const NOW = new Date('2026-12-15T06:00:00Z');
const ME = new Types.ObjectId();
const OTHER = new Types.ObjectId();
const me = String(ME);
const DEC = { from: '2026-12-14', to: '2026-12-15' };

const call = (row: Record<string, unknown>) => ({
  type: 'CALL',
  direction: 'OUTBOUND',
  entity_type: 'VENUE_LEAD',
  entity_id: new Types.ObjectId(),
  status: 'COMPLETED',
  contact_value: '+919876543210',
  created_by: me,
  created_at: new Date('2026-12-14T10:00:00Z'),
  ...row,
});

const stageMove = (row: Record<string, unknown>) => ({
  collection_name: LEAD_MODELS.VENUE_LEAD.collection.collectionName,
  doc_id: String(new Types.ObjectId()),
  action: 'UPDATE',
  field: 'lead_status',
  old_value: 'New',
  new_value: 'Contacted',
  actor_user_id: ME,
  created_at: new Date('2026-12-14T10:00:00Z'),
  ...row,
});

const log = (type: string, by: string, at: string) => ({ type, created_by: by, created_at: new Date(at) });

beforeEach(async () => {
  await CommunicationLogModel.collection.insertMany([
    call({}),
    // Same number again: a second call, not a second person. 01:30 IST on the 15th.
    call({ created_at: new Date('2026-12-14T20:00:00Z') }),
    call({ contact_value: '+919800000001', created_at: new Date('2026-12-15T04:00:00Z') }),
    call({ contact_value: '' }),
    call({ direction: 'INBOUND' }),
    call({ type: 'EMAIL' }),
    call({ created_by: String(OTHER) }),
    call({ created_at: new Date('2026-12-10T10:00:00Z') }),
  ]);
  await TableChangeLogModel.collection.insertMany([
    stageMove({}),
    stageMove({ collection_name: LEAD_MODELS.CREATOR_LEAD.collection.collectionName, created_at: new Date('2026-12-15T03:00:00Z') }),
    stageMove({ field: 'priority' }),
    stageMove({ action: 'CREATE' }),
    stageMove({ actor_user_id: OTHER }),
    stageMove({ collection_name: 'pods' }),
  ]);
  await LEAD_MODELS.VENUE_LEAD.collection.insertOne({
    venue_name: 'Cafe One',
    lead_status: 'New',
    activity_log: [
      log('NOTE', me, '2026-12-14T10:00:00Z'),
      // The audit twin of the NOTE above: the same log, never counted twice.
      log('NOTE_CREATED', me, '2026-12-14T10:00:00Z'),
      log('NOTE_UPDATED', me, '2026-12-14T11:00:00Z'),
      log('NOTE_DELETED', me, '2026-12-15T02:00:00Z'),
      log('NOTE', String(OTHER), '2026-12-14T10:00:00Z'),
      log('CALL', me, '2026-12-14T10:00:00Z'),
      log('NOTE', me, '2026-11-01T10:00:00Z'),
    ],
  });
  await LEAD_MODELS.CREATOR_LEAD.collection.insertOne({
    creator_name: 'Creator',
    lead_status: 'New',
    activity_log: [log('NOTE', me, '2026-12-14T12:00:00Z')],
  });
  await LEAD_MODELS.HOST_LEAD.collection.insertOne({ host_name: 'Host', lead_status: 'New', activity_log: [log('NOTE', String(OTHER), '2026-12-14T12:00:00Z')] });
});

describe('a window of days', () => {
  it('counts only the caller’s own work, on the day the admin’s time zone puts it', async () => {
    expect(getAppTimeZone()).toBe('Asia/Kolkata');
    const report = await myActivityService.myActivity(me, DEC, NOW);
    expect(report).toEqual({
      from: '2026-12-14',
      to: '2026-12-15',
      bucket: 'DAY',
      calls: 4,
      people_called: 2,
      status_changes: 2,
      manual_logs: 4,
      manual_logs_added: 2,
      manual_logs_edited: 1,
      manual_logs_deleted: 1,
      trend: [
        { period: '2026-12-14', calls: 2, status_changes: 1, manual_logs: 3 },
        { period: '2026-12-15', calls: 2, status_changes: 1, manual_logs: 1 },
      ],
      generated_at: NOW.toISOString(),
    });
  });

  it('answers zeros, a point for every day, when the person did nothing', async () => {
    const before = Date.now();
    const report = await myActivityService.myActivity(String(new Types.ObjectId()), { from: '2026-12-01', to: '2026-12-03' });
    expect(report).toMatchObject({ calls: 0, people_called: 0, status_changes: 0, manual_logs: 0 });
    // Without a clock given, the report is stamped with the time it was read.
    expect(Date.parse(report.generated_at)).toBeGreaterThanOrEqual(before);
    expect(report.trend.map((point) => point.period)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('still counts calls and logs of a user id that is not an ObjectId, with no stage moves to match', async () => {
    await CommunicationLogModel.collection.insertOne(call({ created_by: 'legacy-user' }));
    const report = await myActivityService.myActivity('legacy-user', DEC, NOW);
    expect(report).toMatchObject({ calls: 1, people_called: 1, status_changes: 0, manual_logs: 0 });
  });
});

describe('a long window', () => {
  it('draws a point per month past two months, the months named by their first day', async () => {
    const report = await myActivityService.myActivity(me, { from: '2026-10-01', to: '2026-12-15' }, NOW);
    expect(report.bucket).toBe('MONTH');
    expect(report.trend).toEqual([
      { period: '2026-10-01', calls: 0, status_changes: 0, manual_logs: 0 },
      { period: '2026-11-01', calls: 0, status_changes: 0, manual_logs: 1 },
      { period: '2026-12-01', calls: 5, status_changes: 2, manual_logs: 4 },
    ]);
    expect(report).toMatchObject({ calls: 5, people_called: 2, manual_logs: 5, manual_logs_added: 3 });
  });
});

describe('a bad window', () => {
  const refusal = (input: { from: string; to: string }) => myActivityService.myActivity(me, input, NOW).catch((error) => error.extensions);

  it('needs both days', async () => {
    await expect(refusal({ from: '', to: '2026-12-15' })).resolves.toMatchObject({ code: 'BAD_USER_INPUT', reason: 'BAD_DATE', field: 'from' });
    await expect(refusal({ from: '2026-12-15', to: '' })).resolves.toMatchObject({ reason: 'BAD_DATE', field: 'to' });
  });

  it('refuses a day that is not one, an end before the start, and more than two years', async () => {
    await expect(refusal({ from: '15-12-2026', to: '2026-12-15' })).resolves.toMatchObject({ reason: 'BAD_DATE', field: 'from' });
    await expect(refusal({ from: '2026-12-15', to: '2026-12-01' })).resolves.toMatchObject({ reason: 'BAD_DATE', field: 'from' });
    await expect(refusal({ from: '2024-01-01', to: '2026-12-15' })).resolves.toMatchObject({ reason: 'BAD_DATE', field: 'from' });
  });
});
