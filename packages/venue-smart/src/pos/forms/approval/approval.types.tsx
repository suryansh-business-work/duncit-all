import { z } from 'zod';
import type { VenueSmartT } from '../../shared/copy';
import { pinRule } from '../../shared/pin';

/** A manager's approval: who, and their PIN (checked on the server, never kept here). */
export const makeApprovalSchema = (t: VenueSmartT) =>
  z.object({
    staff_id: z.string().min(1, t('venueSmartWebPos.approval.managerRequired')),
    pin: pinRule(t),
  });

export type ApprovalValues = z.infer<ReturnType<typeof makeApprovalSchema>>;

export const approvalDefaults = (managers: readonly { id: string }[]): ApprovalValues => ({
  staff_id: managers.length === 1 ? managers[0].id : '',
  pin: '',
});
