import { effectiveRoles } from '@modules/access/auth/current-roles';
import { UserModel } from '@modules/access/user/user.model';
import type { AuthUser } from '@context';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { inSequence } from '@utils/in-sequence';
import { DISCOVERY_FLAG, STRATEGIC_FLAG, STRATEGIC_RW } from './strategic.constants';
import { checkedScheduleDays, type StrategicConfig } from './strategic.config';
import { entityById } from './strategic.entities';
import { startResearch } from './strategic.jobs';
import { StrategicScheduleModel, type StrategicEntityDoc, type StrategicScheduleDoc } from './strategic.model';

/**
 * Research that repeats. A scheduled run is started for the person who set it
 * up, and only while that person still holds a role that may: losing the role
 * stops their schedules without anybody having to remember them.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const PER_TICK = 5;

export async function saveSchedule(anchor: StrategicEntityDoc, everyDays: number, config: StrategicConfig, actor: QualityActor): Promise<StrategicScheduleDoc> {
  const every_days = checkedScheduleDays(everyDays);
  const set = { anchor_name: anchor.name, config, every_days, next_run_at: new Date(Date.now() + every_days * DAY_MS), last_error: '', created_by: actor };
  return (await StrategicScheduleModel.findOneAndUpdate({ anchor_id: String(anchor._id) }, { $set: set }, { upsert: true, new: true }).lean<StrategicScheduleDoc>()) as StrategicScheduleDoc;
}

export const schedules = () => StrategicScheduleModel.find().sort({ next_run_at: 1 }).limit(200).lean<StrategicScheduleDoc[]>();

export const scheduleView = (row: StrategicScheduleDoc) => ({
  id: String(row._id),
  anchor_id: row.anchor_id,
  anchor_name: row.anchor_name,
  every_days: row.every_days,
  next_run_at: row.next_run_at.toISOString(),
  last_job_id: row.last_job_id ?? null,
  last_error: row.last_error,
  created_by: row.created_by.name,
});

/** The schedule's owner as they are today, or null when they may no longer start research. */
async function ownerOf(row: StrategicScheduleDoc): Promise<AuthUser | null> {
  const user = await UserModel.findOne({ _id: row.created_by.id, 'metadata.deleted_at': null }).select('auth.email').lean<{ _id: unknown; auth?: { email?: string | null } | null }>();
  if (!user) return null;
  const id = String(user._id);
  const roles = await effectiveRoles(id, STRATEGIC_RW);
  return roles.length > 0 ? { id, email: user.auth?.email ?? '', roles } : null;
}

async function runOne(row: StrategicScheduleDoc): Promise<{ last_job_id?: string; last_error: string }> {
  try {
    const user = await ownerOf(row);
    if (!user) return { last_error: 'The person who set this up can no longer start research. Set it up again to carry on.' };
    const actor = { id: user.id, name: row.created_by.name };
    const [job] = await startResearch([await entityById(row.anchor_id)], row.config as StrategicConfig, { user, actor }, String(row._id));
    return { last_job_id: String(job._id), last_error: '' };
  } catch (error) {
    return { last_error: (error as Error).message.slice(0, 300) };
  }
}

/** Start every schedule that is due. Its next date is moved first, so one tick can never start it twice. */
export async function runDueSchedules(now = new Date()): Promise<number> {
  if (!(await isFeatureEnabled(STRATEGIC_FLAG)) || !(await isFeatureEnabled(DISCOVERY_FLAG))) return 0;
  const due = await StrategicScheduleModel.find({ next_run_at: { $lte: now } }).sort({ next_run_at: 1 }).limit(PER_TICK).lean<StrategicScheduleDoc[]>();
  await inSequence(due, async (row) => {
    const claimed = await StrategicScheduleModel.updateOne({ _id: row._id, next_run_at: row.next_run_at }, { $set: { next_run_at: new Date(now.getTime() + row.every_days * DAY_MS) } });
    if (claimed.modifiedCount === 0) return;
    await StrategicScheduleModel.updateOne({ _id: row._id }, { $set: await runOne(row) });
  });
  return due.length;
}
