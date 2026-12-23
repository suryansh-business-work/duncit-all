/**
 * `podService` — marking a pod as a test event, or as a real one again. What the
 * mark means is in pod.events.ts. Composed into `podService` in pod.service.ts.
 */
import { Types } from 'mongoose';
import { PodModel } from './pod.model';
import { podAuditService } from '@modules/pods/podAudit/podAudit.service';
import { loadClubSlugMap, notFound, toPub } from './pod.shared';

export const podTestEventMethods = {
  /**
   * Sets the mark rather than toggling it, so a retry lands on the same answer
   * (and writes no second audit entry). Bookings, money and visibility are
   * untouched: only the business figures stop counting the pod.
   */
  async setTestEvent(id: string, isTest: boolean, actorUserId: string) {
    if (!Types.ObjectId.isValid(id)) notFound();
    // A cancelled pod can be marked too: it counts in the Cancelled figure.
    const before = await PodModel.findOneAndUpdate(
      { _id: id },
      { $set: { is_test: isTest } },
      { new: false }
    ).setOptions({ includeDeleted: true });
    if (!before) notFound();
    const wasTest = !!before.is_test;
    before.is_test = isTest;
    if (wasTest !== isTest) {
      await podAuditService.record({
        pod: before,
        action: 'UPDATE',
        source: 'ADMIN',
        actorUserId,
        note: isTest ? 'Marked as a test event' : 'Marked as a real event',
        changes: [{ field: 'is_test', from: String(wasTest), to: String(isTest) }],
      });
    }
    return toPub(before, await loadClubSlugMap([before]));
  },
};
