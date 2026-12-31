import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import type { VenueCameraPurpose } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { purposeOptions } from '@/venueSmart/cameras/cameraCopy';
import type { ThisPhoneCameraEntryProps } from '../../../mobile-app/src/venueSmart/cameras/ThisPhoneCameraEntry';
import { ChoiceRows } from '@/venueSmart/devices/ChoiceRows';
import { ActionError } from '@/venueSmart/devices/LoadStates';
import { useVenueSmartFlags } from '@/venueSmart/shared/useVenueSmartFlags';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { useThisPhoneAsCamera } from '../venueSmart/device/useThisPhoneAsCamera';

/*
  What `@/venueSmart/cameras/ThisPhoneCameraEntry` means inside Venue Studio
  (metro, jest and tsconfig point that one specifier here): under "This phone"
  in Add a camera, what it should watch and one tap that turns the phone into
  that camera — no code to type into itself. Only while phone cameras are on.
*/
export function ThisPhoneCameraEntry({ venueId }: Readonly<ThisPhoneCameraEntryProps>) {
  const { t } = useStudioCopy();
  const { onPrimary } = useThemeColors();
  const isOn = useVenueSmartFlags();
  const options = purposeOptions(t, isOn);
  const [chosen, setChosen] = useState<VenueCameraPurpose | null>(null);
  const picked = chosen ?? options[0]?.value;
  const { busy, error, start } = useThisPhoneAsCamera(venueId);
  if (!isOn(VENUE_SMART_FLAGS.PHONE_CAMERAS) || !picked) return null;
  return (
    <YStack gap={16}>
      <ChoiceRows
        testID="venue-smart-this-phone-purpose"
        label={t('venueSmartCameras.cameras.add.purposeQuestion')}
        options={options}
        value={picked}
        onChange={setChosen}
      />
      <Text fontSize={14} color="$muted">
        {t('venueSmartCameras.cameras.add.thisPhoneNote')}
      </Text>
      <ActionError message={error} testID="venue-smart-camera-count-here-error" />
      <DuncitButton
        testID="venue-smart-camera-count-here"
        label={t('venueSmartCameras.cameras.add.thisPhoneStart')}
        icon={<MaterialIcons name="videocam" size={20} color={onPrimary} />}
        size="lg"
        fullWidth
        loading={busy}
        onPress={() => start(picked)}
      />
    </YStack>
  );
}
