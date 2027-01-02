/** What the rest of the platform says about a pod at an external venue: there is no venue partner in it. */
import { Types } from 'mongoose';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { podCancellationService } from '@modules/finance/finance/podCancellation.service';
import { resolveEffectiveRates } from '@modules/finance/finance/settlement.service';
import { editedPodView } from '@modules/pods/pod/pod.economics';
import { PodModel } from '@modules/pods/pod/pod.model';
import { revokeCancellation } from '@modules/pods/pod/pod.revoke';
import { cancellationForPod } from '@modules/pods/podMember/membershipTimeline.service';
import * as email from '@services/email/email.service';
import { seedHost, seedPod, venueDetails } from './hostVenue.fixture';

describe('a pod at an external venue elsewhere on the platform', () => {
  it('pays the commission frozen on it, whatever the host’s usual rate, and no venue commission', async () => {
    const hostId = await seedHost({ host_commission_pct: 10 });
    await expect(resolveEffectiveRates({ hostUserId: hostId })).resolves.toMatchObject({ host_commission_percent: 10 });
    await expect(resolveEffectiveRates({ hostUserId: hostId, hostCommissionPct: 25 })).resolves.toMatchObject({
      host_commission_percent: 25,
      venue_commission_percent: 0,
    });
  });

  it('counts a rejection as Duncit’s, never a venue’s', async () => {
    const id = await seedPod(await seedHost(), { venue_approval_status: 'DECLINED' });
    await expect(cancellationForPod(id)).resolves.toMatchObject({ cancelled_by: 'ADMIN' });
    const rows = await podCancellationService.list();
    expect(rows).toMatchObject([{ pod_id: id, kind: 'ADMIN', venue_id: null, venue_amount: 0 }]);
    await expect(podCancellationService.stats()).resolves.toMatchObject({ cancelled_by_admin: 1, cancelled_by_venue: 0 });
    await expect(cancellationForPod(new Types.ObjectId().toString())).resolves.toMatchObject({ cancelled_by: null });
  });

  it.each([
    ['REJECTED', 'DECLINED', false],
    ['APPROVED', 'APPROVED', true],
  ] as const)('reopens a cancelled pod whose venue is %s with is_active %s', async (status, approval, isActive) => {
    jest.spyOn(email, 'sendEmail').mockResolvedValue({ status: 'SENT' } as never);
    jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
    const review = { ...venueDetails().review, status };
    const id = await seedPod(await seedHost(), { venue_approval_status: approval }, { review });
    await PodModel.updateOne({ _id: id }, { $set: { deleted_at: new Date() } });

    await revokeCancellation(id, new Types.ObjectId().toString());

    await expect(PodModel.findById(id).lean()).resolves.toMatchObject({ deleted_at: null, is_active: isActive });
  });

  it('keeps the frozen commission in a portal edit only while the pod stays at that venue', async () => {
    const id = await seedPod(await seedHost());
    const doc = (await PodModel.findById(id))!;

    expect(editedPodView(doc, {}, null).host_venue?.commission_pct).toBe(18);
    expect(editedPodView(doc, { pod_mode: 'VIRTUAL' }, null).host_venue).toBeNull();
    expect(editedPodView(doc, { venue_id: new Types.ObjectId().toString() }, { slotDoc: null }).host_venue).toBeNull();
  });
});
