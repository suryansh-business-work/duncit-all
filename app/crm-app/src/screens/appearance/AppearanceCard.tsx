import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme, useThemeName } from 'tamagui';
import { colorThemeDefaults } from '@duncit/auth-tokens';
import { colorThemeName } from '@duncit/i18n';
import { resolveColorModePreference, type ColorModePreference } from '@duncit/utils';

import { Card } from '@/components/Card';
import type { IconName } from '@/components/mobile/EmptyState';
import { SelectChip } from '@/components/mobile/SelectChip';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { resolveCrmTheme, useAppearanceStore } from '@/stores/appearance.store';
import { CRM_THEME_IDS, accentOf } from '@/theme/colorThemes';

interface Choice {
  mode: ColorModePreference;
  icon: IconName;
  label: string;
}

/**
 * Settings › Appearance: light, dark or the phone's mode (dark until somebody
 * picks), then the colour theme — the same nine the member app and the CRM
 * portal offer, each a swatch named under it. Kept on this phone.
 */
export function AppearanceCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const saved = useAppearanceStore((s) => s.mode);
  const choose = useAppearanceStore((s) => s.choose);
  const themeId = resolveCrmTheme(useAppearanceStore((s) => s.colorTheme));
  const chooseTheme = useAppearanceStore((s) => s.chooseTheme);
  const mode = resolveColorModePreference(saved, colorThemeDefaults.mode);
  // Swatches show each theme's fill in the mode on screen: what is picked is what is painted.
  const shown = String(useThemeName()).startsWith('dark') ? 'dark' : 'light';
  const choices: Choice[] = [
    { mode: 'system', icon: 'settings-brightness', label: t('crmApp.appearance.system') },
    { mode: 'light', icon: 'light-mode', label: t('crmApp.appearance.light') },
    { mode: 'dark', icon: 'dark-mode', label: t('crmApp.appearance.dark') },
  ];
  return (
    <Card title={t('crmApp.appearance.title')} testID="appearance-card">
      <Text color="$muted" fontSize="$2">
        {t('crmApp.appearance.hint')}
      </Text>
      <XStack gap="$2" flexWrap="wrap" role="radiogroup" aria-label={t('crmApp.appearance.title')}>
        {choices.map((choice) => (
          <SelectChip
            key={choice.mode}
            label={choice.label}
            selected={mode === choice.mode}
            onPress={() => choose(choice.mode)}
            icon={
              <MaterialIcons
                name={choice.icon}
                size={MOBILE.iconSm}
                color={mode === choice.mode ? theme.onPrimarySoft?.val : theme.color?.val}
              />
            }
            testID={`appearance-${choice.mode}`}
          />
        ))}
      </XStack>
      <Text color="$color" fontSize="$3" fontWeight="600">
        {t('ui.appearance.colourTheme')}
      </Text>
      <XStack
        role="radiogroup"
        aria-label={t('ui.appearance.colourTheme')}
        flexWrap="wrap"
        rowGap="$3"
      >
        {CRM_THEME_IDS.map((id) => {
          const on = id === themeId;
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
              gap="$1.5"
              onPress={() => chooseTheme(id)}
            >
              <YStack
                padding={3}
                borderRadius={999}
                borderWidth={2}
                borderColor={on ? '$accentText' : 'transparent'}
              >
                <YStack
                  testID={`appearance-theme-${id}-swatch`}
                  width={44}
                  height={44}
                  borderRadius={22}
                  alignItems="center"
                  justifyContent="center"
                  backgroundColor={accentOf(id, shown).main}
                >
                  {on ? (
                    <MaterialIcons name="check" size={MOBILE.iconSm} color={theme.onPrimary?.val} />
                  ) : null}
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
    </Card>
  );
}
