import { useCallback } from 'react';

import type { VenueSmartTableQuery, VenueTableStatus } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

import {
  DeleteVenueSmartTableDocument,
  RotateVenueSmartTableQrDocument,
  SetVenueSmartTableStatusDocument,
  VenueSmartTableDocument,
} from './queries';
import { useFloorAction, useFloorQuery } from './useFloorQuery';

/** One table with its QR token and recent history. */
export type TableDetail = VenueSmartTableQuery['venueTable'];

/**
 * One table's page: the table, and its three writes — a status (one tap), a
 * new QR, and delete. Each reloads the table when it worked; delete instead
 * calls `onDeleted`. None of them touches an order or a bill.
 */
export function useTableDetail(id: string, onDeleted: () => void) {
  const fetcher = useCallback(async (): Promise<TableDetail> => {
    const data = await graphqlRequest(VenueSmartTableDocument, { id }, { auth: true });
    return data.venueTable;
  }, [id]);
  const query = useFloorQuery(fetcher, 'loadTable');
  const { busy, error, run } = useFloorAction('tableDetail');
  const { reload } = query;

  const setStatus = useCallback(
    async (status: VenueTableStatus) => {
      const send = () =>
        graphqlRequest(SetVenueSmartTableStatusDocument, { id, status }, { auth: true });
      if (await run(status, send, 'venueSmartFloor.detail.statusFailed')) await reload();
    },
    [id, run, reload],
  );

  const rotateQr = useCallback(async () => {
    const send = () => graphqlRequest(RotateVenueSmartTableQrDocument, { id }, { auth: true });
    if (await run('qr', send, 'venueSmartFloor.qr.rotateFailed')) await reload();
  }, [id, run, reload]);

  const remove = useCallback(async () => {
    const send = () => graphqlRequest(DeleteVenueSmartTableDocument, { id }, { auth: true });
    if (await run('delete', send, 'venueSmartFloor.detail.deleteFailed')) onDeleted();
  }, [id, run, onDeleted]);

  return { ...query, busy, actionError: error, setStatus, rotateQr, remove };
}
