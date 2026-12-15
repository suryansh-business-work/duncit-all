import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import type { QueryCrmMyActivityArgs } from '@duncit/gql-types';
import { CRM_ACTIVITY_DEFAULT_PERIOD, crmActivityWindow, type CrmActivityPick } from '@duncit/utils';
import { MY_ACTIVITY, type MyActivity } from '../../../api/myActivity.gql';

/**
 * The card's period (Today until the person picks another) and the server's
 * answer for it. Nothing is asked while Custom still misses a day.
 */
export function useMyActivity() {
  const [pick, setPick] = useState<CrmActivityPick>(() => ({ period: CRM_ACTIVITY_DEFAULT_PERIOD, anchor: new Date() }));
  const window = useMemo(() => crmActivityWindow(pick), [pick]);
  const { data, loading, error, refetch } = useQuery<{ crmMyActivity: MyActivity }, QueryCrmMyActivityArgs>(MY_ACTIVITY, {
    variables: { input: window ?? { from: '', to: '' } },
    skip: !window,
    fetchPolicy: 'cache-and-network',
  });
  return { pick, setPick, window, report: window ? data?.crmMyActivity : undefined, loading, error, refetch };
}
