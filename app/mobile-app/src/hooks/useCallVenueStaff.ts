import { useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { logs } from '@duncit/logs';
import {
  canCallVenueStaff,
  foodTableQrFromParam,
  staffCallErrorKey,
  staffCallResultKey,
  type VenueTableByQr,
} from '@duncit/utils';

import type { RootStackParamList } from '@/navigation/types';
import { callVenueStaff, fetchVenueTableByQr } from '@/services/food-customer';
import { errorCode } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

export interface StaffCallOutcome {
  ok: boolean;
  /** What the guest reads, as a copy key. */
  key: string;
}

/**
 * The table a scanned sticker names (`?qr=<token>`) and the call of a staff
 * member to it. `table` stays null without a table link, for a sticker that no
 * longer works or is another venue's, and while the table takes no calls: the
 * server decides. RN twin of mWeb's food/FoodCallStaff.
 */
export function useCallVenueStaff(venueId: string) {
  const qrToken = foodTableQrFromParam(
    useRoute<RouteProp<RootStackParamList, 'VenueDetails'>>().params?.qr,
  );
  const [table, setTable] = useState<VenueTableByQr | null>(null);
  const [outcome, setOutcome] = useState<StaffCallOutcome | null>(null);
  const [calling, setCalling] = useState(false);

  useEffect(() => {
    setTable(null);
    setOutcome(null);
    if (!qrToken) return undefined;
    let active = true;
    fireAndForget(
      fetchVenueTableByQr(qrToken)
        .then((next) => {
          if (active) setTable(canCallVenueStaff(next, venueId) ? next : null);
        })
        .catch((error: unknown) =>
          logs.mobileApp.warn('venueFood', 'tableByQr', { error, venueId }),
        ),
    );
    return () => {
      active = false;
    };
  }, [qrToken, venueId]);

  const call = async () => {
    setOutcome(null);
    setCalling(true);
    try {
      setOutcome({ ok: true, key: staffCallResultKey(await callVenueStaff(qrToken)) });
    } catch (error) {
      logs.mobileApp.warn('venueFood', 'callStaff', { error, venueId });
      setOutcome({ ok: false, key: staffCallErrorKey(errorCode(error)) });
    } finally {
      setCalling(false);
    }
  };

  return { table, outcome, calling, call };
}
