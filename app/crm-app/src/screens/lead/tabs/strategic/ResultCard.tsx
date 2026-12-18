import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { strategicDistanceText, strategicPlaceText, strategicRouteText } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SURFACE } from '@/components/surface';
import { strategicPriceText, strategicSizeText } from '@/features/strategic/resultFields';
import type { StrategicResult } from '@/features/strategic/strategicTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { TabIconButton } from '../TabIconButton';
import { CrmStatusChip, OnboardingStatusChip, ScoreChip, TypeChip } from './StrategicChips';

interface Props {
  row: StrategicResult;
  selected: boolean;
  onSelect: (id: string) => void;
  onContact: (id: string) => void;
  onScores: (id: string) => void;
  onMore: (row: StrategicResult) => void;
}

function Fact({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <Text fontSize="$2">
      <Text color="$muted" fontSize="$2">{`${label}: `}</Text>
      {children}
    </Text>
  );
}

/** One partner as a phone lists it: every column of the portal's table, its ⋮ for the rest. */
export function ResultCard({
  row,
  selected,
  onSelect,
  onContact,
  onScores,
  onMore,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { entity } = row;
  const about = [entity.category, strategicPlaceText(entity)].filter(Boolean).join(' · ');
  return (
    <YStack
      {...SURFACE}
      gap="$2"
      borderColor={selected ? '$accentText' : '$borderColor'}
      testID={`strategic-result-${entity.id}`}
    >
      <XStack alignItems="center" gap="$2">
        <YStack
          flex={1}
          role="button"
          aria-label={entity.name}
          aria-selected={selected}
          onPress={() => onSelect(entity.id)}
          pressStyle={{ opacity: 0.7 }}
          testID={`strategic-row-${entity.id}`}
        >
          <Text fontWeight="700">{entity.name}</Text>
          {about ? (
            <Text color="$muted" fontSize="$2">
              {about}
            </Text>
          ) : null}
        </YStack>
        <TabIconButton
          icon="more-vert"
          label={t('strategic.results.menuFor', { vars: { name: entity.name } })}
          onPress={() => onMore(row)}
          testID={`strategic-more-${entity.id}`}
        />
      </XStack>
      <XStack gap="$2" flexWrap="wrap">
        <TypeChip type={entity.entity_type} />
        <ScoreChip label={t('strategic.results.compatibility')} score={row.compatibility?.score} />
        <ScoreChip label={t('strategic.results.quality')} score={entity.quality_score} />
        <CrmStatusChip status={entity.crm_status} />
        <OnboardingStatusChip status={entity.onboarding_status} />
      </XStack>
      <YStack gap="$1">
        <Fact label={t('strategic.results.distance')}>
          {strategicDistanceText(t, row.distance_km, row.distance_approximate)}
        </Fact>
        <Fact label={t('strategic.results.travel')}>{strategicRouteText(t, row.driving)}</Fact>
        <Fact label={t('strategic.results.events')}>{row.past_events}</Fact>
        <Fact label={t('strategic.results.pricing')}>{strategicPriceText(t, row)}</Fact>
        <Fact label={t('strategic.results.capacity')}>{strategicSizeText(t, row)}</Fact>
      </YStack>
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('strategic.results.viewContact')}
          size="sm"
          variant="outline"
          accessibilityLabel={`${t('strategic.results.viewContact')}: ${entity.name}`}
          onPress={() => onContact(entity.id)}
          testID={`strategic-contact-${entity.id}`}
        />
        <DuncitButton
          label={`${t('strategic.results.evidence')}: ${row.evidence_count}`}
          size="sm"
          variant="ghost"
          onPress={() => onScores(entity.id)}
          testID={`strategic-scores-${entity.id}`}
        />
      </XStack>
    </YStack>
  );
}
