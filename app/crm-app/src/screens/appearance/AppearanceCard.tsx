import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';

import { Card } from '@/components/Card';
import type { IconName } from '@/components/mobile/EmptyState';
import { SelectChip } from '@/components/mobile/SelectChip';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppearanceStore, type ColorMode } from '@/stores/appearance.store';

interface Choice {
  key: string;
  mode: ColorMode | null;
  icon: IconName;
  label: string;
}

/**
 * Settings › Appearance: the portal header's light/dark switch, plus following
 * the phone, which is how the app looks until somebody picks. Kept on this phone.
 */
export function AppearanceCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const mode = useAppearanceStore((s) => s.mode);
  const choose = useAppearanceStore((s) => s.choose);
  const choices: Choice[] = [
    {
      key: 'system',
      mode: null,
      icon: 'settings-brightness',
      label: t('crmApp.appearance.system'),
    },
    { key: 'light', mode: 'light', icon: 'light-mode', label: t('crmApp.appearance.light') },
    { key: 'dark', mode: 'dark', icon: 'dark-mode', label: t('crmApp.appearance.dark') },
  ];
  return (
    <Card title={t('crmApp.appearance.title')} testID="appearance-card">
      <Text color="$muted" fontSize="$2">
        {t('crmApp.appearance.hint')}
      </Text>
      <XStack gap="$2" flexWrap="wrap" role="radiogroup" aria-label={t('crmApp.appearance.title')}>
        {choices.map((choice) => (
          <SelectChip
            key={choice.key}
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
            testID={`appearance-${choice.key}`}
          />
        ))}
      </XStack>
    </Card>
  );
}
