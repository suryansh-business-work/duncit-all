import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { Reveal } from '@/animations/Reveal';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

/** The way on to the detailed dashboard, one whole card to tap. mWeb twin: studio/dashboard/DetailsRow. */
export function DetailsRow({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useStudioCopy();
  const { accent } = useThemeColors();
  const title = t('studioApp.dashboard.details');
  const open = t('studioApp.dashboard.open');
  return (
    <Reveal enter={5}>
      <SurfaceCard testID="studio-dashboard-full" padding={0} overflow="hidden">
        <XStack
          testID="studio-dashboard-full-open"
          role="button"
          aria-label={`${title}, ${open}`}
          tabIndex={0}
          onPress={onPress}
          pressStyle={PRESS_STYLE.row}
          alignItems="center"
          gap={8}
          minHeight={68}
          paddingHorizontal={16}
        >
          <Text flex={1} fontSize={16} fontWeight="700" color="$color">
            {title}
          </Text>
          <Text fontSize={14} fontWeight="600" color="$accent">
            {open}
          </Text>
          <MaterialIcons name="chevron-right" size={20} color={accent} aria-hidden />
        </XStack>
      </SurfaceCard>
    </Reveal>
  );
}
