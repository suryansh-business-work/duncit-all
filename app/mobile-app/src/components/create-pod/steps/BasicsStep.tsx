import { Controller } from 'react-hook-form';
import { YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { HashtagChipsField } from '../HashtagChipsField';
import { PodBasicsCards } from '../PodBasicsCards';
import {
  DETAILS_EXTRA_FIELDS,
  anyFieldFailed,
  coverCategoryName,
  detailsExtrasFilled,
} from '@duncit/utils';
import { hostCategoryKeyOf } from '../create-pod.form';
import { ChipArrayField } from '../ChipArrayField';
import { MoreOptionsSection } from '../MoreOptionsSection';
import { OptionalSettingsCards } from '../OptionalSettingsCards';
import { ReelEngagementNotice } from '../ReelEngagementNotice';
import { ReelUploadField } from '../ReelUploadField';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodForm, CreatePodHostCategory } from '../create-pod.types';

const POD_BASICS = {
  title: 'pod_title',
  description: 'pod_description',
  media: 'media_text',
} as const;

interface Props {
  form: CreatePodForm;
  hostCategories: CreatePodHostCategory[];
}

/** Details' fields — cover media, title, description and the required "what
 * this pod offers" list. Hashtags, more info, perks and the optional Pod Reel
 * wait under More options. mWeb twin. */
export function BasicsStep({ form, hostCategories }: Readonly<Props>) {
  const {
    control,
    watch,
    formState: { errors },
  } = form;
  const { t } = useTranslation();
  // Read once, not watched: it only decides how More options first opens.
  const extrasFilled = detailsExtrasFilled(form.getValues());
  const extrasFailed = anyFieldFailed(errors, DETAILS_EXTRA_FIELDS);
  // The host picked the category on step 1, and the server already
  // denormalised its name onto the host record — so the cover picker can open on
  // a search for it without another query. `coverCategoryName` falls back to the
  // parent levels, because a host whose sub-category name was never denormalised
  // would otherwise open the picker on a blank search.
  const categoryKey = watch('host_category_key');
  const subCategoryName = coverCategoryName(
    hostCategories.find((category) => hostCategoryKeyOf(category) === categoryKey),
  );
  return (
    <YStack gap={16}>
      <PodBasicsCards
        control={control}
        names={POD_BASICS}
        subCategoryName={subCategoryName}
        mediaFirst
        placeholders
      />
      <SurfaceCard gap={16}>
        <Controller
          control={control}
          name="what_this_pod_offers"
          render={({ field, fieldState }) => (
            <ChipArrayField
              label={t('mweb.createPod.offersLabel')}
              required
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              placeholder={t('mweb.createPod.offersPlaceholder')}
              testID="create-pod-offers"
            />
          )}
        />
      </SurfaceCard>
      <MoreOptionsSection
        testID="create-pod-details-more"
        hint={t('mweb.createPod.moreOptionsDetailsHint')}
        defaultOpen={extrasFilled}
        forceOpen={extrasFailed}
      >
        <SurfaceCard>
          <HashtagChipsField form={form} />
        </SurfaceCard>
        <OptionalSettingsCards form={form} />
        <Controller
          control={control}
          name="reel_url"
          render={({ field }) => (
            // The nudge reads from outside the collapsed card, so it lives beside
            // the field rather than inside it, and clears once a reel is added.
            <YStack gap={16}>
              {field.value ? null : <ReelEngagementNotice />}
              <ReelUploadField value={field.value} onChange={field.onChange} />
            </YStack>
          )}
        />
      </MoreOptionsSection>
    </YStack>
  );
}
