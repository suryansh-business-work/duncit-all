import type {
  StrategicCompatibility as GqlCompatibility,
  StrategicContact as GqlContact,
  StrategicEntity as GqlEntity,
  StrategicJob as GqlJob,
  StrategicMapNetwork as GqlMap,
  StrategicMapNode as GqlNode,
  StrategicNearbyAreaUser as GqlAreaUser,
  StrategicNearbyCentre as GqlCentre,
  StrategicNearbyCentres as GqlCentres,
  StrategicNearbyContact as GqlNearbyContact,
  StrategicNearbyMap as GqlNearbyMap,
  StrategicNearbyMatch as GqlMatch,
  StrategicNearbyPdf as GqlPdf,
  StrategicNearbyPins as GqlPins,
  StrategicNearbyRecord as GqlRecord,
  StrategicNearbyShortlist as GqlNearbyShortlist,
  StrategicResult as GqlResult,
  StrategicRoute as GqlRoute,
  StrategicScoreEvidence as GqlScores,
} from '@duncit/gql-types';
import type { NearbyType } from '@duncit/utils';

/** The generated types, narrowed to the fields this package's documents ask for. */

export type Entity = Omit<GqlEntity, 'topics' | 'district' | 'state' | 'postal_code' | 'partner_id' | 'qualification'>;
export type Route = Pick<GqlRoute, 'distance_km' | 'minutes'>;
export type Compatibility = GqlCompatibility;

export type Result = Pick<GqlResult, 'id' | 'past_events' | 'pricing' | 'capacity' | 'member_count' | 'distance_km' | 'distance_approximate' | 'evidence_count'> & {
  entity: Entity;
  driving?: Route | null;
  compatibility?: Pick<GqlCompatibility, 'score'> | null;
};

export type MapNodeEntity = Pick<GqlEntity, 'id' | 'name' | 'lat' | 'lng' | 'location_precision'> & { entity_type: NearbyType };
/** Who the map is drawn around, and where. */
export type MapAnchor = Pick<GqlEntity, 'name' | 'lat' | 'lng'>;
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

/* ------------------------------- nearby ------------------------------- */

export type NearbyRecord = Omit<GqlRecord, '__typename' | 'partner_id'>;
export type NearbyCentre = Omit<GqlCentre, '__typename' | 'last_used_at'>;
export type NearbyCentres = Pick<GqlCentres, 'instagram'> & { options: NearbyCentre[] };
export type NearbyArea = Omit<NonNullable<GqlNearbyMap['area']>, '__typename'>;
export type NearbyAreaUser = Omit<GqlAreaUser, '__typename'>;
export type NearbyMap = Omit<GqlNearbyMap, '__typename' | 'anchor' | 'centre' | 'category_ids' | 'attempted_at' | 'area'> & { anchor: NearbyRecord; centre?: NearbyCentre | null; area?: NearbyArea | null };
export type NearbyMatch = Omit<GqlMatch, '__typename' | 'driving' | 'walking' | 'partner_id' | 'first_seen_at' | 'last_seen_at'> & { driving?: Route | null; walking?: Route | null };
export type NearbyPins = Pick<GqlPins, 'total'> & { pins: Array<Pick<GqlPins['pins'][number], 'record_id' | 'entity_type' | 'name' | 'lat' | 'lng' | 'distance_km'>> };
export type NearbyContact = Omit<GqlNearbyContact, '__typename' | 'match'> & { match: NearbyMatch };
export type NearbyPdf = Omit<GqlPdf, '__typename' | 'rows'> & { rows: Array<Omit<GqlPdf['rows'][number], '__typename' | 'record'> & { record: NearbyRecord }> };
export type NearbyShortlist = Pick<GqlNearbyShortlist, 'id' | 'name' | 'note' | 'created_by' | 'created_at'> & { records: Array<Pick<GqlRecord, 'id' | 'name' | 'entity_type'>> };
