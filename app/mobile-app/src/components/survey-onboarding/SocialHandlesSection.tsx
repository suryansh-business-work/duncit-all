import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { FontAwesome6, MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { brandSocialLinkLabel, brandSocialName, brandSocialTooltip } from '@duncit/i18n';
import { socialHandleLinks, type SocialHandles } from '@duncit/onboarding';
import { visibleBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';

import { BRAND_SOCIAL_GLYPHS } from '@/components/BrandSocialRow';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  /** `onboardingIntro.social_handles` — null until the intro query answers. Only its website is drawn. */
  handles: SocialHandles | null;
  /** `brandSocialLinks`, read with the intro. */
  brandLinks: readonly BrandSocialLink[];
}

interface Chip {
  key: string;
  url: string;
  name: string;
  label: string;
  hint?: string;
  icon: ReactNode;
}

/**
 * "Social Media Handles" at the foot of each onboarding survey phase: Duncit's
 * profiles switched on in Marketing › Social Accounts › Profile Links, in
 * display order, then the website set in Onboarding > Onboarding Intro. Renders
 * nothing when there is no link. mWeb twin: pages/survey-gate/SocialHandlesSection.
 */
export function SocialHandlesSection({ handles, brandLinks }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const chips: Chip[] = visibleBrandSocialLinks(brandLinks).map((link) => ({
    key: link.platform.toLowerCase(),
    url: link.url,
    name: brandSocialName(t, link.platform),
    label: brandSocialLinkLabel(t, link.platform),
    hint: brandSocialTooltip(t, link.platform, link.tooltip),
    icon: <FontAwesome6 name={BRAND_SOCIAL_GLYPHS[link.platform]} brand size={18} color={color} />,
  }));
  for (const link of socialHandleLinks(handles)) {
    if (link.key !== 'website_url') continue;
    const name = t('mweb.socialHandles.website');
    chips.push({
      key: link.key,
      url: link.url,
      name,
      label: t('mweb.socialHandles.opensInNewTab', { vars: { name } }),
      icon: <MaterialIcons name="language" size={20} color={color} />,
    });
  }
  if (chips.length === 0) return null;

  return (
    <SurfaceCard testID="onboarding-social-handles" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="600" color="$color">
        {t('mweb.socialHandles.title')}
      </Text>
      <XStack flexWrap="wrap" gap={8}>
        {chips.map((chip) => (
          <XStack
            key={chip.key}
            testID={`onboarding-social-${chip.key}`}
            role="link"
            aria-label={chip.label}
            accessibilityHint={chip.hint}
            tabIndex={0}
            onPress={() => fireAndForget(Linking.openURL(chip.url))}
            minHeight={44}
            alignItems="center"
            gap={8}
            paddingHorizontal={14}
            borderRadius={999}
            borderWidth={1}
            borderColor="$borderColor"
            pressStyle={PRESS_STYLE.control}
          >
            {chip.icon}
            <Text fontSize={14} fontWeight="600" color="$color">
              {chip.name}
            </Text>
          </XStack>
        ))}
      </XStack>
    </SurfaceCard>
  );
}
