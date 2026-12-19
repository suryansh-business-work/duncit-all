import { Text, XStack, YStack } from 'tamagui';
import { nearbyAddressText, strategicDistanceText } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { RowTickBox } from '@/components/list-controls';
import { SURFACE } from '@/components/surface';
import type { NearbyMatch } from '@/features/nearby/nearbyTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { ScoreChip, TypeChip } from '../strategic/StrategicChips';
import { TabIconButton } from '../TabIconButton';
import { CrmStatus } from './CrmStatus';

interface Props {
  match: NearbyMatch;
  selected: boolean;
  onSelect: (id: string) => void;
  onMore: (match: NearbyMatch) => void;
  /** Absent for somebody who may only read. */
  onContact?: (id: string) => void;
  tick?: { checked: boolean; toggle: (id: string) => void };
}

/** One match as a phone lists it: who, how far, its CRM status and who is on it. The rest opens under it. */
export function MatchCard({ match, selected, onSelect, onMore, onContact, tick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { record_id: id, name } = match;
  const distance = strategicDistanceText(t, match.distance_km, match.distance_approximate);
  return (
    <YStack
      {...SURFACE}
      gap="$2"
      borderColor={selected ? '$accentText' : '$borderColor'}
      testID={`nearby-match-${id}`}
    >
      <XStack alignItems="center" gap="$2">
        {tick ? (
          <RowTickBox
            name={name}
            checked={tick.checked}
            onToggle={() => tick.toggle(id)}
            testID={`nearby-tick-${id}`}
          />
        ) : null}
        <YStack
          flex={1}
          role="button"
          aria-label={name}
          aria-expanded={selected}
          onPress={() => onSelect(id)}
          pressStyle={{ opacity: 0.7 }}
          testID={`nearby-row-${id}`}
        >
          <Text fontWeight="700">{name}</Text>
          <Text color="$muted" fontSize="$2">
            {[match.category, nearbyAddressText(t, match)].filter(Boolean).join(' · ')}
          </Text>
        </YStack>
        <TabIconButton
          icon="more-vert"
          label={t('strategic.nearby.menuFor', { vars: { name } })}
          onPress={() => onMore(match)}
          testID={`nearby-more-${id}`}
        />
      </XStack>
      <Text fontSize="$2">{`${t('strategic.nearby.columns.distance')}: ${distance}`}</Text>
      <CrmStatus match={match} />
      <XStack gap="$2" flexWrap="wrap">
        <TypeChip type={match.entity_type} />
        <ScoreChip label={t('strategic.results.quality')} score={match.quality_score} />
        <ScoreChip label={t('strategic.results.compatibility')} score={match.compatibility_score} />
      </XStack>
      {onContact && match.has_contact ? (
        <XStack>
          <DuncitButton
            label={t('strategic.results.viewContact')}
            size="sm"
            variant="outline"
            accessibilityLabel={`${t('strategic.results.viewContact')}: ${name}`}
            onPress={() => onContact(id)}
            testID={`nearby-contact-${id}`}
          />
        </XStack>
      ) : null}
    </YStack>
  );
}
