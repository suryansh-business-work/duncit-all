import { Controller } from 'react-hook-form';
import { useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { UI_RADIUS, UI_SIZE, UI_SPACE } from '@/components/ui-standard';
import { FieldLabel } from '@/components/Field';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PopIn } from '../motion';
import type { CreatePodForm } from '../create-pod.types';

interface Props {
  form: CreatePodForm;
  /** Club Admin mode: the pod's club is fixed, so a mode switch keeps it. */
  pinnedClub: boolean;
}

type Mode = 'PHYSICAL' | 'VIRTUAL';

const MODES: readonly {
  value: Mode;
  icon: 'storefront' | 'videocam';
  label: string;
  hint: string;
}[] = [
  {
    value: 'PHYSICAL',
    icon: 'storefront',
    label: 'mweb.createPod.modePhysical',
    hint: 'mweb.createPod.modePhysicalHint',
  },
  {
    value: 'VIRTUAL',
    icon: 'videocam',
    label: 'mweb.createPod.modeVirtual',
    hint: 'mweb.createPod.modeVirtualHint',
  },
];

interface CardProps {
  icon: (typeof MODES)[number]['icon'];
  title: string;
  hint: string;
  selected: boolean;
  /** The cards sit one under the other, so each takes the full width. */
  stacked: boolean;
  testID: string;
  onPick: () => void;
}

/** One way to meet: its icon, name and what it means; picked = an accent ring
 * and a check that pops in. */
function ModeCard({ icon, title, hint, selected, stacked, testID, onPick }: Readonly<CardProps>) {
  const { color, primary, onPrimary } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="radio"
      aria-label={`${title}, ${hint}`}
      aria-checked={selected}
      accessibilityState={{ checked: selected }}
      onPress={onPick}
      flex={stacked ? undefined : 1}
      padding={UI_SPACE.inner}
      gap={UI_SPACE.tight}
      alignItems="center"
      borderRadius={UI_RADIUS.tile}
      borderWidth={selected ? 2 : 1}
      borderColor={selected ? '$primary' : '$cardBorder'}
      backgroundColor={selected ? '$soft' : '$surface'}
      pressStyle={PRESS_STYLE.control}
    >
      <YStack
        width={UI_SIZE.cta}
        height={UI_SIZE.cta}
        borderRadius={UI_RADIUS.pill}
        alignItems="center"
        justifyContent="center"
        backgroundColor={selected ? '$primary' : '$soft'}
      >
        <MaterialIcons name={icon} size={22} color={selected ? onPrimary : color} />
      </YStack>
      <YStack flex={1} minWidth={0}>
        <Text fontSize={14} fontWeight="700" color="$color" numberOfLines={1}>
          {title}
        </Text>
        <Text fontSize={12} color="$muted" numberOfLines={2}>
          {hint}
        </Text>
      </YStack>
      {selected ? (
        <PopIn testID={`${testID}-check`}>
          <MaterialIcons name="check-circle" size={20} color={primary} />
        </PopIn>
      ) : null}
    </XStack>
  );
}

/** Physical or virtual — decides whether Where & when asks for a venue or a
 * meeting. Two cards that say what each means, as a radio group: side by side,
 * or one under the other on a narrow screen (or a large font size) so neither
 * name is cut off. mWeb twin: steps/PodModeField. */
export function PodModeField({ form, pinnedClub }: Readonly<Props>) {
  const { control, setValue } = form;
  const { t } = useTranslation();
  const label = t('mweb.createPod.podMode');
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < layout.compactWidth;
  return (
    <SurfaceCard gap={UI_SPACE.tight}>
      <FieldLabel label={label} />
      <Controller
        control={control}
        name="pod_mode"
        render={({ field }) => (
          <XStack
            testID="create-pod-mode"
            role="radiogroup"
            aria-label={label}
            flexDirection={stacked ? 'column' : 'row'}
            gap={UI_SPACE.tight}
          >
            {MODES.map((mode) => (
              <ModeCard
                key={mode.value}
                icon={mode.icon}
                title={t(mode.label)}
                hint={t(mode.hint)}
                selected={field.value === mode.value}
                stacked={stacked}
                testID={`create-pod-mode-${mode.value}`}
                onPick={() => {
                  if (field.value === mode.value) return;
                  field.onChange(mode.value);
                  // The club list depends on the mode, so the old pick may not be in it.
                  if (!pinnedClub) setValue('club_id', '', { shouldDirty: true });
                  // The Free/Paid pick survives the switch: a physical pod may be
                  // free too, so the mode no longer forces the type.
                }}
              />
            ))}
          </XStack>
        )}
      />
    </SurfaceCard>
  );
}
