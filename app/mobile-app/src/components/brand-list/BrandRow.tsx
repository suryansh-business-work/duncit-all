import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { BrandAvatar } from '@/components/brand-studio/BrandAvatar';
import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import type { BrandListRow } from '@/hooks/useBrandList';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';
import { BrandIntegrationChips, BrandStatusChips } from './BrandChips';

interface Props {
  brand: BrandListRow;
  request: DeletionRequestRow | null;
  onOpen: () => void;
  onMenu: () => void;
}

/**
 * One brand: logo, name and tagline, status, setup progress and integrations —
 * the Partner table's columns as one card. Pressing it opens the brand; the
 * menu button lists what can be done with it.
 */
export function BrandRow({ brand, request, onOpen, onMenu }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const name = brand.brand_name || t('partners.ecommBrandPage.untitledBrand');
  const percent = brand.completion?.percent ?? 0;
  return (
    <YStack position="relative">
      <YStack
        gap={12}
        padding={16}
        role="button"
        aria-label={name}
        tabIndex={0}
        onPress={onOpen}
        pressStyle={PRESS_STYLE.row}
        testID={`brand-row-${brand.id}`}
      >
        <XStack alignItems="center" gap={12} paddingRight={40}>
          <BrandAvatar name={name} logoUrl={brand.logo_url} />
          <YStack flex={1} minWidth={0} gap={2}>
            <Text fontSize={15} fontWeight="700" color="$color" numberOfLines={1}>
              {name}
            </Text>
            <Text fontSize={12} color="$muted" numberOfLines={1}>
              {brand.tagline || '—'}
            </Text>
          </YStack>
        </XStack>
        <BrandStatusChips brand={brand} request={request} />
        <Text fontSize={12} color="$muted">
          {t('partners.ecommBrandPage.colCompletion')}: {percent}%
        </Text>
        <YStack
          height={6}
          borderRadius={radii.pill}
          backgroundColor="$soft"
          overflow="hidden"
          role="progressbar"
          aria-label={t('partners.ecommBrandPage.colCompletion')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <YStack
            height={6}
            borderRadius={radii.pill}
            backgroundColor="$primary"
            width={`${percent}%`}
          />
        </YStack>
        <BrandIntegrationChips brand={brand} />
      </YStack>
      <XStack
        position="absolute"
        top={16}
        right={8}
        role="button"
        aria-label={t('partners.ecommBrandPage.rowMenu', { vars: { brand: name } })}
        tabIndex={0}
        padding={8}
        hitSlop={hitSlopFor(38)}
        onPress={onMenu}
        pressStyle={PRESS_STYLE.row}
        testID={`brand-menu-${brand.id}`}
      >
        <MaterialIcons name="more-vert" size={22} color={muted} />
      </XStack>
    </YStack>
  );
}
