import { useEffect, useRef } from 'react';
import { useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { venueCameraChannels } from '@duncit/forms/schemas';
import {
  VENUE_STREAM_PATHS,
  VENUE_STREAM_QUALITIES,
  venueStreamForm,
  venueStreamPath,
  type VenueStreamBrand,
  type VenueStreamQuality,
} from '@duncit/utils';

import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { VenueCameraKind } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import type { AddCameraValues } from './cameraCopy';

const FILL = { shouldValidate: true, shouldDirty: true } as const;
const OTHER = 'OTHER';

/**
 * The camera's maker and "Main or Sub", instead of a stream path typed by
 * hand: picking one fills the path field below. Both are read back from that
 * path, so a typed, scanned or saved path shows as what it is, and an unknown
 * one as Other. A recorder's path follows the (first) channel typed.
 */
export function StreamChoice({
  control,
  setValue,
  kind,
}: Readonly<{
  control: Control<AddCameraValues>;
  setValue: UseFormSetValue<AddCameraValues>;
  kind: VenueCameraKind;
}>) {
  const { t } = useTranslation();
  const [path, channel] = useWatch({ control, name: ['path', 'channel'] });
  const recorder = kind === VenueCameraKind.NvrChannel;
  const {
    brands,
    known,
    channel: first,
    moved,
  } = venueStreamForm(path, recorder, venueCameraChannels(channel));
  const lastFirst = useRef(first);
  useEffect(() => {
    if (lastFirst.current === first) return;
    lastFirst.current = first;
    if (moved) setValue('path', moved, FILL);
  }, [first, moved, setValue]);

  const fill = (brand: VenueStreamBrand, quality: VenueStreamQuality) =>
    setValue('path', venueStreamPath(brand, quality, first), FILL);
  const pickBrand = (brand: VenueStreamBrand | typeof OTHER) => {
    if (brand === OTHER) setValue('path', '', FILL);
    else fill(brand, known?.quality ?? 'SUB');
  };
  return (
    <YStack gap={12}>
      <StatementChoice<VenueStreamBrand | typeof OTHER>
        testID="venue-smart-camera-brand"
        label={t('venueSmartCameras.cameras.form.brand')}
        options={[
          ...brands.map((brand) => ({
            value: brand,
            label: t(VENUE_STREAM_PATHS[brand].labelKey),
          })),
          { value: OTHER, label: t('venueSmartCameras.cameras.form.brandOther') },
        ]}
        value={known?.brand ?? OTHER}
        onChange={pickBrand}
      />
      {known ? (
        <YStack gap={6}>
          <StatementChoice<VenueStreamQuality>
            testID="venue-smart-camera-stream"
            label={t('venueSmartCameras.cameras.form.stream')}
            options={VENUE_STREAM_QUALITIES.map(({ quality, labelKey }) => ({
              value: quality,
              label: t(labelKey),
            }))}
            value={known.quality}
            onChange={(quality) => fill(known.brand, quality)}
          />
          <Text fontSize={13} color="$muted">
            {t('venueSmartCameras.cameras.form.streamHint')}
          </Text>
        </YStack>
      ) : null}
    </YStack>
  );
}
