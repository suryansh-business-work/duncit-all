import { useState } from 'react';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import { DoneLine } from '../parts';
import type { ReviewLink } from './ReviewQrSection';

const QR_SIZE = 220;

/** The QR to print or show, its link, and Share / Copy link. */
export function ReviewQrResult({ link }: Readonly<{ link: ReviewLink }>) {
  const { t } = useTranslation();
  const { venue } = useMyVenues();
  const { accent } = useThemeColors();
  const [copied, setCopied] = useState(false);
  const action = useVenueSmartAction('shareReviewLink', t('venueReputation.common.failed'));

  const share = () =>
    fireAndForget(action.run(() => Share.share({ message: link.url, url: link.url })));
  const copy = async () => {
    const done = await action.run(async () => {
      await Clipboard.setStringAsync(link.url);
      return true;
    });
    setCopied(done === true);
  };

  return (
    <YStack gap={8} alignItems="center" testID="reputation-links-result">
      <YStack padding={8} borderRadius={16} backgroundColor="$background">
        <AppImage
          testID="reputation-links-qr"
          source={{ uri: link.qr_data_url }}
          resizeMode="contain"
          style={{ width: QR_SIZE, height: QR_SIZE }}
          accessibilityLabel={t('venueReputation.links.qrAlt', {
            vars: { venue: venue?.venue_name ?? '' },
          })}
        />
      </YStack>
      <Text
        testID="reputation-links-url"
        fontSize={13}
        color="$muted"
        selectable
        textAlign="center"
      >
        {link.url}
      </Text>
      <XStack gap={8} flexWrap="wrap" justifyContent="center">
        <DuncitButton
          testID="reputation-links-share"
          label={t('venueReputation.links.share')}
          variant="soft"
          tone="neutral"
          icon={<MaterialIcons name="share" size={18} color={accent} />}
          onPress={share}
        />
        <DuncitButton
          testID="reputation-links-copy"
          label={t('venueReputation.links.copy')}
          variant="outline"
          tone="neutral"
          icon={<MaterialIcons name="content-copy" size={18} color={accent} />}
          onPress={() => fireAndForget(copy())}
        />
      </XStack>
      <DoneLine
        message={copied ? t('venueReputation.links.copied') : null}
        testID="reputation-links-copied"
      />
      <ActionError message={action.error} testID="reputation-links-share-error" />
    </YStack>
  );
}
