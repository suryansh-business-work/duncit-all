import { Controller, type UseFormReturn } from 'react-hook-form';
import { YStack } from 'tamagui';
import { MAX_COVER_IMAGES, POD_COVER_CROP_KEY, type PodPickerProduct } from '@duncit/utils';

import { FormTextField } from '@/components/FormTextField';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ChipArrayField } from '@/components/create-pod/ChipArrayField';
import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { MediaUploadField } from '@/components/create-pod/MediaUploadField';
import { ReelUploadField } from '@/components/create-pod/ReelUploadField';
import { PodProductsField } from '@/components/create-pod/product-picker';
import { useTranslation } from '@/hooks/useTranslation';
import type { AutoPodFormValues } from './autoPod.form';

interface Props {
  form: UseFormReturn<AutoPodFormValues>;
  /** Already narrowed to the club's category. */
  products: PodPickerProduct[];
  /** The club's category name, so the cover picker opens on a search for it. */
  categoryName?: string | null;
}

/**
 * The Auto Pod template's fields, in mWeb's order: physical or virtual first,
 * because a virtual pod loses the products block, then what the pod is about.
 * Where, when, price and spots never appear — the partners who enrol bring them.
 */
export function AutoPodFields({ form, products, categoryName }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = form;
  const virtual = form.watch('pod_mode') === 'VIRTUAL';
  const modes = [
    { value: 'PHYSICAL', label: t('mweb.createPod.modePhysical') },
    { value: 'VIRTUAL', label: t('mweb.createPod.modeVirtual') },
  ];

  return (
    <YStack gap={16} testID="club-auto-pod-fields">
      <SurfaceCard>
        <Controller
          control={control}
          name="pod_mode"
          render={({ field }) => (
            <ChipSelectField
              label={t('podForm.autoPod.modeLegend')}
              hint={t('podForm.autoPod.modeHintHostBrings')}
              options={modes}
              value={field.value}
              onChange={(next) => {
                field.onChange(next === 'VIRTUAL' ? 'VIRTUAL' : 'PHYSICAL');
                // A virtual pod carries no products, so none are left behind.
                if (next === 'VIRTUAL') form.setValue('product_requests', []);
              }}
              testID="club-auto-pod-mode"
            />
          )}
        />
      </SurfaceCard>
      <SurfaceCard gap={14}>
        <FormTextField
          control={control}
          name="pod_title"
          label={t('mweb.createPod.podTitleLabel')}
          required
          hint={t('mweb.createPod.podTitleHint')}
        />
        <FormTextField
          control={control}
          name="pod_description"
          label={t('mweb.createPod.podDescriptionLabel')}
          multiline
          required
          hint={t('mweb.createPod.podDescriptionHint')}
        />
      </SurfaceCard>
      <SurfaceCard>
        <Controller
          control={control}
          name="media_text"
          render={({ field, fieldState }) => (
            <MediaUploadField
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              required
              folder="/auto-pods"
              subCategoryName={categoryName}
              maxImages={MAX_COVER_IMAGES}
              cropKey={POD_COVER_CROP_KEY}
            />
          )}
        />
      </SurfaceCard>
      <SurfaceCard gap={16}>
        <Controller
          control={control}
          name="what_this_pod_offers"
          render={({ field, fieldState }) => (
            <ChipArrayField
              label={t('mweb.createPod.offersLabel')}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              placeholder={t('mweb.createPod.offersPlaceholder')}
              testID="club-auto-pod-offers"
            />
          )}
        />
        <Controller
          control={control}
          name="available_perks"
          render={({ field, fieldState }) => (
            <ChipArrayField
              label={t('mweb.createPod.perksFieldLabel')}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              placeholder={t('mweb.createPod.perksPlaceholder')}
              testID="club-auto-pod-perks"
            />
          )}
        />
        <Controller
          control={control}
          name="pod_hashtag"
          render={({ field, fieldState }) => (
            <ChipArrayField
              label={t('mweb.createPod.hashtagsLabel')}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              placeholder={t('mweb.createPod.hashtagsPlaceholder')}
              max={30}
              testID="club-auto-pod-hashtags"
            />
          )}
        />
        <FormTextField
          control={control}
          name="pod_info"
          label={t('mweb.createPod.podInfoLabel')}
          multiline
        />
      </SurfaceCard>
      <Controller
        control={control}
        name="reel_url"
        render={({ field }) => <ReelUploadField value={field.value} onChange={field.onChange} />}
      />
      {virtual ? null : (
        <SurfaceCard>
          <Controller
            control={control}
            name="product_requests"
            render={({ field, fieldState }) => (
              <PodProductsField
                value={field.value}
                onChange={field.onChange}
                products={products}
                error={fieldState.error?.message}
              />
            )}
          />
        </SurfaceCard>
      )}
    </YStack>
  );
}
