import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { toDeletionRequestInput, type DeletionRequestValues } from '@duncit/forms/schemas';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import { CATALOG_DELETION_PREVIEW, REQUEST_CATALOG_DELETION } from '../queries';

/** The live brand a deletion request is for. */
export interface BrandDeletionTarget {
  id: string;
  name: string;
}

/**
 * Deleting a LIVE brand: what it would touch (running orders, open returns,
 * the date window) and the request the Products team reviews. `submit`
 * answers the refusal to show, or null once the request is in. Native twin:
 * hooks/useCatalogDeletionRequest.
 */
export function useCatalogDeletionRequest(target: BrandDeletionTarget) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const preview = useQuery(CATALOG_DELETION_PREVIEW, {
    variables: { kind: 'BRAND', targetId: target.id },
    fetchPolicy: 'network-only',
  });
  const [request] = useMutation(REQUEST_CATALOG_DELETION);

  const submit = async (values: DeletionRequestValues): Promise<string | null> => {
    setBusy(true);
    try {
      await request({ variables: { input: toDeletionRequestInput({ kind: 'BRAND', id: target.id }, values) } });
      return null;
    } catch (err) {
      return parseApiError(err, t('mweb.brandOrders.actionFailed'));
    } finally {
      setBusy(false);
    }
  };

  const data = preview.data?.catalogDeletionPreview ?? null;
  return {
    preview: data,
    previewError: !data && preview.error ? parseApiError(preview.error, t('partners.deletionRequest.previewUnavailable')) : null,
    busy,
    retry: () => fireAndForget(preview.refetch(), logs.mWeb, 'BrandListPage', 'useCatalogDeletionRequest'),
    submit,
  };
}
