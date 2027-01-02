import { useEffect, useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { Box, Dialog, DialogContent, DialogTitle, Grid } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import {
  AdRequestForm,
  EstimateCard,
  adDurationWindow,
  blankAdRequestValues,
  toSubmitAdRequestInput,
  type AdPricing,
  type AdRequestFormValues,
} from '@duncit/ad-request-form';
import { useTranslation } from '@duncit/app-settings';
import type { ProductListingRow } from './queries';

export type AdKind = 'PRODUCT_AD' | 'BRAND_AD';

const AD_PRICING = gql`
  query PartnerAdPricing {
    adPricing {
      auto_per_day
      home_bottom_per_day
      sidebar_per_day
      explore_scroll_per_day
      status_per_day
      venue_list_per_day
      club_list_per_day
      pod_list_per_day
      pod_details_per_day
      currency_symbol
      min_days
      max_days
    }
  }
`;

const SUBMIT_AD_REQUEST = gql`
  mutation PartnerSubmitAdRequest($input: SubmitAdRequestInput!) {
    submitAdRequest(input: $input) {
      id
      trace_id
    }
  }
`;

interface Props {
  product: ProductListingRow | null;
  adKind: AdKind;
  open: boolean;
  onClose: () => void;
  onSubmitted: (traceId: string) => void;
  /** The member apps' phone layout: the optional fields fold into rows. */
  foldOptional?: boolean;
}

/** "Run ad" dialog: the shared ad-request form + live estimate, prefilled from
 * the brand's product. Submits a PRODUCT_AD / BRAND_AD to Marketing's queue. */
export default function RunAdDialog({ product, adKind, open, onClose, onSubmitted, foldOptional }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data: pricingData, loading: pricingLoading } = useQuery<{ adPricing: AdPricing }>(AD_PRICING, { skip: !open });
  const [submitAd, { loading: saving }] = useMutation<any>(SUBMIT_AD_REQUEST);
  const [error, setError] = useState<string | null>(null);

  const initialValues = useMemo<AdRequestFormValues>(() => {
    const base = blankAdRequestValues();
    if (!product) return base;
    const image = product.image_url || product.images?.[0] || '';
    const name = product.product_name;
    return {
      ...base,
      ad_title: adKind === 'BRAND_AD' ? t('partners.listProductsPage.brandAdName', { vars: { name } }) : name,
      ad_description: (product.description ?? '').slice(0, 1000),
      media_url: image,
    };
  }, [product, adKind, t]);

  const [draft, setDraft] = useState<AdRequestFormValues>(initialValues);
  useEffect(() => setDraft(initialValues), [initialValues]);

  const title = adKind === 'BRAND_AD' ? t('partners.listProductsPage.runBrandAdTitle') : t('partners.listProductsPage.runProductAdTitle');

  const handleSubmit = async (current: ProductListingRow, values: AdRequestFormValues) => {
    setError(null);
    try {
      const result = await submitAd({
        variables: { input: { ...toSubmitAdRequestInput(values), ad_kind: adKind, product_id: current.id } },
      });
      onSubmitted(result.data?.submitAdRequest?.trace_id ?? '');
    } catch (submitError) {
      setError(parseApiError(submitError));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} sx={{
          alignItems: "flex-start"
        }}>
          <Grid
            size={{
              xs: 12,
              md: 8
            }}>
            {product && (
              <AdRequestForm
                key={`${product.id}-${adKind}`}
                initialValues={initialValues}
                busy={saving}
                errorMessage={error}
                onValuesChange={setDraft}
                onSubmit={(values) => handleSubmit(product, values)}
                submitLabel={title}
                foldOptional={foldOptional}
                durationWindow={adDurationWindow(pricingData?.adPricing)}
              />
            )}
          </Grid>
          <Grid
            size={{
              xs: 12,
              md: 4
            }}>
            <Box sx={{ position: { md: 'sticky' }, top: { md: 8 } }}>
              <EstimateCard
                pricing={pricingData?.adPricing}
                loading={pricingLoading}
                position={draft.position}
                durationDays={draft.duration_days}
              />
            </Box>
          </Grid>
        </Grid>
      </DialogContent>
    </Dialog>
  );
}
