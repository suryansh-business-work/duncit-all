import { useState } from 'react';
import { YStack } from 'tamagui';

import {
  ALL_TYPES,
  NO_FILTERS,
  activeFilterCount,
  type FunnelChoice,
  type FunnelFilters,
} from '@/features/leads-funnel/funnelFilters';
import { useLeadsDashboardOptions } from '@/features/leads-dashboard/useLeadsDashboard';
import { useTranslation } from '@/hooks/useTranslation';
import { FunnelFiltersSheet } from '../leads-funnel/FunnelFiltersSheet';
import { FunnelToolbar } from '../leads-funnel/FunnelToolbar';
import { LeadsDashboardContent } from './LeadsDashboardContent';

/**
 * CRM › Leads › Leads Dashboard: every lead in the CRM counted on the server —
 * the grand total (all five lead types plus the WhatsApp leads), where leads
 * come from, where they stand, how good they are and who works on them — for
 * one type or all, filtered as on the portal page (dates, source, city,
 * assignee and priority). The filters stay when the type changes.
 */
export function LeadsDashboardScreen() {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<FunnelChoice>(ALL_TYPES);
  const [filters, setFilters] = useState<FunnelFilters>(NO_FILTERS);
  const [sheet, setSheet] = useState(false);
  const { sources, priorities } = useLeadsDashboardOptions();
  const range =
    choice === ALL_TYPES ? t('crmFunnel.common.allTypes') : t(`crmLeadsDash.type.${choice}`);
  return (
    <YStack flex={1} backgroundColor="$background">
      <FunnelToolbar
        choice={choice}
        onChoice={setChoice}
        filters={activeFilterCount(filters)}
        onFilters={() => setSheet(true)}
        testPrefix="dash"
      />
      {/* Mounted fresh per type, so one type never shows another's numbers. */}
      <LeadsDashboardContent key={choice} choice={choice} filters={filters} range={range} />
      <FunnelFiltersSheet
        open={sheet}
        filters={filters}
        sources={sources}
        priorities={priorities}
        onApply={(next) => {
          setFilters(next);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </YStack>
  );
}
