import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { colorThemeDefaults, colorThemes, spacing } from '@duncit/auth-tokens';
import { colorModeName, colorThemeName } from '@duncit/i18n';
import { colorThemePalettes, type ColorModePreference } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useEffectiveScheme, useSchemeLocked } from '@/hooks/useEffectiveScheme';
import { useThemeStore } from '@/stores/theme.store';

const MODES: { value: ColorModePreference; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { value: 'light', icon: 'light-mode' },
  { value: 'dark', icon: 'dark-mode' },
  { value: 'system', icon: 'brightness-auto' },
];

/** A theme's CTA fill in a mode — what its swatch shows. */
const swatchFill = (id: string, mode: 'light' | 'dark') =>
  colorThemePalettes(colorThemes, id, colorThemeDefaults.theme)[mode].primary;

/**
 * Sidebar → Appearance, the last card before Log out: Light · Dark · System,
 * then the colour themes the admin offers, each a 44pt swatch named under it so
 * the choice never rests on colour alone. A festive look that pins the mode
 * disables the mode and says why. mWeb twin: profile-drawer/AppearanceCard.
 */
export function SidebarAppearance() {
  const { t } = useTranslation();
  const scheme = useEffectiveScheme();
  const locked = useSchemeLocked();
  const { accent, muted, onPrimary } = useThemeColors();
  const preference = useThemeStore((s) => s.preference);
  const themeId = useThemeStore((s) => s.themeId);
  const themeIds = useThemeStore((s) => s.themeIds);
  const setPreference = useThemeStore((s) => s.setPreference);
  const setTheme = useThemeStore((s) => s.setTheme);

  return (
    <YStack testID="sidebar-appearance" paddingHorizontal={spacing.screen} paddingTop={12}>
      <SurfaceCard gap={12}>
        <XStack alignItems="center" gap={8}>
          <MaterialIcons name="palette" size={22} color={accent} />
          <Text role="heading" fontSize={16} fontWeight="600" color="$color">
            {t('ui.appearance.title')}
          </Text>
        </XStack>

        <XStack
          role="radiogroup"
          aria-label={t('ui.appearance.mode')}
          padding={4}
          gap={4}
          borderRadius={999}
          backgroundColor="$soft"
        >
          {MODES.map((mode) => {
            const on = preference === mode.value;
            return (
              <XStack
                key={mode.value}
                testID={`appearance-mode-${mode.value}`}
                role="radio"
                aria-checked={on}
                aria-disabled={locked}
                tabIndex={0}
                flex={1}
                minHeight={44}
                gap={6}
                alignItems="center"
                justifyContent="center"
                borderRadius={999}
                backgroundColor={on ? '$primary' : 'transparent'}
                opacity={locked ? 0.5 : 1}
                onPress={locked ? undefined : () => setPreference(mode.value)}
                pressStyle={locked ? undefined : PRESS_STYLE.control}
              >
                <MaterialIcons name={mode.icon} size={18} color={on ? onPrimary : muted} />
                <Text fontSize={14} fontWeight="600" color={on ? '$onPrimary' : '$muted'}>
                  {colorModeName(t, mode.value)}
                </Text>
              </XStack>
            );
          })}
        </XStack>
        {locked ? (
          <Text fontSize={12} color="$muted">
            {t('ui.appearance.lockedByOccasion')}
          </Text>
        ) : null}

        <XStack alignItems="center" justifyContent="space-between" minHeight={44}>
          <YStack flex={1}>
            <Text fontSize={14} fontWeight="600" color="$color">
              {t('ui.appearance.colourTheme')}
            </Text>
            <Text fontSize={12} color="$muted">
              {t('ui.appearance.colourThemeHint')}
            </Text>
          </YStack>
          {themeId === colorThemeDefaults.theme ? null : (
            <XStack
              testID="appearance-theme-reset"
              role="button"
              tabIndex={0}
              minHeight={44}
              paddingHorizontal={8}
              alignItems="center"
              onPress={() => setTheme(colorThemeDefaults.theme)}
              pressStyle={PRESS_STYLE.control}
            >
              <Text fontSize={13} fontWeight="600" color="$accent">
                {t('ui.appearance.resetTo', {
                  vars: { name: colorThemeName(t, colorThemeDefaults.theme) },
                })}
              </Text>
            </XStack>
          )}
        </XStack>

        <XStack
          role="radiogroup"
          aria-label={t('ui.appearance.colourTheme')}
          flexWrap="wrap"
          rowGap={12}
        >
          {themeIds.map((id) => {
            const on = themeId === id;
            const name = colorThemeName(t, id);
            return (
              <YStack
                key={id}
                testID={`appearance-theme-${id}`}
                role="radio"
                aria-checked={on}
                aria-label={name}
                tabIndex={0}
                width="20%"
                alignItems="center"
                gap={6}
                onPress={() => setTheme(id)}
                pressStyle={PRESS_STYLE.control}
              >
                <YStack
                  padding={3}
                  borderRadius={999}
                  borderWidth={2}
                  borderColor={on ? '$accent' : 'transparent'}
                >
                  <YStack
                    testID={`appearance-theme-${id}-swatch`}
                    width={44}
                    height={44}
                    borderRadius={22}
                    alignItems="center"
                    justifyContent="center"
                    backgroundColor={swatchFill(id, scheme)}
                  >
                    {on ? <MaterialIcons name="check" size={20} color={onPrimary} /> : null}
                  </YStack>
                </YStack>
                <Text
                  fontSize={11}
                  fontWeight="600"
                  textAlign="center"
                  color={on ? '$color' : '$muted'}
                >
                  {name}
                </Text>
              </YStack>
            );
          })}
        </XStack>
      </SurfaceCard>
    </YStack>
  );
}
