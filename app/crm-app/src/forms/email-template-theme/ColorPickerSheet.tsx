import { View } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';

import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { COLOR_GRID, sameColorKey } from './colorGrid';

interface Props {
  open: boolean;
  title: string;
  value: string;
  /** The theme's own colours, offered first. */
  themeColors: readonly string[];
  onPick: (hex: string) => void;
  onClose: () => void;
  testID: string;
}

interface SwatchProps {
  hex: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}

/** One colour to pick; it paints the email's colour, which is data and not the app's theme. */
function Swatch({ hex, selected, onPress, testID }: Readonly<SwatchProps>) {
  return (
    <YStack
      accessible
      role="radio"
      aria-checked={selected}
      aria-label={hex}
      onPress={onPress}
      flex={1}
      minHeight={MOBILE.touch}
      padding={3}
      borderRadius={RADII.sm}
      borderWidth={2}
      borderColor={selected ? '$primary' : 'transparent'}
      testID={testID}
    >
      <View style={{ flex: 1, borderRadius: RADII.sm, backgroundColor: hex }} />
    </YStack>
  );
}

/** Pick a colour by eye: the theme's own first, then every hue from light to dark. The code can still be typed. */
export function ColorPickerSheet({
  open,
  title,
  value,
  themeColors,
  onPick,
  onClose,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const current = sameColorKey(value);
  const pick = (hex: string) => {
    onPick(hex);
    onClose();
  };
  const swatch = (hex: string, group: string) => (
    <Swatch
      key={hex}
      hex={hex}
      selected={hex === current}
      onPress={() => pick(hex)}
      testID={`${testID}-${group}-${hex}`}
    />
  );
  return (
    <TabSheet open={open} title={title} subtitle={current} onClose={onClose} testID={testID}>
      <YStack gap="$3" role="radiogroup" aria-label={title}>
        <Text fontWeight="600">{t('crmApp.emailTemplates.themeColors')}</Text>
        <XStack flexWrap="wrap" gap="$1">
          {themeColors.map((hex) => (
            <YStack key={hex} width={MOBILE.touch}>
              {swatch(hex, 'theme')}
            </YStack>
          ))}
        </XStack>
        <Text fontWeight="600">{t('crmApp.emailTemplates.allColors')}</Text>
        <YStack>
          {COLOR_GRID.map((row) => (
            <XStack key={row[0]}>{row.map((hex) => swatch(hex, 'grid'))}</XStack>
          ))}
        </YStack>
      </YStack>
    </TabSheet>
  );
}
