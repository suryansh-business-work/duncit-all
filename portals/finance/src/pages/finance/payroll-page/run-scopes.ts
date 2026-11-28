import type { DuncitTabItem } from '@duncit/tabs';
import type { TableFilterValue } from '@duncit/table';
import { HR_PAYROLL_RUN_STATUS_KEYS } from '@duncit/utils';

/**
 * The runs list's tabs. It opens on the runs HR approved and Finance has not
 * released yet — the work outstanding — rather than on every month.
 */
export type RunScope = 'waiting' | 'released' | 'paid' | 'all';

export const RUN_SCOPE_FILTERS: Readonly<Record<RunScope, readonly TableFilterValue[]>> = {
  waiting: [{ field: 'status', op: 'eq', value: 'APPROVED' }],
  released: [{ field: 'status', op: 'eq', value: 'RELEASED' }],
  paid: [{ field: 'status', op: 'eq', value: 'COMPLETED' }],
  all: [],
};

export const runScopeItems = (t: (key: string) => string): DuncitTabItem<RunScope>[] => [
  { value: 'waiting', label: t('financePayroll.list.tabWaiting') },
  { value: 'released', label: t(HR_PAYROLL_RUN_STATUS_KEYS.RELEASED) },
  { value: 'paid', label: t(HR_PAYROLL_RUN_STATUS_KEYS.COMPLETED) },
  { value: 'all', label: t('financePayroll.list.tabAll') },
];
