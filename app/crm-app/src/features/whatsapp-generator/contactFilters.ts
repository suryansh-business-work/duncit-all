import { useCallback, useMemo, useState } from 'react';

import type { WaRef } from '@/features/wa/types';
import type { TableFilterInput } from '@/generated/graphql/graphql';
import type { Translate } from '@/i18n/fallback';

/** The one-tap filters of the people list, each a filter the server knows — the portal's quick bar. */
export const CONTACT_QUICK = [
  {
    key: 'named',
    labelKey: 'crmWaGen.filters.named',
    filter: { field: 'has_name', op: 'is_true' },
  },
  {
    key: 'hasNumber',
    labelKey: 'crmWaGen.filters.hasNumber',
    filter: { field: 'number_hidden', op: 'is_false' },
  },
  {
    key: 'notLead',
    labelKey: 'crmWaGen.filters.notLead',
    filter: { field: 'is_lead', op: 'is_false' },
  },
  {
    key: 'notDuncit',
    labelKey: 'crmWaGen.filters.notDuncit',
    filter: { field: 'is_duncit_user', op: 'is_false' },
  },
  {
    key: 'admins',
    labelKey: 'crmWaGen.filters.admins',
    filter: { field: 'admin_of', op: 'gte', value: '1' },
  },
  {
    key: 'business',
    labelKey: 'crmWaGen.filters.business',
    filter: { field: 'is_business', op: 'is_true' },
  },
] as const satisfies readonly { key: string; labelKey: string; filter: TableFilterInput }[];

export type ContactQuickKey = (typeof CONTACT_QUICK)[number]['key'];

export interface ContactFilterValues {
  group: WaRef | null;
  community: WaRef | null;
  on: readonly ContactQuickKey[];
}
const NOTHING: ContactFilterValues = { group: null, community: null, on: [] };

/** Every filter that is on, in words. */
export function activeFilterNames(t: Translate, values: ContactFilterValues): string[] {
  const refs = [
    values.group ? t('crmWaGen.filters.groupIs', { vars: { name: values.group.name } }) : '',
    values.community
      ? t('crmWaGen.filters.communityIs', { vars: { name: values.community.name } })
      : '',
  ].filter(Boolean);
  const quick = CONTACT_QUICK.filter((item) => values.on.includes(item.key));
  return [...refs, ...quick.map((item) => t(item.labelKey))];
}

/**
 * The people list's filters, on top of the account shown ('' for all). They
 * live above the tabs, so a group picked on the Groups tab is already chosen
 * when Users opens, and switching tabs keeps what was on.
 */
export function useContactFilters(account: string) {
  const [values, setValues] = useState(NOTHING);
  const clear = useCallback(() => setValues(NOTHING), []);
  /** Only this group: what tapping a group means. */
  const showGroup = useCallback((group: WaRef) => setValues({ ...NOTHING, group }), []);
  const scope = useMemo(
    () => ({
      filters: CONTACT_QUICK.filter((item) => values.on.includes(item.key)).map(
        (item): TableFilterInput => ({ ...item.filter }),
      ),
      group_jid: values.group?.jid ?? null,
      community_jid: values.community?.jid ?? null,
      ...(account ? { account } : {}),
    }),
    [values, account],
  );
  return { values, setValues, clear, showGroup, scope };
}

export type ContactFilters = ReturnType<typeof useContactFilters>;
