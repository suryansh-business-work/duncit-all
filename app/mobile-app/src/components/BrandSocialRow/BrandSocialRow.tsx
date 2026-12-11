import { Linking } from 'react-native';
import { FontAwesome6 } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { brandSocialLinkLabel, brandSocialTitle, brandSocialTooltip } from '@duncit/i18n';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useBrandSocialLinks } from '@/hooks/useBrandSocialLinks';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { BRAND_SOCIAL_GLYPHS } from './brandSocialGlyphs';

interface Props {
  testID?: string;
}

/**
 * "Follow Duncit": one round icon button per profile switched on in Marketing ›
 * Social Accounts › Profile Links, in display order. Draws nothing while the
 * list loads, when it is empty or when it cannot be read — it sits at the foot
 * of a screen, so appearing late moves nothing above it.
 */
export function BrandSocialRow({ testID = 'brand-social' }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const { links } = useBrandSocialLinks();
  if (links.length === 0) return null;

  return (
    <SurfaceCard testID={testID} gap={12}>
      <Text role="heading" fontSize={16} fontWeight="600" color="$color">
        {brandSocialTitle(t)}
      </Text>
      <XStack flexWrap="wrap" gap={8}>
        {links.map((link) => (
          <XStack
            key={link.platform}
            testID={`${testID}-${link.platform.toLowerCase()}`}
            role="link"
            aria-label={brandSocialLinkLabel(t, link.platform)}
            accessibilityHint={brandSocialTooltip(t, link.platform, link.tooltip)}
            tabIndex={0}
            onPress={() => fireAndForget(Linking.openURL(link.url))}
            width={44}
            height={44}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            borderWidth={1}
            borderColor="$borderColor"
            pressStyle={PRESS_STYLE.control}
          >
            <FontAwesome6 name={BRAND_SOCIAL_GLYPHS[link.platform]} brand size={18} color={color} />
          </XStack>
        ))}
      </XStack>
    </SurfaceCard>
  );
}
