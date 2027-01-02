import { useFormState, useWatch, type UseFormReturn } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  categoryLimitOf,
  pickVenueLocation,
  type RegisterVenueValues,
  type VenueLocationValues,
} from '@duncit/forms/schemas';

import { FieldLabel } from '@/components/Field';
import { FormTextField } from '@/components/FormTextField';
import { LocationPickerField } from '@/components/LocationPickerField/LocationPickerField';
import { MapEmbed } from '@/components/MapEmbed';
import { FoodDishVideos } from '@/components/venue-food-desk/menu/FoodDishVideos';
import type { RegistrationRecord } from '@/hooks/useVenueRegistration';
import { useTranslation } from '@/hooks/useTranslation';
import { VenueCategoryRows } from './VenueCategoryRows';
import { VenueImages } from './VenueImages';

interface Props extends Pick<RegistrationRecord, 'locations' | 'config'> {
  form: UseFormReturn<RegisterVenueValues, unknown, RegisterVenueValues>;
  /** After approval the name, categories and address are fixed; the rest stays open. */
  locked: boolean;
}

/** Name, description, pictures, videos, categories and address. Web twin: VenueDetailsSection. */
export function DetailsSection({ form, locations, config, locked }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, setValue, getValues } = form;
  const values = useWatch({ control }) as RegisterVenueValues;
  const { errors } = useFormState({ control });
  const hintOf = (key: string) =>
    t(
      locked
        ? 'partners.registerVenuePage.lockedAfterApproval'
        : `partners.registerVenuePage.hints.${key}`,
    );
  const locationError = errors.country?.message ?? errors.state?.message ?? errors.city?.message;
  const videoLimit = config.venue_video_limit;

  const pickLocation = (locationId: string, locality: string) => {
    const next = pickVenueLocation(locations, locationId, locality);
    const shouldValidate = Boolean(locationError ?? errors.locality);
    for (const key of Object.keys(next) as (keyof VenueLocationValues)[]) {
      setValue(key, next[key], { shouldDirty: true, shouldValidate });
    }
  };
  const setVideos = (videos: string[]) => setValue('videos', videos, { shouldDirty: true });

  return (
    <YStack gap={spacing.fieldField}>
      <FormTextField
        control={control}
        name="venue_name"
        label={t('partners.registerVenuePage.venueName')}
        hint={hintOf('name')}
        editable={!locked}
        required
      />
      <FormTextField
        control={control}
        name="description"
        label={t('partners.registerVenuePage.venueDescription')}
        hint={t('partners.registerVenuePage.hints.description')}
        multiline
        numberOfLines={4}
        required
      />
      <VenueImages
        cover={values.cover_image_url}
        coverError={errors.cover_image_url?.message}
        gallery={values.gallery}
        onCover={(url) =>
          setValue('cover_image_url', url, { shouldDirty: true, shouldValidate: true })
        }
        onGalleryAdd={(url) =>
          setValue('gallery', [...new Set([...getValues('gallery'), url])], { shouldDirty: true })
        }
        onGalleryRemove={(url) =>
          setValue(
            'gallery',
            getValues('gallery').filter((item) => item !== url),
            { shouldDirty: true },
          )
        }
      />
      <FoodDishVideos
        testID="venue-videos"
        name={values.venue_name}
        videos={values.videos}
        onChange={setVideos}
        limit={videoLimit}
        error={errors.videos?.message}
      />
      <VenueCategoryRows form={form} locked={locked} max={categoryLimitOf(config)} />
      <FormTextField
        control={control}
        name="address_line1"
        label={t('partners.common.addressLine1')}
        hint={hintOf('address1')}
        autoComplete="street-address"
        editable={!locked}
        required
      />
      <FormTextField
        control={control}
        name="address_line2"
        label={t('partners.common.addressLine2')}
        hint={hintOf('address2')}
        editable={!locked}
      />
      {locked ? (
        <YStack gap={spacing.labelField}>
          <FieldLabel label={t('partners.registerVenuePage.location')} testID="venue-location" />
          <Text testID="venue-location-locked" fontSize={14} fontWeight="600" color="$color">
            {[values.locality, values.city, values.state, values.country]
              .filter(Boolean)
              .join(', ')}
          </Text>
          <Text fontSize={12} color="$muted">
            {t('partners.registerVenuePage.lockedAfterApproval')}
          </Text>
        </YStack>
      ) : (
        <LocationPickerField
          locationId={values.location_id}
          locality={values.locality}
          onChange={pickLocation}
          error={locationError ?? errors.locality?.message}
          required
          testID="venue"
          copy={{
            label: t('partners.registerVenuePage.location'),
            hint: t('partners.registerVenuePage.hints.location'),
            placeholder: t('clubForm.basicSection.cityPlaceholder'),
            change: t('clubForm.basicSection.changeCity'),
            cityAria: (city) => t('clubForm.basicSection.cityAria', { vars: { city } }),
            locality: t('clubForm.basicSection.locality'),
            anyLocality: t('clubForm.basicSection.anyLocality'),
            noLocalities: t('clubForm.basicSection.noLocalities'),
          }}
        />
      )}
      {values.city ? (
        <MapEmbed
          query={[
            values.address_line1,
            values.address_line2,
            values.locality,
            values.city,
            values.state,
            values.postal_code,
            values.country,
          ]
            .filter(Boolean)
            .join(', ')}
        />
      ) : null}
    </YStack>
  );
}
