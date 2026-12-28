import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { YStack } from 'tamagui';
import {
  adDurationWindow,
  adMediaTypeOptions,
  adPositionLabel,
  adPositionOptions,
  blankAdRequestValues,
  makeAdRequestSchema,
  type AdRequestFormValues,
} from '@duncit/forms/schemas';

import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { FormTextField } from '@/components/FormTextField';
import { SelectSheet } from '@/forms/components/SelectSheet';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { AdKind } from '@/generated/graphql/graphql';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useRunAd } from '@/hooks/useRunAd';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { AdEstimate } from './AdEstimate';
import { AdMediaField } from './AdMediaField';
import { AdScheduleFields } from './AdScheduleFields';

const DESCRIPTION_MAX = 1000;

interface Props {
  product: BrandProduct;
  kind: AdKind;
  onClose: () => void;
  /** Marketing has it — with the request's trace id. */
  onSubmitted: (trace: string) => void;
}

/**
 * "Run ad" for a product or its brand: the shared ad request, filled in from
 * the listing, with its live cost. Mounted only while open. RN twin of the
 * Partner app's RunAdDialog.
 */
export function RunAdSheet({ product, kind, onClose, onSubmitted }: Readonly<Props>) {
  const { t } = useTranslation();
  const ad = useRunAd(product, kind, onSubmitted);
  const { min, max } = adDurationWindow(ad.pricing);
  const schema = useMemo(() => makeAdRequestSchema({ min, max }, t), [min, max, t]);
  const forBrand = kind === AdKind.BrandAd;
  const name = product.product_name;
  const title = t(
    forBrand
      ? 'partners.listProductsPage.runBrandAdTitle'
      : 'partners.listProductsPage.runProductAdTitle',
  );
  const { control, handleSubmit, setValue, formState } = useForm<
    AdRequestFormValues,
    unknown,
    AdRequestFormValues
  >({
    resolver: formResolver<AdRequestFormValues>(schema),
    defaultValues: {
      ...blankAdRequestValues(),
      ad_title: forBrand ? t('partners.listProductsPage.brandAdName', { vars: { name } }) : name,
      ad_description: (product.description ?? '').slice(0, DESCRIPTION_MAX),
      media_url: product.image_url || product.images[0] || '',
    },
    mode: 'onChange',
  });
  const [type, position, media, days] = useWatch({
    control,
    name: ['ad_type', 'position', 'media_url', 'duration_days'],
  });

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="run-ad-sheet"
      title={title}
      closeLabel={t('shell.common.close')}
      dismissOnBackdrop={!ad.busy}
    >
      <YStack gap={16}>
        <FormTextField
          control={control}
          name="ad_title"
          label={t('adRequest.form.title')}
          hint={t('adRequest.form.titleHint')}
          required
        />
        <FormTextField
          control={control}
          name="ad_description"
          label={t('adRequest.form.description')}
          hint={t('adRequest.form.descriptionHint')}
          multiline
          required
        />
        <ChipSelectField
          label={t('adRequest.form.type')}
          hint={t('adRequest.form.typeHint')}
          options={[...adMediaTypeOptions(t)]}
          value={type}
          onChange={(next) => {
            if (next === type) return;
            setValue('ad_type', next === 'VIDEO' ? 'VIDEO' : 'IMAGE');
            // A picture cannot stand in for a video: the other kind is uploaded afresh.
            setValue('media_url', '', { shouldValidate: true });
          }}
          testID="ad-type"
        />
        <SelectSheet
          label={t('adRequest.form.position')}
          placeholder={t('adRequest.form.positionHint')}
          value={position}
          display={adPositionLabel(position, t)}
          options={[...adPositionOptions(t)]}
          onPick={(next) => setValue('position', next)}
          testID="ad-position"
        />
        <AdScheduleFields control={control} window={{ min, max: Math.max(min, max) }} />
        <AdMediaField
          adType={type}
          value={media}
          error={formState.errors.media_url?.message}
          onChange={(url) => setValue('media_url', url, { shouldValidate: true })}
        />
        <FormTextField
          control={control}
          name="redirect_url"
          label={t('adRequest.form.redirectUrl')}
          hint={t('adRequest.form.redirectUrlHint')}
          keyboardType="url"
          autoCapitalize="none"
        />
        <FormTextField
          control={control}
          name="target_audience"
          label={t('adRequest.form.targetAudience')}
          hint={t('adRequest.form.targetAudienceHint')}
          multiline
        />
        <AdEstimate
          pricing={ad.pricing}
          error={ad.pricingError}
          onRetry={ad.retryPricing}
          position={position}
          days={days}
        />
        <FieldError message={ad.error ?? undefined} testID="run-ad-error" />
        <DuncitButton
          label={title}
          loading={ad.busy}
          testID="run-ad-submit"
          onPress={() => fireAndForget(handleSubmit(ad.submit)())}
        />
      </YStack>
    </DuncitDialog>
  );
}
