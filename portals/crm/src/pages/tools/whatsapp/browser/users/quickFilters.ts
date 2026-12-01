import { useCallback, useMemo, useState } from 'react';
import type { TableFilterValue } from '@duncit/table';
import type { WaRef } from '../browser.gql';

/** The one-click filters above the people table, each a column filter the server knows. */
export const QUICK_FILTERS = [
  { key: 'named', labelKey: 'crmWaGen.filters.named', filter: { field: 'has_name', op: 'is_true' } },
  { key: 'hasNumber', labelKey: 'crmWaGen.filters.hasNumber', filter: { field: 'number_hidden', op: 'is_false' } },
  { key: 'notLead', labelKey: 'crmWaGen.filters.notLead', filter: { field: 'is_lead', op: 'is_false' } },
  { key: 'notDuncit', labelKey: 'crmWaGen.filters.notDuncit', filter: { field: 'is_duncit_user', op: 'is_false' } },
  { key: 'admins', labelKey: 'crmWaGen.filters.admins', filter: { field: 'admin_of', op: 'gte', value: '1' } },
  { key: 'business', labelKey: 'crmWaGen.filters.business', filter: { field: 'is_business', op: 'is_true' } },
] as const satisfies readonly { key: string; labelKey: string; filter: TableFilterValue }[];

export type QuickFilterKey = (typeof QUICK_FILTERS)[number]['key'];

/**
 * The people table's quick filters, on top of the account shown ('' for all). They live above the tabs,
 * so a group picked on the Groups tab is already chosen when Users opens, and switching tabs keeps what was on.
 */
export function useQuickFilters(account: string) {
  const [group, setGroup] = useState<WaRef | null>(null);
  const [community, setCommunity] = useState<WaRef | null>(null);
  const [on, setOn] = useState<readonly QuickFilterKey[]>([]);

  const toggle = useCallback(
    (key: QuickFilterKey) => setOn((keys) => (keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key])),
    [],
  );
  const clear = useCallback(() => {
    setGroup(null);
    setCommunity(null);
    setOn([]);
  }, []);
  /** Only this group: what clicking a group means. */
  const showGroup = useCallback((next: WaRef) => {
    setGroup(next);
    setCommunity(null);
    setOn([]);
  }, []);

  const externalFilters = useMemo<TableFilterValue[]>(
    () => QUICK_FILTERS.filter((item) => on.includes(item.key)).map((item) => ({ ...item.filter })),
    [on],
  );
  const scope = useMemo(
    () => ({ group_jid: group?.jid ?? null, community_jid: community?.jid ?? null, account: account || null }),
    [group, community, account],
  );

  return { group, community, on, setGroup, setCommunity, toggle, clear, showGroup, externalFilters, scope };
}

export type QuickFilters = ReturnType<typeof useQuickFilters>;
