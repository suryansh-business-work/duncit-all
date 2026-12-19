import type { NearbyType } from '@duncit/utils';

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

/** Who the map is drawn around, and where. */
export interface MapAnchor {
  name: string;
  lat?: number | null;
  lng?: number | null;
}
/** Who is on it: a research's partners, or everybody Duncit has nearby. */
export interface MapNetwork extends Pick<StrategicNetwork, 'total' | 'unplaced' | 'truncated'> {
  nodes: readonly {
    entity: Pick<StrategicEntity, 'id' | 'name' | 'lat' | 'lng' | 'location_precision'> & {
      entity_type: NearbyType;
    };
    distance_km?: number | null;
  }[];
}

export type StrategicContactDetails = CrmAppStrategicContactQuery['strategicContact'];
export type StrategicContactRow = StrategicContactDetails['contacts'][number];

/** The lead kinds that take part in the network, as the research calls them. */
export const STRATEGIC_TYPE_OF: Partial<Record<LeadKind, StrategicType>> = {
  HOST_LEAD: 'HOST',
  VENUE_LEAD: 'VENUE',
  COMMUNITY_LEAD: 'COMMUNITY',
};
