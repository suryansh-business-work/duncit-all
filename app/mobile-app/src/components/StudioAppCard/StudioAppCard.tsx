import { Linking } from 'react-native';
import { FontAwesome6 } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import type { StudioAppStore, StudioAppTarget } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useStudioAppPromo } from '@/hooks/useStudioAppPromo';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Each store's Font Awesome 6 brand mark (in the installed glyph map's `brands` set). */
const STORE_GLYPH: Readonly<Record<StudioAppStore, string>> = {
  PLAY: 'google-play',
  APP_STORE: 'apple',
};

interface Props {
  target: StudioAppTarget;
  testID?: string;
}

/**
 * "Get the <app> app": the studio app for this screen — its store name, what
 * it is for, and a Google Play and/or App Store button that opens the store.
 * Draws nothing while loading, on a failure, when the app is on no store yet,
 * or inside a studio app build. It sits at the foot of the screen, so a late
 * answer moves nothing above it. mWeb twin: components/StudioAppCard.
 */
export function StudioAppCard({ target, testID = 'studio-app-card' }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const promo = useStudioAppPromo(target);
  if (!promo) return null;

  return (
    <SurfaceCard testID={testID} gap="$2">
      <Text role="heading" fontSize="$5" fontWeight="700" color="$color">
        {t('studioMenu.getApp.title', { vars: { name: promo.name } })}
      </Text>
      <Text fontSize="$3" color="$muted">
        {t(promo.aboutKey)}
      </Text>
      <XStack gap="$2" flexWrap="wrap" marginTop="$1">
        {promo.links.map((link) => (
          <DuncitButton
            key={link.store}
            testID={`${testID}-${link.store.toLowerCase()}`}
            label={t(link.labelKey)}
            variant="outline"
            size="sm"
            icon={<FontAwesome6 name={STORE_GLYPH[link.store]} brand size={16} color={color} />}
            onPress={() => fireAndForget(Linking.openURL(link.url))}
          />
        ))}
      </XStack>
    </SurfaceCard>
  );
}
