import { Controller, type Control, type UseFormSetValue } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { VENUE_CAMERA_TEXT_MAX } from '@duncit/forms/schemas';
import { isVenueNetworkCameraKind } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { FormTextField } from '@/components/FormTextField';
import { VenueCameraPurpose } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { ThisPhoneCameraEntry } from '@/venueSmart/cameras/ThisPhoneCameraEntry';

import { ChoiceRows, type ChoiceRowOption } from '../devices/ChoiceRows';
import type { AddCameraKind, AddCameraValues } from './cameraCopy';
import { DevicePicker } from './DevicePicker';
import { NetworkFields } from './NetworkFields';

/**
 * Step one: what kind of camera. "This phone" explains where it is set up
 * instead: Venue Studio films with a phone. The Duncit app adds the way to get
 * Venue Studio; Venue Studio adds its own "Count with this phone" instead
 * (ThisPhoneCameraEntry), so the phone is never sent to itself.
 */
export function KindStep({
  options,
  value,
  onChange,
}: Readonly<{
  options: readonly ChoiceRowOption<AddCameraKind>[];
  value: AddCameraKind | null;
  onChange: (kind: AddCameraKind) => void;
}>) {
  const { t } = useTranslation();
  return (
    <YStack gap={12}>
      <ChoiceRows
        testID="venue-smart-camera-kind"
        label={t('venueSmartCameras.cameras.add.kindQuestion')}
        options={options}
        value={value}
        onChange={onChange}
      />
      {value === 'THIS_PHONE' ? (
        <>
          <Text testID="venue-smart-camera-this-phone" role="status" fontSize={14} color="$color">
            {t('venueSmartCameras.cameras.add.thisPhoneHowTo')}
          </Text>
          <ThisPhoneCameraEntry />
        </>
      ) : null}
    </YStack>
  );
}

/** Step two: what the camera watches; nothing to pick while counting is off. */
export function PurposeStep({
  options,
  value,
  onChange,
}: Readonly<{
  options: readonly ChoiceRowOption<VenueCameraPurpose>[];
  value: VenueCameraPurpose | null;
  onChange: (purpose: VenueCameraPurpose) => void;
}>) {
  const { t } = useTranslation();
  if (options.length === 0) {
    return (
      <EmptyState
        testID="venue-smart-camera-purpose-off"
        icon="toggle-off"
        title={t('venueSmartCameras.cameras.add.countingOff')}
        hint={t('venueSmart.off.body')}
      />
    );
  }
  return (
    <ChoiceRows
      testID="venue-smart-camera-purpose"
      label={t('venueSmartCameras.cameras.add.purposeQuestion')}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
}

/** Step three: its name, its door (a door camera), the device that runs it and, for a network camera, where it is. */
export function DetailsStep({
  control,
  setValue,
  venueId,
  kind,
  purpose,
}: Readonly<{
  control: Control<AddCameraValues>;
  setValue: UseFormSetValue<AddCameraValues>;
  venueId: string;
  kind: AddCameraKind | null;
  purpose: VenueCameraPurpose | null;
}>) {
  const { t } = useTranslation();
  const network = isVenueNetworkCameraKind(kind);
  return (
    <YStack gap={14}>
      <FormTextField
        control={control}
        name="name"
        label={t('venueSmartCameras.cameras.form.name')}
        hint={t('venueSmartCameras.cameras.form.nameHint')}
        maxLength={VENUE_CAMERA_TEXT_MAX}
        required
      />
      {purpose === VenueCameraPurpose.Entry ? (
        <FormTextField
          control={control}
          name="door"
          label={t('venueSmartCameras.cameras.form.door')}
          hint={t('venueSmartCameras.cameras.form.doorHint')}
          maxLength={VENUE_CAMERA_TEXT_MAX}
        />
      ) : null}
      <Controller
        control={control}
        name="device_id"
        render={({ field, fieldState }) => (
          <DevicePicker
            venueId={venueId}
            labelKey={
              network
                ? 'venueSmartCameras.cameras.form.runsOn'
                : 'venueSmartCameras.cameras.form.filmsWith'
            }
            value={field.value}
            onChange={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      {network ? <NetworkFields control={control} setValue={setValue} kind={kind} adding /> : null}
    </YStack>
  );
}
