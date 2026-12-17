import { ScrollView } from 'react-native';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { ALL_VENUE_FLOORS } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** Every floor's name, from the server. */
  floors: readonly string[];
  /** The picked floor, or ALL_VENUE_FLOORS. */
  value: string;
  onChange: (floor: string) => void;
}

/** "All" and one chip per floor; hidden while the venue has one floor or none. */
export function FloorChips({ floors, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  if (floors.length < 2) return null;
  const chips = [{ key: ALL_VENUE_FLOORS, label: t('venueSmartFloor.tables.allFloors') }].concat(
    floors.map((floor) => ({ key: floor, label: floor })),
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <XStack gap={8} role="tablist" aria-label={t('venueSmartFloor.tables.floors')}>
        {chips.map((chip) => {
          const selected = chip.key === value;
          return (
            <XStack
              key={chip.key || 'all'}
              testID={`floor-chip-${chip.key || 'all'}`}
              role="tab"
              aria-selected={selected}
              aria-label={chip.label}
              tabIndex={0}
              onPress={() => onChange(chip.key)}
              pressStyle={PRESS_STYLE.control}
              minHeight={44}
              paddingHorizontal={18}
              alignItems="center"
              borderRadius={999}
              backgroundColor={selected ? '$primary' : '$soft'}
            >
              <Text fontSize={14} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
                {chip.label}
              </Text>
            </XStack>
          );
        })}
      </XStack>
    </ScrollView>
  );
}
