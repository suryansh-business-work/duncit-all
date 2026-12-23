import type { Translate } from '@/i18n/fallback';
import { CandidateScreen } from '@/screens/lead-research/CandidateScreen';
import { LeadDiscoveryScreen } from '@/screens/lead-research/LeadDiscoveryScreen';
import { LeadResearchScreen } from '@/screens/lead-research/LeadResearchScreen';
import { Stack } from './stack';

/**
 * CRM › Lead Research: the searches, one candidate, and finding new leads. Called
 * inside the navigator (a group, not a component), which gives each its error boundary.
 */
export const leadResearchScreens = (t: Translate) => (
  <Stack.Group>
    <Stack.Screen
      name="LeadResearch"
      component={LeadResearchScreen}
      options={{ title: t('shell.nav.leadResearch') }}
    />
    <Stack.Screen
      name="Candidate"
      component={CandidateScreen}
      getId={({ params }) => params.id}
      options={{ title: '' }}
    />
    <Stack.Screen
      name="LeadDiscovery"
      component={LeadDiscoveryScreen}
      options={{ title: t('crm.leadResearch.discoverTitle') }}
    />
  </Stack.Group>
);
