import { useEffect, useState } from 'react';

import {
  CrmAppNotetakerDeliveriesDocument,
  CrmAppNotetakerDeliveryCancelDocument,
  CrmAppNotetakerDeliveryRetryDocument,
} from '@/graphql/notetaker';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';
import { shouldPollDeliveries } from './meetingRules';
import type { DeliveryRow } from './types';

/** While a message waits or is on its way, the tab reads it again this often (the portal's Deliveries tab does the same). */
export const DELIVERIES_POLL_MS = 10000;

/** What a person can do with one message. */
export type DeliveryAction = 'retry' | 'cancel';

interface Copy {
  /** Said when the list cannot be read. */
  loadFailed: string;
  /** Said when a button's call fails without a message of its own. */
  actionFailed: string;
}

/**
 * A meeting's deliveries (what its console's send rules sent to others) and the
 * two buttons they allow, Send again and Cancel. One call runs at a time; a
 * failure is worded for the person. The list is read again while a message is
 * waiting or on its way, and after every call.
 */
export function useDeliveries(meetingId: string, copy: Readonly<Copy>) {
  const query = useGqlQuery(
    CrmAppNotetakerDeliveriesDocument,
    { meeting_id: meetingId },
    { fallbackError: copy.loadFailed },
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<DeliveryAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows: DeliveryRow[] = query.data?.notetakerDeliveries ?? [];
  const polling = shouldPollDeliveries(rows);
  const { refetch } = query;

  useEffect(() => {
    if (!polling) return undefined;
    const timer = setInterval(() => void refetch(), DELIVERIES_POLL_MS);
    return () => clearInterval(timer);
  }, [polling, refetch]);

  const perform = async (action: DeliveryAction, id: string): Promise<boolean> => {
    setBusy(id);
    setDone(null);
    setError(null);
    try {
      if (action === 'retry') await gqlRequest(CrmAppNotetakerDeliveryRetryDocument, { id });
      else await gqlRequest(CrmAppNotetakerDeliveryCancelDocument, { id });
      haptics.success();
      setDone(action);
      await refetch();
      return true;
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, copy.actionFailed));
      return false;
    } finally {
      setBusy(null);
    }
  };

  return {
    rows,
    loading: query.loading,
    error: query.error,
    refetch,
    busy,
    done,
    actionError: error,
    perform,
  };
}
