import { Text, YStack } from 'tamagui';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { venueSetupNoteKey, venueSetupRows } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueSetupProgress } from '@/hooks/useVenueSetupProgress';
import type { RootStackParamList } from '@/navigation/types';
import { VenueSetupRow } from './VenueSetupRow';

/**
 * The owner's checklist on the venue dashboard — the member app's and Venue
 * Studio's: how much of the venue is set up and each part with what it lacks,
 * shown until everything is filled. mWeb twin: VenueSetupCard in
 * @duncit/availability-calendar (rule 27).
 */
export function VenueSetupCard({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const progress = useVenueSetupProgress(venueId);
  if (!progress || progress.percent >= 100) return null;
  const percent = t('venueSettings.progress.percent', { vars: { percent: progress.percent } });
  return (
    <SurfaceCard gap={12} testID="venue-setup-card">
      <Text role="heading" fontSize={17} fontWeight="700" color="$color">
        {t('venueSettings.progress.title')}
      </Text>
      <YStack gap={8}>
        <YStack
          testID="venue-setup-bar"
          role="progressbar"
          aria-label={percent}
          height={8}
          borderRadius={4}
          backgroundColor="$borderColor"
          overflow="hidden"
        >
          <YStack
            height={8}
            borderRadius={4}
            width={`${progress.percent}%`}
            backgroundColor={progress.ready ? '$success' : '$warning'}
          />
        </YStack>
        <Text fontSize={13} fontWeight="700" color="$color">
          {percent}
        </Text>
        <Text fontSize={13} color="$muted">
          {t(venueSetupNoteKey(progress))}
        </Text>
      </YStack>
      {venueSetupRows(progress).map((row) => (
        <VenueSetupRow
          key={row.key}
          row={row}
          onPress={() => navigation.navigate(row.target.route)}
        />
      ))}
    </SurfaceCard>
  );
}
