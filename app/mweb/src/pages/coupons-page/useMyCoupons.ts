import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { missesCoupon, placeCoupons, splitCoupons, watchCouponEnd } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';
import { MY_COUPONS, type MyCouponsData } from './queries';

/** The member's codes, dropping each one the moment it ends; `focusCode` leads its section. */
export function useMyCoupons(focusCode?: string | null) {
  const { data, loading, error, refetch } = useQuery<MyCouponsData>(MY_COUPONS, { fetchPolicy: 'network-only' });
  const coupons = useMemo(() => placeCoupons(data?.myCoupons ?? [], Date.now()), [data]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (error) logs.mWeb.error('coupons', 'fetch', { error });
  }, [error]);
  useEffect(() => watchCouponEnd(coupons, Date.now(), () => setNow(Date.now())), [coupons, now]);
  const missing = !!data && missesCoupon(data.myCoupons, focusCode);
  useEffect(() => {
    if (missing) fireAndForget(refetch(), logs.mWeb, 'coupons', 'refetch');
  }, [missing, refetch]);

  return { ...splitCoupons(coupons, Math.max(now, Date.now()), focusCode), loading: loading && !data, error, refetch };
}
