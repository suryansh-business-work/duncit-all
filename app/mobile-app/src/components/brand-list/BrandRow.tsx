import { Image } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import type { BrandListRow } from '@/hooks/useBrandList';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { BrandIntegrationChips, BrandStatusChips } from './BrandChips';

const LOGO = 40;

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
    <XStack alignItems="flex-start" gap={10} paddingHorizontal={16} paddingVertical={12}>
      <XStack
        flex={1}
        minWidth={0}
        gap={10}
        role="button"
        aria-label={name}
        tabIndex={0}
        onPress={onOpen}
        pressStyle={PRESS_STYLE.row}
        testID={`brand-row-${brand.id}`}
      >
        <YStack
          width={LOGO}
          height={LOGO}
          borderRadius={radii.xs}
          overflow="hidden"
          backgroundColor="$soft"
          alignItems="center"
          justifyContent="center"
        >
          {brand.logo_url ? (
            <Image
              source={{ uri: brand.logo_url }}
              style={{ width: LOGO, height: LOGO }}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <Text fontSize={16} fontWeight="700" color="$muted">
              {name.charAt(0).toUpperCase()}
            </Text>
          )}
        </YStack>
        <YStack flex={1} minWidth={0} gap={6}>
          <YStack gap={2}>
            <Text fontSize={15} fontWeight="700" color="$color" numberOfLines={1}>
              {name}
            </Text>
            <Text fontSize={12} color="$muted" numberOfLines={1}>
              {brand.tagline || '—'}
            </Text>
          </YStack>
          <BrandStatusChips brand={brand} request={request} />
          <Text fontSize={12} color="$muted">
            {t('partners.ecommBrandPage.colCompletion')}: {percent}%
          </Text>
          <BrandIntegrationChips brand={brand} />
        </YStack>
      </XStack>
      <XStack
        role="button"
        aria-label={t('partners.ecommBrandPage.rowMenu', { vars: { brand: name } })}
        tabIndex={0}
        padding={6}
        onPress={onMenu}
        pressStyle={PRESS_STYLE.row}
        testID={`brand-menu-${brand.id}`}
      >
        <MaterialIcons name="more-vert" size={22} color={muted} />
      </XStack>
    </XStack>
  );
}
