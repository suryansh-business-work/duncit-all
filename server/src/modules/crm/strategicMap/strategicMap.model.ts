import { Schema, model, type InferSchemaType } from 'mongoose';
import { ONBOARDING_STATUSES, RECORD_TYPES, LOCATION_PRECISIONS } from '@modules/crm/strategic/strategic.constants';
import { factorSchema } from '@modules/crm/strategic/strategic.model';
import { CENTRE_GROUPS, CENTRE_SOURCES, MAP_LIMITS, MAP_STATUSES, NEARBY_TYPES } from './strategicMap.constants';

/**
 * Nearby mapping's own collections: one map per record, and one row per record
 * found around it. Names, stages and contacts stay in the CRM and are read from
 * there, so a row can never show yesterday's status.
 */

const stamps = { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false } as const;
const actorSchema = new Schema({ id: { type: String, default: null }, name: { type: String, default: '' } }, { _id: false });

/** The address a map was measured from, kept as it was then. */
const centreSchema = new Schema(
  {
    key: { type: String, required: true },
    group: { type: String, enum: CENTRE_GROUPS, required: true },
    source: { type: String, enum: CENTRE_SOURCES, required: true },
    label: { type: String, default: '' },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    precision: { type: String, enum: LOCATION_PRECISIONS, required: true },
    /** A person's own address: shown to onboarding and CRM managers only, never exported. */
    is_private: { type: Boolean, default: false },
  },
  { _id: false }
);

const count = { type: Number, default: 0 } as const;

/** Who is inside the radius, counted when the list was made. */
const areaSchema = new Schema(
  {
    hosts: { type: Number, required: true },
    venues: { type: Number, required: true },
    host_leads: { type: Number, required: true },
    venue_leads: { type: Number, required: true },
    users: { type: Number, required: true },
    booked_users: { type: Number, required: true },
    selected_users: { type: Number, required: true },
    city_only_users: { type: Number, required: true },
    city_only_city: { type: String, default: '' },
    level: { type: Number, required: true },
    counted_at: { type: Date, required: true },
  },
  { _id: false }
);

const mapSchema = new Schema(
  {
    anchor_id: { type: String, required: true, unique: true },
    status: { type: String, enum: MAP_STATUSES, default: 'NEVER' },
    centre: { type: centreSchema, default: null },
    radius_km: { type: Number, default: MAP_LIMITS.radiusKm.default },
    types: { type: [String], enum: NEARBY_TYPES, default: () => [...NEARBY_TYPES] },
    category_ids: { type: [String], default: [] },
    area: { type: areaSchema, default: null },
    total: count,
    /** True when one type had more records in reach than a mapping keeps. */
    truncated: { type: Boolean, default: false },
    message: { type: String, default: '' },
    refreshed_at: { type: Date, default: null },
    attempted_at: { type: Date, default: null },
    refreshed_by: { type: actorSchema, default: () => ({}) },
    /** Set while a mapping is being written: a second one waits instead of mixing its rows in. */
    locked_until: { type: Date, default: null },
    /** The scheduled run that last did this map. */
    run_id: { type: String, default: null },
  },
  stamps
);
mapSchema.index({ run_id: 1 });

const routeSchema = new Schema(
  { distance_km: { type: Number, required: true }, minutes: { type: Number, required: true }, at: { type: Date, required: true } },
  { _id: false }
);

const matchSchema = new Schema(
  {
    anchor_id: { type: String, required: true },
    /** The record found, by its Strategic record id. */
    target_id: { type: String, required: true },
    entity_type: { type: String, enum: RECORD_TYPES, required: true },
    lead_id: { type: String, default: null },
    partner_id: { type: String, default: null },
    /** Other CRM leads that are the same business; they are not listed again. */
    also_lead_ids: { type: [String], default: [] },
    name: { type: String, required: true },
    category: { type: String, default: '' },
    topics: { type: [String], default: [] },
    city: { type: String, default: '' },
    area: { type: String, default: '' },
    address: { type: String, default: '' },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    precision: { type: String, enum: LOCATION_PRECISIONS, required: true },
    onboarding_status: { type: String, enum: ONBOARDING_STATUSES, required: true },
    /** Straight line from the map's centre. */
    distance_km: { type: Number, required: true },
    approximate: { type: Boolean, required: true },
    driving: { type: routeSchema, default: null },
    walking: { type: routeSchema, default: null },
    /** The two points the routes were measured between. */
    route_key: { type: String, default: '' },
    score: { type: Number, required: true },
    breakdown: { type: [factorSchema], default: [] },
    rules_version: { type: Number, required: true },
    has_contact: { type: Boolean, default: false },
    first_seen_at: { type: Date, required: true },
    last_seen_at: { type: Date, required: true },
  },
  stamps
);
// One row per pair: mapping the same place again updates it instead of adding another.
matchSchema.index({ anchor_id: 1, target_id: 1 }, { unique: true });
matchSchema.index({ anchor_id: 1, distance_km: 1 });
matchSchema.index({ target_id: 1 });

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    auto_refresh: { type: Boolean, default: true },
    every_days: { type: Number, default: MAP_LIMITS.everyDays.default },
    /** HH:mm in the time zone set in Admin. */
    run_time: { type: String, default: MAP_LIMITS.runTime },
    default_radius_km: { type: Number, default: MAP_LIMITS.radiusKm.default },
    target_hosts: { type: Number, default: MAP_LIMITS.targets.hosts },
    target_venues: { type: Number, default: MAP_LIMITS.targets.venues },
    target_users: { type: Number, default: MAP_LIMITS.targets.users },
    next_run_at: { type: Date, default: null },
    /** The run in progress; null between runs. */
    run_id: { type: String, default: null },
    last_started_at: { type: Date, default: null },
    last_finished_at: { type: Date, default: null },
    last_mapped: count,
    last_failed: count,
    updated_by: { type: actorSchema, default: () => ({}) },
  },
  stamps
);

/** Google's answer for one address, so the same address is asked for once a month at most. */
const geocodeSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, default: null },
  created_at: { type: Date, default: Date.now, expires: MAP_LIMITS.geocodeDays * 24 * 60 * 60 },
});

type Lean<T> = T & { _id: unknown; created_at: Date; updated_at: Date };
export type StoredFactor = InferSchemaType<typeof factorSchema>;
export type MapCentre = InferSchemaType<typeof centreSchema>;
export type MapRoute = InferSchemaType<typeof routeSchema>;
export type MapArea = InferSchemaType<typeof areaSchema>;
export type MapDoc = Lean<InferSchemaType<typeof mapSchema>>;
export type MatchDoc = Lean<Omit<InferSchemaType<typeof matchSchema>, 'breakdown'> & { breakdown: StoredFactor[] }>;
export type MapSettingsDoc = Lean<InferSchemaType<typeof settingsSchema>>;

export const StrategicMapModel = model('StrategicNearbyMap', mapSchema, 'strategic_nearby_maps');
export const StrategicMatchModel = model('StrategicNearbyMatch', matchSchema, 'strategic_nearby_matches');
export const StrategicMapSettingsModel = model('StrategicNearbySettings', settingsSchema, 'strategic_nearby_settings');
export const StrategicGeocodeModel = model('StrategicGeocode', geocodeSchema, 'strategic_geocodes');
