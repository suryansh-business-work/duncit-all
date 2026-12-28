import { useCallback, useState } from 'react';
import {
  toSubmitAdRequestInput,
  type AdPricing,
  type AdRequestFormValues,
} from '@duncit/forms/schemas';

import { AdKind, AdMediaType, AdPosition } from '@/generated/graphql/graphql';
import { AdPricingDocument, SubmitAdRequestDocument } from '@/graphql/brand-products';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { enumMember } from '@/utils/enum-member';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * Asking Marketing to run an ad for a product or its brand: today's prices for
 * the live estimate, and the request itself. RN twin of the Partner app's
 * RunAdDialog.
 */
export function useRunAd(
  product: BrandProduct,
  kind: AdKind,
  onSubmitted: (trace: string) => void,
) {
  const { t } = useTranslation();
  const [pricing, setPricing] = useState<AdPricing | null>(null);
  const [pricingError, setPricingError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await graphqlRequest(AdPricingDocument, undefined, { auth: true });
    setPricing(data.adPricing);
    setPricingError(null);
  }, []);
  const { refetch } = useReloadableQuery(load, {
    onError: (err) => setPricingError(toErrorMessage(err, t('mweb.brandOrders.loadFailed'))),
  });

  const submit = async (values: AdRequestFormValues) => {
    setBusy(true);
    setError(null);
    const input = toSubmitAdRequestInput(values);
    try {
      const data = await graphqlRequest(
        SubmitAdRequestDocument,
        {
          input: {
            ...input,
            ad_type: enumMember(AdMediaType, input.ad_type, AdMediaType.Image),
            position: enumMember(AdPosition, input.position, AdPosition.Auto),
            ad_kind: kind,
            product_id: product.id,
          },
        },
        { auth: true },
      );
      onSubmitted(data.submitAdRequest.trace_id);
    } catch (err) {
      setError(toErrorMessage(err, t('mweb.brandOrders.actionFailed')));
    } finally {
      setBusy(false);
    }
  };

  return {
    pricing,
    pricingError,
    /** A failed retry lands in `pricingError` again; this only hands the promise off. */
    retryPricing: () => fireAndForget(refetch()),
    busy,
    error,
    submit,
  };
}
