import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import {
  canWatchVenueCameraAgain,
  isVenueLiveWaiting,
  VENUE_LIVE_PATH_KEY,
  VENUE_LIVE_STATUS_KEY,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { LivePicture } from './LivePicture';
import { useLiveCamera } from './useLiveCamera';

/** A phone's picture stands upright: the frame before the first one arrives. */
const FIRST_ASPECT = 3 / 4;

/** How the pictures come, on the picture: a dot, "Live" and "Same Wi-Fi" or "Over the internet". */
function LiveBadge({ text, wifi }: Readonly<{ text: string; wifi: boolean }>) {
  const { success } = useThemeColors();
  return (
    <XStack
      testID="venue-smart-live-path"
      position="absolute"
      top={10}
      left={10}
      gap={6}
      alignItems="center"
      paddingHorizontal={10}
      paddingVertical={5}
      borderRadius={999}
      backgroundColor="$surface"
    >
      <MaterialIcons name={wifi ? 'wifi' : 'public'} size={14} color={success} />
      <Text fontSize={12} fontWeight="700" color="$color">
        {text}
      </Text>
    </XStack>
  );
}

/**
 * One camera's live picture from the phone that runs it, or the one line on
 * why there is none yet. Nothing is recorded.
 */
export function LiveStage({ cameraId, name }: Readonly<{ cameraId: string; name: string }>) {
  const { t } = useTranslation();
  const { soft, accent, muted } = useThemeColors();
  const { view, picture, again } = useLiveCamera(cameraId);
  const [aspect, setAspect] = useState(FIRST_ASPECT);
  const path = view.status === 'live' ? view.path : null;
  const line = t(path ? VENUE_LIVE_PATH_KEY[path] : VENUE_LIVE_STATUS_KEY[view.status]);
  return (
    <YStack gap={12}>
      <View
        testID="venue-smart-live-stage"
        accessible
        // One element to a screen reader, so its name also says how it goes.
        accessibilityLabel={`${t('venueSmartCameras.live.picture', { vars: { name } })}. ${line}`}
        style={{
          width: '100%',
          aspectRatio: aspect,
          borderRadius: radii.xs,
          overflow: 'hidden',
          backgroundColor: soft,
        }}
      >
        {path && picture ? <LivePicture uri={picture} onAspect={setAspect} /> : null}
        {path ? (
          <LiveBadge text={line} wifi={path === 'LAN'} />
        ) : (
          <YStack flex={1} alignItems="center" justifyContent="center" gap={10} padding={24}>
            {isVenueLiveWaiting(view.status) ? (
              <ActivityIndicator color={accent} />
            ) : (
              <MaterialIcons name="videocam-off" size={36} color={muted} />
            )}
            <Text
              testID="venue-smart-live-status"
              role="status"
              aria-live="polite"
              fontSize={14}
              color="$color"
              textAlign="center"
            >
              {line}
            </Text>
          </YStack>
        )}
      </View>
      {canWatchVenueCameraAgain(view.status) ? (
        <DuncitButton
          testID="venue-smart-live-again"
          label={t('venueSmartCameras.live.again')}
          variant="outline"
          fullWidth
          onPress={again}
        />
      ) : null}
    </YStack>
  );
}
