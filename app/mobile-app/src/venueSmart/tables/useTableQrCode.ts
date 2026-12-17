import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';

import type { VenueSmartTableQrCodeQuery } from '@/generated/graphql/graphql';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartTableQrCodeDocument } from './queries';
import { FLOOR_LOG } from './useFloorQuery';

export type TableQrPicture = VenueSmartTableQrCodeQuery['venueTableQrCode'];

/**
 * One table's QR picture and the menu address it carries. The server's own
 * reason is shown when there is none (food is off, the venue is not live),
 * and a failure is logged. Mount it per QR token so a new QR loads afresh.
 */
export function useTableQrCode(id: string) {
  const { t } = useTranslation();
  const [qr, setQr] = useState<TableQrPicture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const data = await graphqlRequest(VenueSmartTableQrCodeDocument, { id }, { auth: true });
    setQr(data.venueTableQrCode);
  }, [id]);
  const query = useReloadableQuery(load, {
    onError: (failure) => {
      logs.mobileApp.warn(FLOOR_LOG, 'loadQr', { error: failure });
      setError(toErrorMessage(failure, t('venueSmartFloor.qr.loadFailed')));
    },
  });
  return { qr, error, isLoading: query.isLoading, reload: query.refetch };
}
