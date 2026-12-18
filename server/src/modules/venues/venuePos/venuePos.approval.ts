import type { Types } from 'mongoose';
import { parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { POS_ERROR } from './venuePos.constants';
import { fail, oid, type VenueActor } from './venuePos.shared';
import type { IVenueRegister } from './venueRegister.model';
import { approvalSchema, verifyStaffPin } from './venueStaff.service';

/**
 * Who said yes to a discount, a void or a refund. The owner (on their own
 * session) and the manager's phone approve by being who they are; a REGISTER
 * needs a manager's PIN typed on it while the register's `manager_approval`
 * is on (the default). The PIN is checked here, on the server, every time.
 */
export interface PosApproval {
  staffId: Types.ObjectId | null;
  by: string;
}

export async function approvalFor(actor: VenueActor, register: Pick<IVenueRegister, 'settings'>, raw: unknown): Promise<PosApproval> {
  if (actor.kind === 'OWNER' || actor.role === 'MANAGER') return { staffId: null, by: actor.label };
  if (register.settings?.manager_approval === false) return { staffId: null, by: actor.label };
  if (raw === undefined || raw === null) return fail(POS_ERROR.approval, 'A manager needs to approve this with their PIN');
  const staff = await verifyStaffPin(oid(actor.venueId), parseInput(approvalSchema, raw), ['MANAGER'], actor);
  return { staffId: staff._id, by: `${staff.name} (manager)` };
}
