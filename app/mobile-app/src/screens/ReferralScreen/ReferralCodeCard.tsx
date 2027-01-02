import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { IconDisc } from '@/components/account/IconDisc';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { MyReferral } from '@/hooks/useReferral';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  referral: MyReferral;
  onCopyCode: () => void;
  onCopyLink: () => void;
}

/** What referring is worth, then my code and the two ways to copy it. Sharing
 * is the screen's pinned action. mWeb twin: pages/referral-page/ReferralCodeCard. */
export function ReferralCodeCard({ referral, onCopyCode, onCopyLink }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const coins =
    referral.coins_per_referral > 0
      ? t('mweb.referral.bothEarn', { vars: { coins: referral.coins_per_referral } })
      : null;

  return (
    <YStack gap={spacing.sectionGap}>
      {coins || referral.gift_description ? (
        <SurfaceCard testID="referral-hero" padding={20} gap={12} alignItems="center">
          <IconDisc icon="card-giftcard" size={56} />
          {coins ? (
            <Text
              testID="referral-coins"
              role="heading"
              fontSize={20}
              fontWeight="700"
              color="$color"
              textAlign="center"
            >
              {coins}
            </Text>
          ) : null}
          {referral.gift_description ? (
            <Text
              testID="referral-gift"
              fontSize={14}
              fontWeight="500"
              color="$color"
              textAlign="center"
            >
              {referral.gift_description}
            </Text>
          ) : null}
        </SurfaceCard>
      ) : null}

      {/* A code survives being read out loud; a link does the typing for
          whoever receives it. */}
      <SurfaceCard padding={20} gap={16} alignItems="center">
        <Text fontSize={12} fontWeight="600" color="$muted">
          {t('mweb.referral.yourCode')}
        </Text>
        <Text
          testID="referral-code"
          fontSize={24}
          fontWeight="700"
          letterSpacing={4}
          color="$color"
          textAlign="center"
        >
          {referral.code}
        </Text>
        <XStack gap={8} alignSelf="stretch">
          <YStack flex={1}>
            <DuncitButton
              testID="referral-copy-code"
              label={t('mweb.referral.copyCode')}
              variant="soft"
              tone="neutral"
              size="lg"
              fullWidth
              icon={<MaterialIcons name="content-copy" size={18} color={color} />}
              onPress={onCopyCode}
            />
          </YStack>
          <YStack flex={1}>
            <DuncitButton
              testID="referral-copy-link"
              label={t('mweb.referral.copyLink')}
              variant="soft"
              tone="neutral"
              size="lg"
              fullWidth
              icon={<MaterialIcons name="link" size={18} color={color} />}
              onPress={onCopyLink}
            />
          </YStack>
        </XStack>
      </SurfaceCard>
    </YStack>
  );
}
