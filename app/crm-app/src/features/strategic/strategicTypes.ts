import type {
  CrmAppStrategicContactQuery,
  CrmAppStrategicEntityFieldsFragment,
  CrmAppStrategicJobFieldsFragment,
  CrmAppStrategicMapNetworkQuery,
  CrmAppStrategicResultsTableQuery,
  CrmAppStrategicScoreFieldsFragment,
  StrategicType,
} from '@/generated/graphql/graphql';
import type { LeadKind } from '@/features/leads/leadKinds';

export type { StrategicType };
export type StrategicEntity = CrmAppStrategicEntityFieldsFragment;
export type StrategicJob = CrmAppStrategicJobFieldsFragment;
export type StrategicPair = CrmAppStrategicScoreFieldsFragment;
export type StrategicResult =
  CrmAppStrategicResultsTableQuery['strategicResultsTable']['rows'][number];
export type StrategicNetwork = CrmAppStrategicMapNetworkQuery['strategicMapNetwork'];
export type StrategicContactDetails = CrmAppStrategicContactQuery['strategicContact'];
export type StrategicContactRow = StrategicContactDetails['contacts'][number];

/** The lead kinds that take part in the network, as the research calls them. */
export const STRATEGIC_TYPE_OF: Partial<Record<LeadKind, StrategicType>> = {
  HOST_LEAD: 'HOST',
  VENUE_LEAD: 'VENUE',
  COMMUNITY_LEAD: 'COMMUNITY',
};

/** The lead a partner of each type is in the CRM. */
export const STRATEGIC_LEAD_KIND: Record<StrategicType, LeadKind> = {
  HOST: 'HOST_LEAD',
  VENUE: 'VENUE_LEAD',
  COMMUNITY: 'COMMUNITY_LEAD',
};
