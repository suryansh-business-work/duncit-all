import { useState } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { YStack } from 'tamagui';

import {
  ALL_TYPES,
  NO_FILTERS,
  activeFilterCount,
  type FunnelChoice,
  type FunnelFilters,
} from '@/features/leads-funnel/funnelFilters';
import { useFunnelSources } from '@/features/leads-funnel/useLeadFunnel';
import type { AppStackParamList } from '@/navigation/types';
import { FunnelContent } from './FunnelContent';
import { FunnelFiltersSheet } from './FunnelFiltersSheet';
import { FunnelToolbar } from './FunnelToolbar';

/**
 * CRM › Leads › CRM Leads Funnel: how far leads get through each stage, where
 * they wait too long and where they are lost — every lead type folded into
 * one funnel or one type's, for the filters in use. The filters stay when the
 * type changes, as on the portal page.
 */
export function LeadsFunnelScreen() {
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [choice, setChoice] = useState<FunnelChoice>(ALL_TYPES);
  const [filters, setFilters] = useState<FunnelFilters>(NO_FILTERS);
  const [sheet, setSheet] = useState(false);
  const sources = useFunnelSources();
  return (
    <YStack flex={1} backgroundColor="$background">
      <FunnelToolbar
        choice={choice}
        onChoice={setChoice}
        filters={activeFilterCount(filters)}
        onFilters={() => setSheet(true)}
        onSettings={() =>
          navigation.navigate('LeadStages', choice === ALL_TYPES ? undefined : { leadType: choice })
        }
      />
      {/* Mounted fresh per type, so one type never shows another's numbers. */}
      <FunnelContent key={choice} choice={choice} filters={filters} />
      <FunnelFiltersSheet
        open={sheet}
        filters={filters}
        sources={sources}
        onApply={(next) => {
          setFilters(next);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </YStack>
  );
}
