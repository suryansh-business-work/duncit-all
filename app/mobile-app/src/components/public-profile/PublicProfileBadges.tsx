import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { BadgeArt } from '@/components/badges/BadgeArt';
import { DuncitDialog } from '@/components/DuncitDialog';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { UserBadge } from '@/hooks/usePublicProfile';
import { formatDate } from '@/utils/date-format';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RiseItem } from '@/animations/RiseItem';

/** Badge grid with a details sheet — RN twin of mWeb's PublicProfileBadges. */
export function PublicProfileBadges({ badges }: Readonly<{ badges: UserBadge[] }>) {
  const { t } = useTranslation();
  const { accent, color } = useThemeColors();
  const [active, setActive] = useState<UserBadge | null>(null);
  if (badges.length === 0) return null;

  return (
    <SurfaceCard testID="public-profile-badges" gap={12}>
      <XStack alignItems="baseline" gap={6}>
        <Text accessibilityRole="header" fontSize={17} fontWeight="600" color="$color">
          Badges
        </Text>
        <Text fontSize={12} fontWeight="500" color="$muted">
          ({badges.length})
        </Text>
      </XStack>
      <XStack flexWrap="wrap" gap={12}>
        {badges.map((item, index) => (
          <RiseItem key={item.id} index={index}>
            <YStack
              testID={`badge-${item.id}`}
              role="button"
              tabIndex={0}
              aria-label={item.badge?.title ?? 'Badge'}
              onPress={() => setActive(item)}
              width={72}
              alignItems="center"
              gap={4}
              pressStyle={PRESS_STYLE.control}
            >
              <BadgeArt uri={item.badge?.image_url} width={56} iconColor={accent} />
              <Text fontSize={13} fontWeight="600" color="$color" numberOfLines={1}>
                {item.badge?.title}
              </Text>
            </YStack>
          </RiseItem>
        ))}
      </XStack>

      {/* On DuncitDialog because `badge.description` is server free text: the
          sheet had no height cap and no scroller, so a long citation pushed the
          Close button off the bottom of the screen. */}
      <DuncitDialog
        open={!!active}
        onClose={() => setActive(null)}
        testID="badge-sheet"
        title={active?.badge?.title ?? ''}
        closeLabel={t('mweb.common.close')}
        footer={
          <XStack
            testID="badge-sheet-done"
            role="button"
            tabIndex={0}
            aria-label={t('mweb.common.close')}
            onPress={() => setActive(null)}
            height={44}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor="$soft"
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={14} fontWeight="600" color={color}>
              {t('mweb.common.close')}
            </Text>
          </XStack>
        }
      >
        <YStack gap={10} alignItems="center">
          <BadgeArt uri={active?.badge?.image_url} width={72} iconColor={accent} />
          {active?.badge?.description ? (
            <Text fontSize={13} color="$muted" textAlign="center">
              {active.badge.description}
            </Text>
          ) : null}
          {active?.awarded_at ? (
            <Text fontSize={12} color="$muted">
              Awarded {formatDate(active.awarded_at)}
            </Text>
          ) : null}
        </YStack>
      </DuncitDialog>
    </SurfaceCard>
  );
}
