import type { MaterialIcons } from '@expo/vector-icons';
import { MaterialIcons as Icon } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';
import type { CrmStageTone } from '@duncit/utils';

import { RADII } from '@/constants/design';
import { STAGE_TONE } from '@/features/leads-funnel/stageTone';

interface Props {
  label: string;
  tone: CrmStageTone;
  icon?: keyof typeof MaterialIcons.glyphMap;
  testID?: string;
}

/** A small marker on a stage (stale, lost here, bottleneck, an outcome): ink text on its tone's wash. */
export function StageBadge({ label, tone, icon, testID }: Readonly<Props>) {
  const theme = useTheme();
  const colors = STAGE_TONE[tone];
  const iconColor = theme[colors.edge];
  return (
    <XStack
      alignItems="center"
      gap="$1"
      paddingHorizontal="$2"
      paddingVertical="$0.5"
      borderRadius={RADII.pill}
      backgroundColor={colors.wash}
      testID={testID}
    >
      {icon ? (
        <Icon name={icon} size={14} color={iconColor?.val} accessibilityElementsHidden />
      ) : null}
      <Text fontSize="$2" fontWeight="700" color="$color">
        {label}
      </Text>
    </XStack>
  );
}
