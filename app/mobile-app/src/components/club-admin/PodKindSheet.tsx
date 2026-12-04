import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { PodKindLabels } from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';

export type PodKind = 'NORMAL' | 'AUTO';

interface Props {
  open: boolean;
  labels: PodKindLabels;
  onClose: () => void;
  onPick: (kind: PodKind) => void;
}

type IconName = keyof typeof MaterialIcons.glyphMap;

interface OptionProps {
  kind: PodKind;
  icon: IconName;
  title: string;
  desc: string;
  onPick: (kind: PodKind) => void;
}

function KindOption({ kind, icon, title, desc, onPick }: Readonly<OptionProps>) {
  const { color } = useThemeColors();
  return (
    <XStack
      testID={`pod-kind-${kind.toLowerCase()}`}
      role="button"
      aria-label={title}
      tabIndex={0}
      onPress={() => onPick(kind)}
      gap={12}
      padding={16}
      borderRadius={16}
      backgroundColor="$soft"
      alignItems="flex-start"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={24} color={color} />
      <YStack flex={1} gap={4}>
        <Text fontSize={16} fontWeight="600" color="$color">
          {title}
        </Text>
        <Text fontSize={13} color="$muted">
          {desc}
        </Text>
      </YStack>
    </XStack>
  );
}

/**
 * The New Pod button's question — the same one mWeb's `PodKindChooser` and the
 * Partners console ask (rule 27), with the same `mweb.podKind.*` copy: write an
 * ordinary pod now, or an Auto Pod that a venue, a host and the club fill in.
 */
export function PodKindSheet({ open, labels, onClose, onPick }: Readonly<Props>) {
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="pod-kind-sheet"
      title={labels.title}
      subtitle={labels.subtitle}
      closeLabel={labels.dismiss}
    >
      <YStack gap={12}>
        <KindOption
          kind="NORMAL"
          icon="event"
          title={labels.normalTitle}
          desc={labels.normalDesc}
          onPick={onPick}
        />
        <KindOption
          kind="AUTO"
          icon="auto-awesome"
          title={labels.autoTitle}
          desc={labels.autoDesc}
          onPick={onPick}
        />
      </YStack>
    </DuncitDialog>
  );
}
