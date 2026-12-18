import type {
  StrategicCompatibility as GqlCompatibility,
  StrategicContact as GqlContact,
  StrategicEntity as GqlEntity,
  StrategicJob as GqlJob,
  StrategicMapNetwork as GqlMap,
  StrategicMapNode as GqlNode,
  StrategicResult as GqlResult,
  StrategicRoute as GqlRoute,
  StrategicScoreEvidence as GqlScores,
} from '@duncit/gql-types';

/** The generated types, narrowed to the fields this package's documents ask for. */

export type Entity = Omit<GqlEntity, 'topics' | 'district' | 'state' | 'postal_code' | 'partner_id' | 'qualification'>;
export type Route = Pick<GqlRoute, 'distance_km' | 'minutes'>;
export type Compatibility = GqlCompatibility;

export type Result = Pick<GqlResult, 'id' | 'past_events' | 'pricing' | 'capacity' | 'member_count' | 'distance_km' | 'distance_approximate' | 'evidence_count'> & {
  entity: Entity;
  driving?: Route | null;
  compatibility?: Pick<GqlCompatibility, 'score'> | null;
};

export type MapNodeEntity = Pick<GqlEntity, 'id' | 'entity_type' | 'name' | 'lat' | 'lng' | 'location_precision'>;
export type MapNode = Pick<GqlNode, 'distance_km'> & { entity: MapNodeEntity };
export type MapNetwork = Pick<GqlMap, 'total' | 'unplaced' | 'truncated'> & { nodes: MapNode[] };

export type Job = Pick<
  GqlJob,
  | 'id'
  | 'anchor_id'
  | 'anchor_name'
  | 'status'
  | 'phase'
  | 'progress'
  | 'minutes_left'
  | 'notes'
  | 'error_message'
  | 'requested_by'
  | 'scheduled'
  | 'ai_tokens'
  | 'ai_cost_usd'
  | 'created_at'
  | 'finished_at'
> & {
  config: Pick<GqlJob['config'], 'radius_km' | 'targets'>;
  stats: Pick<GqlJob['stats'], 'discovered' | 'verified' | 'duplicates' | 'crm_created' | 'crm_enriched' | 'pending' | 'connections' | 'outside_radius' | 'unconfirmed_location'>;
};

export type JobRow = Pick<GqlJob, 'id' | 'status' | 'created_at'> & { config: Pick<GqlJob['config'], 'radius_km'> };

export type ContactDetails = Omit<GqlContact, 'entity'> & { entity: Entity };

export type ScoreEvidence = Omit<GqlScores, 'anchor' | 'target' | 'walking' | 'driving'> & {
  anchor: Entity;
  target: Entity;
  walking?: Route | null;
  driving?: Route | null;
};
