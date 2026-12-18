import { z } from 'zod';
import type { VenueStaffRole } from '@duncit/gql-types';
import type { PosStaff } from '../../../pos/pos.types';
import type { VenueSmartT } from '../../../pos/shared/copy';

/** POS_LIMITS.staffName. */
export const STAFF_NAME_MAX = 60;
export const STAFF_ROLES: readonly VenueStaffRole[] = ['CASHIER', 'MANAGER', 'CHEF', 'WAITER'];

/** A counter or kitchen person: their name, what they do, and whether they are working here now. */
export const makeStaffSchema = (t: VenueSmartT) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t('venueSmartWebPos.settings.staff.nameRequired'))
      .max(STAFF_NAME_MAX, t('venueSmartWebPos.settings.staff.nameTooLong', { vars: { max: STAFF_NAME_MAX } })),
    role: z.enum(['CASHIER', 'MANAGER', 'CHEF', 'WAITER']),
    active: z.boolean(),
  });

export type StaffValues = z.infer<ReturnType<typeof makeStaffSchema>>;

export const staffDefaults = (staff: PosStaff | null): StaffValues =>
  staff ? { name: staff.name, role: staff.role, active: staff.active } : { name: '', role: 'CASHIER', active: true };
