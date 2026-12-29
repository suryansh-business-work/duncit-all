import type { PipelineStage } from 'mongoose';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { stageKey } from '@modules/crm/leadStage/leadStage.rules';
import type { StrategicViewer } from '@modules/crm/strategic/strategic.access';
import { RECORD_LEAD_TYPE, type StrategicOnboardingStatus, type StrategicType } from '@modules/crm/strategic/strategic.constants';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { escapeRegExp } from '@utils/regex';
import { runTableAggregate, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { MAP_LIMITS, NEARBY_TYPES, type NearbyType } from './strategicMap.constants';
import { StrategicMapModel, StrategicMatchModel, type MapDoc, type MatchDoc } from './strategicMap.model';

/**
 * Reading a mapping. A row says where somebody is and how they score; the CRM
 * is joined in as it is now, so the stage, who is on the lead and what they
 * last did are never a copy from when the list was made.
 */

const cityFilter = (viewer: StrategicViewer, field: string): Record<string, unknown> =>
  viewer.city === null ? {} : { [field]: new RegExp(`^${escapeRegExp(viewer.city.trim())}$`, 'i') };

/** What the CRM says of a row's lead at this moment. */
export interface LiveLead {
  lead_status?: string;
  assigned_to?: string;
  next_follow_up_date?: Date | null;
  quality?: { score?: number; qualification?: string } | null;
}

export interface LiveMatch extends MatchDoc {
  lead: LiveLead | null;
  crm_status: string;
  quality_score: number | null;
  last_activity_at: Date | null;
  in_progress: boolean;
}

const LEAD_TYPES = NEARBY_TYPES.map((type) => RECORD_LEAD_TYPE[type]);

const leadLookups = (): PipelineStage[] => [
  ...LEAD_TYPES.map((kind): PipelineStage.Lookup => ({
    $lookup: {
      from: LEAD_MODELS[kind].collection.name,
      localField: 'lead_oid',
      foreignField: '_id',
      as: kind,
      pipeline: [{ $project: { lead_status: 1, assigned_to: 1, next_follow_up_date: 1, 'quality.score': 1, 'quality.qualification': 1, logged_at: { $max: '$activity_log.created_at' } } }],
    },
  })),
  // An id is in one collection only, so at most one of the four found anything.
  { $set: { lead: { $ifNull: [{ $first: { $concatArrays: LEAD_TYPES.map((kind) => `$${kind}`) } }, null] } } },
  { $unset: [...LEAD_TYPES] },
];

/** The last call, message or email sent to the lead, beside what people logged by hand. */
const lastContact = (): PipelineStage[] => [
  {
    $lookup: {
      from: CommunicationLogModel.collection.name,
      localField: 'lead_oid',
      foreignField: 'entity_id',
      as: 'contacted',
      pipeline: [{ $sort: { created_at: -1 } }, { $limit: 1 }, { $project: { created_at: 1 } }],
    },
  },
  { $set: { last_activity_at: { $max: ['$lead.logged_at', { $first: '$contacted.created_at' }] } } },
  { $unset: 'contacted' },
];

/** Stage names that close a lead, as "VENUE|Won", because each lead type has its own stages. */
async function closedStages(): Promise<string[]> {
  const perType = await Promise.all(
    NEARBY_TYPES.map(async (type) => {
      const { won, lost } = await leadStageService.outcomeNames(RECORD_LEAD_TYPE[type]);
      return [...won, ...lost].map((name) => `${type}|${name}`);
    })
  );
  return perType.flat();
}

/** Somebody is on it: the stage is open, and it is assigned, was contacted lately or has a follow-up coming. */
const inProgress = (closed: readonly string[], now: Date) => ({
  $and: [
    { $ne: ['$lead', null] },
    { $not: [{ $in: [{ $concat: ['$entity_type', '|', { $ifNull: ['$lead.lead_status', ''] }] }, [...closed]] }] },
    {
      $or: [
        { $gt: [{ $ifNull: ['$lead.assigned_to', ''] }, ''] },
        { $gte: ['$last_activity_at', new Date(now.getTime() - MAP_LIMITS.activeDays * 24 * 60 * 60 * 1000)] },
        { $gte: ['$lead.next_follow_up_date', now] },
      ],
    },
  ],
});

async function matchStages(anchorId: string, viewer: StrategicViewer, now = new Date()): Promise<PipelineStage[]> {
  return [
    { $match: { anchor_id: anchorId, ...cityFilter(viewer, 'city') } },
    { $set: { lead_oid: { $convert: { input: '$lead_id', to: 'objectId', onError: null, onNull: null } } } },
    ...leadLookups(),
    // A lead deleted since the list was made is nobody's match any more.
    { $match: { $or: [{ lead: { $ne: null } }, { partner_id: { $ne: null } }] } },
    ...lastContact(),
    {
      $set: {
        crm_status: { $ifNull: ['$lead.lead_status', ''] },
        quality_score: { $ifNull: ['$lead.quality.score', null] },
        in_progress: inProgress(await closedStages(), now),
      },
    },
  ];
}

const FARTHEST = 1_000_000;

const MATCHES: TableEntityConfig = {
  searchFields: ['name', 'city', 'area', 'address', 'category', 'topics', 'lead.assigned_to'],
  sortFields: {
    name: 'name',
    entity_type: 'entity_type',
    category: 'category',
    city: 'city',
    distance_km: 'distance_km',
    driving_minutes: 'driving_sort',
    quality_score: 'quality_score',
    compatibility_score: 'score',
    crm_status: 'crm_status',
    last_activity_at: 'last_activity_at',
    onboarding_status: 'onboarding_status',
  },
  filterFields: {
    record_id: { type: 'enum', path: 'target_id' },
    entity_type: { type: 'enum' },
    category: { type: 'string' },
    city: { type: 'string' },
    area: { type: 'string' },
    crm_status: { type: 'enum' },
    onboarding_status: { type: 'enum' },
    in_progress: { type: 'boolean' },
    has_contact: { type: 'boolean' },
    assigned_to: { type: 'string', path: 'lead.assigned_to' },
    distance_km: { type: 'number' },
    quality_score: { type: 'number' },
    compatibility_score: { type: 'number', path: 'score' },
  },
  defaultSort: { score: -1 },
};

export async function matchRows(anchorId: string, query: TableQueryInput | null | undefined, viewer: StrategicViewer) {
  const stages: PipelineStage[] = [...(await matchStages(anchorId, viewer)), { $set: { driving_sort: { $ifNull: ['$driving.minutes', FARTHEST] } } }];
  return runTableAggregate<LiveMatch>(StrategicMatchModel, stages, query, MATCHES);
}

const PAGE = 100;

/** Every match of the same filters, page by page, up to a limit. */
export async function allMatches(anchorId: string, query: TableQueryInput | null | undefined, viewer: StrategicViewer, limit: number): Promise<{ rows: LiveMatch[]; total: number }> {
  const readFrom = async (page: number, before: readonly LiveMatch[]): Promise<{ rows: LiveMatch[]; total: number }> => {
    const { docs, total } = await matchRows(anchorId, { ...query, page, page_size: PAGE }, viewer);
    const rows = [...before, ...docs];
    return rows.length < Math.min(total, limit) && docs.length === PAGE ? readFrom(page + 1, rows) : { rows: rows.slice(0, limit), total };
  };
  return readFrom(1, []);
}

/** These rows of one map, in the order asked for. */
export async function matchesOf(anchorId: string, targetIds: readonly string[], viewer: StrategicViewer): Promise<LiveMatch[]> {
  const rows = await StrategicMatchModel.aggregate<LiveMatch>([...(await matchStages(anchorId, viewer)), { $match: { target_id: { $in: [...targetIds] } } }]);
  const byTarget = new Map(rows.map((row) => [row.target_id, row]));
  return targetIds.map((id) => byTarget.get(id)).filter((row) => row !== undefined);
}

export interface Facets {
  counts: Record<NearbyType, number>;
  in_progress: number;
  crm_statuses: string[];
  categories: string[];
}

/** How many of each kind are listed, and the values its filters can offer. */
export async function matchFacets(anchorId: string, viewer: StrategicViewer): Promise<Facets> {
  const rows = await StrategicMatchModel.aggregate<Pick<LiveMatch, 'entity_type' | 'crm_status' | 'category' | 'in_progress'>>([
    ...(await matchStages(anchorId, viewer)),
    { $project: { entity_type: 1, crm_status: 1, category: 1, in_progress: 1 } },
  ]);
  const values = (pick: (row: (typeof rows)[number]) => string) => [...new Set(rows.map(pick).filter(Boolean))].sort((one, two) => one.localeCompare(two));
  return {
    counts: Object.fromEntries(NEARBY_TYPES.map((type) => [type, rows.filter((row) => row.entity_type === type).length])) as Record<NearbyType, number>,
    in_progress: rows.filter((row) => row.in_progress).length,
    crm_statuses: values((row) => row.crm_status),
    categories: values((row) => row.category),
  };
}

/** The colour each stage carries in the CRM, so a status looks the same here. */
export async function stageTones(): Promise<(type: string, status: string) => string> {
  const perType = await Promise.all(NEARBY_TYPES.map(async (type) => (await leadStageService.cached(RECORD_LEAD_TYPE[type])).map((stage) => [`${type}|${stageKey(stage.name)}`, String(stage.tone)] as const)));
  const tones = new Map<string, string>(perType.flat());
  return (type, status) => tones.get(`${type}|${stageKey(status)}`) ?? 'NEUTRAL';
}

/* ------------------------------- anchors ------------------------------ */

const ANCHORS: TableEntityConfig = {
  searchFields: ['name', 'city', 'area', 'category'],
  sortFields: {
    name: 'name',
    city: 'city',
    category: 'category',
    onboarding_status: 'onboarding_status',
    status: 'status',
    total: 'total',
    radius_km: 'radius_km',
    refreshed_at: 'refreshed_at',
    level: 'level',
    users: 'users',
  },
  filterFields: {
    city: { type: 'string' },
    area: { type: 'string' },
    category: { type: 'string' },
    onboarding_status: { type: 'enum' },
    status: { type: 'enum' },
    total: { type: 'number' },
    refreshed_at: { type: 'date' },
    level: { type: 'number' },
    users: { type: 'number' },
  },
  defaultSort: { name: 1 },
};

export interface AnchorRow extends StrategicEntityDoc {
  map: MapDoc | null;
  status: string;
  total: number;
  onboarding_status: StrategicOnboardingStatus;
}

/** Onboarded partners of one type, each with how its map stands. */
export async function anchorRows(type: StrategicType, query: TableQueryInput | null | undefined, viewer: StrategicViewer) {
  await syncPartners(type);
  const stages: PipelineStage[] = [
    { $match: { entity_type: type, onboarding_status: { $in: ['ONBOARDED', 'IN_PROGRESS'] }, ...cityFilter(viewer, 'city') } },
    { $set: { anchor_id: { $toString: '$_id' } } },
    { $lookup: { from: StrategicMapModel.collection.name, localField: 'anchor_id', foreignField: 'anchor_id', as: 'map' } },
    { $set: { map: { $ifNull: [{ $first: '$map' }, null] } } },
    { $set: { status: { $ifNull: ['$map.status', 'NEVER'] }, total: { $ifNull: ['$map.total', 0] }, radius_km: '$map.radius_km', refreshed_at: '$map.refreshed_at', level: '$map.area.level', users: '$map.area.users' } },
  ];
  return runTableAggregate<AnchorRow>(StrategicEntityModel, stages, query, ANCHORS);
}
