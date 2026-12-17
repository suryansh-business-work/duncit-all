import { ScrollView } from 'react-native';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { VenueFoodStation } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { stationKey } from './boardModel';

interface Props {
  /** The stations the board's tickets carry. */
  stations: readonly VenueFoodStation[];
  /** The picked station; null for all of them. */
  value: VenueFoodStation | null;
  onChange: (station: VenueFoodStation | null) => void;
}

/** "All" and one chip per station (Kitchen, Bar); hidden while the tickets name one station or none. */
export function StationChips({ stations, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  if (stations.length < 2) return null;
  const chips: { key: VenueFoodStation | null; label: string }[] = [
    { key: null, label: t('venueSmartOrders.stations.all') },
    ...stations.map((station) => ({ key: station, label: t(stationKey(station)) })),
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <XStack gap={8} role="tablist" aria-label={t('venueSmartOrders.stations.label')}>
        {chips.map((chip) => {
          const selected = chip.key === value;
          const id = chip.key ?? 'all';
          return (
            <XStack
              key={id}
              testID={`orders-station-${id}`}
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
              <Text fontSize={15} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
                {chip.label}
              </Text>
            </XStack>
          );
        })}
      </XStack>
    </ScrollView>
  );
}
