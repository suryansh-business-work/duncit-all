import { useCallback, useEffect, useState } from 'react';
import {
  missesCoupon,
  placeCoupons,
  splitCoupons,
  watchCouponEnd,
  type WalletCoupon,
} from '@duncit/utils';
import { logs } from '@duncit/logs';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import { MyCouponsDocument } from '@/graphql/coupons';
import { graphqlRequest } from '@/services/graphql.client';

/** The member's codes, dropping each one the moment it ends; `focusCode` leads its section. mWeb twin: coupons-page/useMyCoupons. */
export function useMyCoupons(focusCode?: string) {
  const [coupons, setCoupons] = useState<WalletCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const refetch = useCallback(async () => {
    try {
      const data = await graphqlRequest(MyCouponsDocument, undefined, { auth: true });
      setCoupons(placeCoupons(data.myCoupons, Date.now()));
      setError(false);
    } catch (err) {
      logs.mobileApp.error('coupons', 'fetch', { error: err });
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);
  useEffect(() => watchCouponEnd(coupons, Date.now(), () => setNow(Date.now())), [coupons, now]);
  useRefreshRegistration(refetch);
  // Already open when a notification is tapped: read again for a code sent since.
  const missing = !loading && missesCoupon(coupons, focusCode);
  useEffect(() => {
    if (missing) refetch();
  }, [missing, refetch]);

  return {
    ...splitCoupons(coupons, Math.max(now, Date.now()), focusCode),
    loading,
    error,
    refetch,
  };
}
