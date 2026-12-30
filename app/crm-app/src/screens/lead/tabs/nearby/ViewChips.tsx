import { XStack } from 'tamagui';
import { NEARBY_TYPE_TAB_KEY, NEARBY_VIEWS, type NearbyView } from '@duncit/utils';

import { SelectChip } from '@/components/mobile/SelectChip';
import type { NearbyMap } from '@/features/nearby/nearbyTypes';
import { useTranslation } from '@/hooks/useTranslation';

const COUNT_FIELD = {
  HOST: 'hosts',
  VENUE: 'venues',
  CREATOR: 'creators',
  COMMUNITY: 'communities',
  ALL: 'total',
} as const satisfies Record<NearbyView, keyof NearbyMap>;

interface Props {
  map: NearbyMap;
  value: NearbyView;
  onChange: (view: NearbyView) => void;
}

/** Which kind the list and the map show: one at a time, or everybody, each with how many there are. */
export function ViewChips({ map, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack
      flexWrap="wrap"
      gap="$2"
      role="radiogroup"
      aria-label={t('strategic.nearby.views.label')}
      testID="nearby-views"
    >
      {NEARBY_VIEWS.map((view) => {
        const label =
          view === 'ALL' ? t('strategic.nearby.views.all') : t(NEARBY_TYPE_TAB_KEY[view]);
        return (
          <SelectChip
            key={view}
            label={`${label} (${map[COUNT_FIELD[view]]})`}
            selected={view === value}
            onPress={() => onChange(view)}
            testID={`nearby-view-${view}`}
          />
        );
      })}
    </XStack>
  );
}
