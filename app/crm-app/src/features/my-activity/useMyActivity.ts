import { useMemo, useState } from 'react';
import {
  CRM_ACTIVITY_DEFAULT_PERIOD,
  crmActivityWindow,
  type CrmActivityPick,
} from '@duncit/utils';

import type { CrmAppMyActivityQuery } from '@/generated/graphql/graphql';
import { CrmAppMyActivityDocument } from '@/graphql/myActivity';
import { useGqlQuery } from '@/hooks/useGqlQuery';

export type MyActivityData = CrmAppMyActivityQuery['crmMyActivity'];

/**
 * The Home card's period (Today until the person picks another) and the
 * server's answer for it, read again whenever the period changes. Nothing is
 * asked while Custom still misses a day — the same rule as the portal's home.
 */
export function useMyActivity(fallbackError: string) {
  const [pick, setPick] = useState<CrmActivityPick>(() => ({
    period: CRM_ACTIVITY_DEFAULT_PERIOD,
    anchor: new Date(),
  }));
  const window = useMemo(() => crmActivityWindow(pick), [pick]);
  const variables = useMemo(() => ({ input: window ?? { from: '', to: '' } }), [window]);
  const query = useGqlQuery(CrmAppMyActivityDocument, variables, { skip: !window, fallbackError });
  return {
    ...query,
    pick,
    setPick,
    window,
    report: window ? (query.data?.crmMyActivity ?? null) : null,
  };
}
