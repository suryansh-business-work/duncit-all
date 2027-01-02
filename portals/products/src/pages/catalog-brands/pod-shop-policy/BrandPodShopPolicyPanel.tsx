import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, CircularProgress, Stack, Typography } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import PodShopGapsAlert from './PodShopGapsAlert';
import { PodShopPolicyForm, toPolicyFormValues, toPolicyInput, type PodShopPolicyFormValues } from './pod-shop-policy-form';
import { BRAND_POD_SHOP_POLICY, GAPS_OPERATION_NAME, SAVE_BRAND_POD_SHOP_POLICY, type BrandPodShopPolicy } from './queries';

interface Props {
  brandId: string;
}

/** Returns, delivery, commission-on-refund and customer care for one brand in the Pod Shop. */
export default function BrandPodShopPolicyPanel({ brandId }: Readonly<Props>) {
  const { t } = useTranslation();
  const [saveError, setSaveError] = useState<string | null>(null);
  const { data, loading, error, refetch } = useQuery<{ brandPodShopPolicy: BrandPodShopPolicy }>(BRAND_POD_SHOP_POLICY, {
    variables: { brandId },
    fetchPolicy: 'cache-and-network',
  });
  const [savePolicy, saveState] = useMutation(SAVE_BRAND_POD_SHOP_POLICY, { refetchQueries: [GAPS_OPERATION_NAME] });

  const policy = data?.brandPodShopPolicy;
  const initialValues = useMemo(() => (policy ? toPolicyFormValues(policy) : null), [policy]);

  const save = async (values: PodShopPolicyFormValues) => {
    setSaveError(null);
    try {
      await savePolicy({ variables: { brandId, input: toPolicyInput(values) } });
      await refetch();
      notifySuccess(t('products.podShopPolicy.saved'));
    } catch (err) {
      setSaveError(parseApiError(err, t('products.podShopPolicy.saveFailed')));
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent>
        <Stack spacing={2}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
            {t('products.podShopPolicy.title')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('products.podShopPolicy.intro')}
          </Typography>
          <PodShopGapsAlert brandId={brandId} />
          {saveError && (
            <Alert severity="error" onClose={() => setSaveError(null)}>
              {saveError}
            </Alert>
          )}
          {error && <Alert severity="error">{parseApiError(error, t('products.podShopPolicy.loadFailed'))}</Alert>}
          {loading && !initialValues && <CircularProgress aria-label={t('products.podShopPolicy.title')} />}
          {initialValues && (
            <PodShopPolicyForm initialValues={initialValues} saving={saveState.loading} onSubmit={save} />
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
