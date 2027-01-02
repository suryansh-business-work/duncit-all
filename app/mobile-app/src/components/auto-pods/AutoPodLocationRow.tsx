import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack } from 'tamagui';
import type { AutoPodLabels } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { LocationDialog } from '@/components/LocationDialog';
import { useLocations } from '@/hooks/useLocations';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  labels: AutoPodLabels;
}

/**
 * The city pill at the top of every Auto Pod queue: "Bengaluru · Change",
 * opening the same picker the header uses, against the same store — so the
 * header chip and this pill can never disagree. No city selected reads as every
 * city.
 *
 * For a host this is more than a filter: an offer nobody has enrolled in yet
 * takes its city from whatever is chosen here when they assign themselves.
 *
 * The Tamagui twin of mWeb's AutoPodLocationBar (rule 27).
 */
export function AutoPodLocationRow({ labels }: Readonly<Props>) {
  const { cityLabel } = useLocations();
  const { color: ink } = useThemeColors();
  const [open, setOpen] = useState(false);
  const text = `${cityLabel || labels.allLocations} · ${labels.changeLocation}`;

  return (
    <XStack testID="auto-pods-location-row" alignSelf="flex-start">
      <DuncitButton
        testID="auto-pods-change-location"
        label={text}
        accessibilityLabel={`${labels.locationLabel}: ${text}`}
        variant="soft"
        tone="neutral"
        icon={<MaterialIcons name="place" size={18} color={ink} />}
        onPress={() => setOpen(true)}
      />
      <LocationDialog open={open} onClose={() => setOpen(false)} />
    </XStack>
  );
}
