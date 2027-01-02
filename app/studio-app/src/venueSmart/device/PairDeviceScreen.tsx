import { ScrollView } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { spacing } from '@duncit/auth-tokens';
import { venuePairingCode } from '@duncit/utils';

import { StackScreen } from '@/components/StackScreen';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { PairCodeStep } from './PairCodeStep';
import { PairReviewStep } from './PairReviewStep';
import type { DeviceStackParamList } from './routes';
import { usePairing } from './usePairing';

/**
 * "Use as a venue device": type the code from the owner's phone (or open the
 * QR's link, which fills it in and checks it), see what it joins, then Join or
 * Decline. Joining turns this phone into the venue device straight away.
 */
export function PairDeviceScreen() {
  const { t } = useStudioCopy();
  const { params } = useRoute<RouteProp<DeviceStackParamList, 'PairDevice'>>();
  const initialCode = venuePairingCode(params?.code);
  const pairing = usePairing(initialCode);
  return (
    <StackScreen title={t('venueSmart.device.pair.title')} testID="pair-device-screen">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: spacing.screen,
          paddingTop: 8,
          paddingBottom: 32,
        }}
      >
        {pairing.step.kind === 'review' ? (
          <PairReviewStep preview={pairing.step.preview} pairing={pairing} />
        ) : (
          <PairCodeStep initialCode={initialCode ?? ''} pairing={pairing} />
        )}
      </ScrollView>
    </StackScreen>
  );
}
