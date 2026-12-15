import { useQuery } from '@apollo/client/react';
import { VOBIZ_CALL_RECORD, type CallLogRow, type VobizCallRecordDetail } from '../queries';

export interface VobizRecordState {
  /** The call's Vobiz CallUUID; '' when the call has none (not a Vobiz call, or never placed). */
  uuid: string;
  /** Vobiz's record; null until Vobiz has written it (or while it is read). */
  record: VobizCallRecordDetail | null;
  /** The read has answered, with a record or without one. */
  loaded: boolean;
  error: unknown;
  refetch: () => void;
}

/**
 * Vobiz's own record (CDR) of one CRM call, read by the call's external id.
 * Read once per open drawer; the Refresh cost button reads it again.
 */
export function useVobizCallRecord(log: CallLogRow): VobizRecordState {
  const uuid = log.call_provider === 'VOBIZ' ? log.external_id || '' : '';
  const { data, error, refetch } = useQuery(VOBIZ_CALL_RECORD, {
    variables: { call_uuid: uuid },
    skip: !uuid,
    fetchPolicy: 'network-only',
  });
  return {
    uuid,
    record: data?.vobizCallRecord ?? null,
    loaded: data !== undefined,
    error,
    refetch: () => {
      // A failed re-read comes back through `error`, which the record section shows.
      refetch().catch(() => undefined);
    },
  };
}
