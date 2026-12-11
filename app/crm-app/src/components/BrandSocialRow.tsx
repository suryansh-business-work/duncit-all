import { Linking } from 'react-native';
import { FontAwesome6 } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { brandSocialLinkLabel, brandSocialTitle, brandSocialTooltip } from '@duncit/i18n';
import { fireAndForget, logs } from '@duncit/logs';
import type { BrandSocialPlatform } from '@duncit/utils';

import { MOBILE } from '@/constants/design';
import { useBrandSocialLinks } from '@/features/brand-social/useBrandSocialLinks';
import { useTranslation } from '@/hooks/useTranslation';

/** The Font Awesome 6 brand mark for each network; every name is in the installed glyph map's `brands` set. */
const GLYPHS: Readonly<Record<BrandSocialPlatform, string>> = {
  FACEBOOK: 'facebook',
  INSTAGRAM: 'instagram',
  YOUTUBE: 'youtube',
  THREADS: 'threads',
  X: 'x-twitter',
  SNAPCHAT: 'snapchat',
  LINKEDIN: 'linkedin',
  WHATSAPP: 'whatsapp',
  TELEGRAM: 'telegram',
  PINTEREST: 'pinterest',
};

interface Props {
  testID?: string;
}

/**
 * "Follow Duncit", as the CRM portal's profile menu shows it: one round icon
 * button per profile switched on in Marketing › Social Accounts › Profile
 * Links, in display order. Draws nothing while loading, when the list is empty
 * or when it cannot be read; it sits at the foot of a screen, so appearing late
 * moves nothing above it.
 */
export function BrandSocialRow({ testID = 'brand-social' }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { links } = useBrandSocialLinks();
  if (links.length === 0) return null;

  return (
    <YStack gap="$1.5" testID={testID}>
      <Text color="$muted" fontSize="$2" fontWeight="700" paddingHorizontal="$3" role="heading">
        {brandSocialTitle(t)}
      </Text>
      <XStack flexWrap="wrap" gap="$2" paddingHorizontal="$2">
        {links.map((link) => (
          <XStack
            key={link.platform}
            testID={`${testID}-${link.platform.toLowerCase()}`}
            role="link"
            aria-label={brandSocialLinkLabel(t, link.platform)}
            accessibilityHint={brandSocialTooltip(t, link.platform, link.tooltip)}
            tabIndex={0}
            onPress={() =>
              fireAndForget(
                Linking.openURL(link.url),
                logs.crmApp,
                'crm-app/BrandSocialRow',
                'openURL',
              )
            }
            width={MOBILE.touch}
            height={MOBILE.touch}
            borderRadius={MOBILE.touch / 2}
            alignItems="center"
            justifyContent="center"
            backgroundColor="$surface"
            borderWidth={1}
            borderColor="$borderColor"
            pressStyle={{ backgroundColor: '$hover' }}
          >
            <FontAwesome6
              name={GLYPHS[link.platform]}
              brand
              size={MOBILE.iconSm}
              color={theme.color?.val}
            />
          </XStack>
        ))}
      </XStack>
    </YStack>
  );
}
