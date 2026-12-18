import { ACTOR, configOf, person, placed, quietWorld, strategicOn, switchFlag } from '../fixtures.upper';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { UserRoleModel } from '@modules/access/user/relations';
import { STRATEGIC_FLAG } from '../../strategic.constants';
import { StrategicEntityModel, StrategicJobModel, StrategicScheduleModel, type StrategicEntityDoc } from '../../strategic.model';
import { runDueSchedules, saveSchedule, schedules, scheduleView } from '../../strategic.schedule';

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

beforeEach(async () => {
  quietWorld();
  await strategicOn();
});

async function dueFor(roles: string[], name = 'The Barn'): Promise<{ owner: string; anchor: StrategicEntityDoc }> {
  const owner = await person('Asha', roles);
  const anchor = await placed('VENUE', name, 0);
  await saveSchedule(anchor, 7, configOf({ radius_km: 12 }), { id: owner, name: 'Asha Rao' });
  return { owner, anchor };
}
const rowOf = async (anchor: StrategicEntityDoc) => scheduleView((await schedules()).filter((row) => row.anchor_id === String(anchor._id))[0]);
const LOST = 'The person who set this up can no longer start research. Set it up again to carry on.';

describe('setting up a schedule', () => {
  it('keeps one per anchor, changed in place, next due that many days from now', async () => {
    const anchor = await placed('VENUE', 'The Barn', 0);
    const first = await saveSchedule(anchor, 7, configOf(), ACTOR);
    const second = await saveSchedule(anchor, 30, configOf(), { id: ACTOR.id, name: 'Ravi' });
    expect(second._id).toEqual(first._id);
    expect(scheduleView(second)).toMatchObject({ anchor_name: 'The Barn', every_days: 30, last_job_id: null, last_error: '', created_by: 'Ravi' });
    expect(Math.abs(second.next_run_at.getTime() - inDays(30).getTime())).toBeLessThan(10_000);
    await expect(saveSchedule(anchor, 8, configOf(), ACTOR)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('running what is due', () => {
  it('starts it once for its owner, and moves the next date on', async () => {
    const { owner, anchor } = await dueFor(['ONBOARDING_MANAGER']);
    await expect(runDueSchedules()).resolves.toBe(0);

    const now = inDays(8);
    await expect(runDueSchedules(now)).resolves.toBe(1);

    const jobs = await StrategicJobModel.find().lean();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ anchor_id: String(anchor._id), requested_by: { id: owner, name: 'Asha Rao' }, config: { radius_km: 12 } });
    const row = await rowOf(anchor);
    expect(row).toMatchObject({ last_job_id: String(jobs[0]._id), last_error: '', next_run_at: new Date(now.getTime() + 7 * DAY).toISOString() });
    expect(jobs[0].schedule_id).toBe(row.id);
    await expect(runDueSchedules(now)).resolves.toBe(0);
  });

  it('starts it once when two servers see it due together', async () => {
    await dueFor(['CRM_MANAGER']);
    const now = inDays(8);
    await Promise.all([runDueSchedules(now), runDueSchedules(now)]);
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(1);
  });

  it('leaves one another server claimed a moment earlier', async () => {
    const { anchor } = await dueFor(['CRM_MANAGER']);
    jest.spyOn(StrategicScheduleModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);
    await expect(runDueSchedules(inDays(8))).resolves.toBe(1);
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(0);
    expect((await rowOf(anchor)).last_error).toBe('');
  });

  it('stops when its owner loses the role', async () => {
    const { owner, anchor } = await dueFor(['ONBOARDING_MANAGER']);
    await UserRoleModel.deleteMany({ user_id: owner });
    await UserRoleModel.create({ user_id: new Types.ObjectId(owner), role: 'CITY_ADMIN', scope: { city: 'Bengaluru' } });
    await runDueSchedules(inDays(8));
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(0);
    expect((await rowOf(anchor)).last_error).toBe(LOST);
  });

  it('stops when its owner is gone', async () => {
    const { owner, anchor } = await dueFor(['SUPER_ADMIN']);
    await UserModel.updateOne({ _id: owner }, { $set: { 'metadata.deleted_at': new Date() } });
    await runDueSchedules(inDays(8));
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(0);
    expect((await rowOf(anchor)).last_error).toBe(LOST);
  });

  it('works for an owner whose account has no email', async () => {
    const { owner } = await dueFor(['SUPER_ADMIN']);
    await UserModel.collection.updateOne({ _id: new Types.ObjectId(owner) }, { $unset: { auth: 1 } });
    await runDueSchedules(inDays(8));
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(1);
  });

  it('keeps the reason one could not start and goes on with the next', async () => {
    const { anchor } = await dueFor(['ONBOARDING_MANAGER']);
    await StrategicEntityModel.deleteOne({ _id: anchor._id });
    await dueFor(['ONBOARDING_MANAGER'], 'The Loft');
    await expect(runDueSchedules(inDays(8))).resolves.toBe(2);
    expect((await rowOf(anchor)).last_error).toContain('not found');
    expect((await StrategicJobModel.find().lean()).map((job) => job.anchor_name)).toEqual(['The Loft']);
  });

  it('starts nothing while the feature is switched off, and does not lose the turn', async () => {
    await dueFor(['ONBOARDING_MANAGER']);
    await switchFlag(STRATEGIC_FLAG, false);
    await expect(runDueSchedules(inDays(8))).resolves.toBe(0);
    await switchFlag(STRATEGIC_FLAG, true);
    await expect(runDueSchedules(inDays(8))).resolves.toBe(1);
  });
});
