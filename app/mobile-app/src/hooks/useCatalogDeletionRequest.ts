import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import {
  toDeletionRequestInput,
  type DeletionMode,
  type DeletionRequestValues,
} from '@duncit/forms/schemas';

import { CatalogDeletionKind, CatalogDeletionMode } from '@/generated/graphql/graphql';
import {
  CatalogDeletionPreviewDocument,
  RequestCatalogDeletionDocument,
} from '@/graphql/catalog-deletion';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

export type DeletionPreview = ResultOf<
  typeof CatalogDeletionPreviewDocument
>['catalogDeletionPreview'];

/** The approved brand (or product, when `kind` says so) to delete. */
export interface BrandDeletionTarget {
  kind?: CatalogDeletionKind;
  id: string;
  name: string;
}

/** The shared schema's modes as the generated GraphQL enum. */
const MODE_ENUM: Readonly<Record<DeletionMode, CatalogDeletionMode>> = {
  WAIT_FOR_ORDERS: CatalogDeletionMode.WaitForOrders,
  CANCEL_AND_REFUND: CatalogDeletionMode.CancelAndRefund,
};

/**
 * Deleting a LIVE brand or product: what it would affect (running orders, open returns,
 * the date window), then the request the Products team reviews. RN twin of the
 * Partner app's DeletionRequestDialog.
 */
export function useCatalogDeletionRequest(target: BrandDeletionTarget) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const targetId = target.id;
  const kind = target.kind ?? CatalogDeletionKind.Brand;

  const load = useCallback(async () => {
    setPreview(null);
    setPreviewError(null);
    const data = await graphqlRequest(
      CatalogDeletionPreviewDocument,
      { kind, targetId },
      { auth: true },
    );
    setPreview(data.catalogDeletionPreview);
  }, [kind, targetId]);
  const { refetch } = useReloadableQuery(load, {
    onError: (err) =>
      setPreviewError(toErrorMessage(err, t('partners.deletionRequest.previewUnavailable'))),
  });

  /** Raises the request; resolves null once raised, or the server's reason for refusing it. */
  const submit = async (values: DeletionRequestValues) => {
    setBusy(true);
    try {
      const input = toDeletionRequestInput({ kind, id: targetId }, values);
      await graphqlRequest(
        RequestCatalogDeletionDocument,
        { input: { ...input, mode: MODE_ENUM[values.mode] } },
        { auth: true },
      );
      return null;
    } catch (err) {
      return toErrorMessage(err, t('mweb.brandOrders.actionFailed'));
    } finally {
      setBusy(false);
    }
  };

  return {
    preview,
    previewError,
    busy,
    retry: () => fireAndForget(refetch()),
    submit,
  };
}
