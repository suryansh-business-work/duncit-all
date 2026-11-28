import { useUserData } from '@duncit/user-context';

/**
 * Who may act on a payroll here. Mirrors the server's PAYROLL_RELEASE_ROLES
 * (server/src/modules/hr/payroll/payroll.history.ts). UI only: the server
 * re-checks the role and the two-person rule on every write.
 */
export const PAYROLL_RELEASE_ROLES: readonly string[] = ['SUPER_ADMIN', 'FINANCE_MANAGER'];

export interface PayrollAccess {
  /** A Finance Manager or Super Admin: may release, send back, retry and pay held salaries. */
  canWrite: boolean;
  /** The signed-in person approved this run in HR, so they may not release it or pay its held salaries. */
  isApprover: boolean;
}

/** Why Release is unavailable, most fundamental reason first; null when it may be pressed. */
export type ReleaseBlock = 'READ_ONLY' | 'APPROVER' | 'NOT_CONFIGURED' | null;

export function payrollAccessOf(
  roles: readonly string[] | null | undefined,
  userId: string | null | undefined,
  approvedById: string | null | undefined,
): PayrollAccess {
  return {
    canWrite: (roles ?? []).some((role) => PAYROLL_RELEASE_ROLES.includes(role)),
    isApprover: Boolean(userId && approvedById && userId === approvedById),
  };
}

export function usePayrollAccess(approvedById: string | null | undefined): PayrollAccess {
  const { user } = useUserData();
  return payrollAccessOf(user?.roles, user?.user_id, approvedById);
}

export function releaseBlockOf(access: PayrollAccess, payoutsConfigured: boolean): ReleaseBlock {
  if (!access.canWrite) return 'READ_ONLY';
  if (access.isApprover) return 'APPROVER';
  if (!payoutsConfigured) return 'NOT_CONFIGURED';
  return null;
}
