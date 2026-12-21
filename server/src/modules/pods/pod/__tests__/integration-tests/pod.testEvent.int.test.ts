import { Types } from 'mongoose';
import { PodModel } from '../../pod.model';
import { podService } from '../../pod.service';
import { PodAuditLogModel } from '@modules/pods/podAudit/podAudit.model';

const adminId = String(new Types.ObjectId());

const makePod = (over: Record<string, unknown> = {}) =>
  PodModel.create({
    pod_id: `te-${new Types.ObjectId().toString()}`,
    pod_title: 'A pod',
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    pod_type: 'PAID',
    pod_amount: 300,
    pod_date_time: new Date(Date.now() + 86_400_000),
    no_of_spots: 8,
    is_active: true,
    ...over,
  });

const trail = (podId: unknown) => PodAuditLogModel.find({ pod_id: podId }).lean();

describe('podService.setTestEvent', () => {
  it('marks and unmarks a pod, writing who did it once per change', async () => {
    const pod = await makePod({ is_hidden: true });
    const id = String(pod._id);
    expect(await podService.setTestEvent(id, true, adminId)).toMatchObject({ id, is_test: true });
    // A retry is the same answer and no second entry.
    expect(await podService.setTestEvent(id, true, adminId)).toMatchObject({ is_test: true });
    let log = await trail(pod._id);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ action: 'UPDATE', source: 'ADMIN' });
    expect(log[0].changes).toEqual([expect.objectContaining({ field: 'is_test', from: 'false', to: 'true' })]);

    expect(await podService.setTestEvent(id, false, adminId)).toMatchObject({ is_test: false });
    log = await trail(pod._id);
    expect(log).toHaveLength(2);
    // Only the mark moved.
    expect(await PodModel.findById(pod._id).lean()).toMatchObject({ is_test: false, is_hidden: true, is_active: true, pod_amount: 300 });
  });

  it('marks a cancelled pod, and one stored before the flag existed', async () => {
    const cancelled = await makePod({ deleted_at: new Date() });
    expect(await podService.setTestEvent(String(cancelled._id), true, adminId)).toMatchObject({ is_test: true });

    const old = await makePod();
    await PodModel.collection.updateOne({ _id: old._id }, { $unset: { is_test: '' } });
    expect(await podService.setTestEvent(String(old._id), false, adminId)).toMatchObject({ is_test: false });
    expect(await trail(old._id)).toHaveLength(0);
  });

  it('answers not found for a bad or unknown id', async () => {
    await expect(podService.setTestEvent('nope', true, adminId)).rejects.toThrow('Pod not found');
    await expect(podService.setTestEvent(String(new Types.ObjectId()), true, adminId)).rejects.toThrow('Pod not found');
  });
});

describe('podService.list is_test filter', () => {
  it('lists real events, test events, or both', async () => {
    const real = await makePod();
    const test = await makePod({ is_test: true });
    const old = await makePod();
    await PodModel.collection.updateOne({ _id: old._id }, { $unset: { is_test: '' } });
    const ids = async (is_test?: boolean | null) => (await podService.list({ is_test })).map((pod) => pod.id).sort();
    const of = (...pods: { _id: unknown }[]) => pods.map((pod) => String(pod._id)).sort();
    expect(await ids(false)).toEqual(of(real, old));
    expect(await ids(true)).toEqual(of(test));
    expect(await ids()).toEqual(of(real, test, old));
    expect(await ids(null)).toEqual(of(real, test, old));
  });
});
