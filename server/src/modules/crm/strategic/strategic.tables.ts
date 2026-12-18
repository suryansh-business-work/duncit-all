import type { PipelineStage } from 'mongoose';
import { escapeRegExp } from '@utils/regex';
import { runTableAggregate, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { StrategicViewer } from './strategic.access';
import { STRATEGIC_LIMITS, type StrategicType } from './strategic.constants';
import { entitiesByIds, syncPartners } from './strategic.entities';
import { settleJobs } from './strategic.jobs';
import { StrategicEntityModel, StrategicEvidenceModel, StrategicRelationModel, type StrategicEntityDoc, type StrategicRelationDoc } from './strategic.model';
import { loadProfiles } from './strategic.profile';
import { scoreFrom } from './strategic.score';
import { compatibilityView, detailsView, entityView, routeView } from './strategic.view';

/**
 * The lists: anchors to research around, and what was found around one. Both
 * are filtered, sorted and paged by the database; the details a row shows are
 * then read for that page alone.
 */

const cityFilter = (viewer: StrategicViewer, field: string): Record<string, unknown> =>
  viewer.city === null ? {} : { [field]: new RegExp(`^${escapeRegExp(viewer.city.trim())}$`, 'i') };

const ANCHORS: TableEntityConfig = {
  searchFields: ['name', 'city', 'area', 'category'],
  sortFields: {
    name: 'name',
    city: 'city',
    category: 'category',
    onboarding_status: 'onboarding_status',
    research_status: 'research_status',
    last_researched_at: 'last_researched_at',
    connections: 'connections',
  },
  filterFields: {
    city: { type: 'string' },
    area: { type: 'string' },
    category: { type: 'string' },
    onboarding_status: { type: 'enum' },
    research_status: { type: 'enum' },
    last_researched_at: { type: 'date' },
    connections: { type: 'number' },
  },
  defaultSort: { name: 1 },
};

export async function anchorsTable(type: StrategicType, query: TableQueryInput | null | undefined, viewer: StrategicViewer) {
  await Promise.all([syncPartners(type), settleJobs()]);
  const stages: PipelineStage[] = [{ $match: { entity_type: type, onboarding_status: { $in: ['ONBOARDED', 'IN_PROGRESS'] }, ...cityFilter(viewer, 'city') } }];
  const { docs, total, page, page_size } = await runTableAggregate<StrategicEntityDoc>(StrategicEntityModel, stages, query, ANCHORS);
  return { rows: docs.map((doc) => entityView(doc)), total, page, page_size };
}

const RESULTS: TableEntityConfig = {
  searchFields: ['name', 'city', 'area', 'category', 'topics'],
  sortFields: {
    name: 'name',
    entity_type: 'entity_type',
    category: 'category',
    city: 'city',
    distance_km: 'distance_sort',
    driving_minutes: 'driving_sort',
    quality_score: 'quality_score',
    compatibility_score: 'compatibility_score',
    crm_status: 'crm_status',
  },
  filterFields: {
    entity_type: { type: 'enum' },
    crm_status: { type: 'enum' },
    onboarding_status: { type: 'enum' },
    city: { type: 'string' },
    category: { type: 'string' },
    distance_km: { type: 'number' },
    driving_minutes: { type: 'number' },
    quality_score: { type: 'number' },
    compatibility_score: { type: 'number' },
  },
  defaultSort: { compatibility_score: -1 },
};

/** A place with no known distance sorts as farther than every measured one. */
const FARTHEST = 1_000_000;

interface ResultRow {
  target_id: string;
  distance_km: number | null;
  compatibility_score?: number | null;
}

/** The same standing `crmStatusOf` gives one record, computed for the whole list. */
const crmStatus = (jobId: string | null) => {
  const hasLead = { $ne: [{ $ifNull: ['$target.lead_id', null] }, null] };
  return {
    $switch: {
      branches: [
        { case: { $ne: ['$target.onboarding_status', 'NOT_ONBOARDED'] }, then: 'ONBOARDED' },
        { case: { $and: [hasLead, jobId !== null, { $eq: ['$target.added_job_id', jobId] }] }, then: 'NEW' },
        { case: hasLead, then: 'EXISTING' },
      ],
      default: 'PENDING',
    },
  };
};

function resultStages(anchorId: string, jobId: string | null, viewer: StrategicViewer): PipelineStage[] {
  const isFirst = { $eq: ['$a_id', anchorId] };
  return [
    { $match: { $or: [{ a_id: anchorId }, { b_id: anchorId }], ...(jobId ? { job_ids: jobId } : {}) } },
    { $set: { target_id: { $cond: [isFirst, '$b_id', '$a_id'] }, forward: { $cond: [isFirst, '$a_to_b', '$b_to_a'] } } },
    { $set: { target_oid: { $toObjectId: '$target_id' } } },
    { $lookup: { from: StrategicEntityModel.collection.name, localField: 'target_oid', foreignField: '_id', as: 'target' } },
    { $unwind: '$target' },
    { $match: cityFilter(viewer, 'target.city') },
    {
      $project: {
        target_id: 1,
        name: '$target.name',
        entity_type: '$target.entity_type',
        category: '$target.category',
        topics: '$target.topics',
        city: '$target.city',
        area: '$target.area',
        onboarding_status: '$target.onboarding_status',
        quality_score: '$target.quality_score',
        compatibility_score: '$forward.score',
        distance_km: 1,
        distance_sort: { $ifNull: ['$distance_km', FARTHEST] },
        driving_minutes: '$driving.minutes',
        driving_sort: { $ifNull: ['$driving.minutes', FARTHEST] },
        crm_status: crmStatus(jobId),
      },
    },
  ];
}

const evidenceCounts = async (ids: readonly string[]): Promise<Map<string, number>> => {
  const rows = await StrategicEvidenceModel.aggregate<{ _id: string; count: number }>([{ $match: { entity_id: { $in: [...ids] } } }, { $group: { _id: '$entity_id', count: { $sum: 1 } } }]);
  return new Map(rows.map((row) => [row._id, row.count]));
};

/** Full result rows for these targets of an anchor, in the order given. */
export async function resultRows(anchorId: string, targetIds: readonly string[], jobId: string | null) {
  const ids = [...targetIds];
  const [targets, relations, evidence] = await Promise.all([
    entitiesByIds(ids),
    StrategicRelationModel.find({
      $or: [
        { a_id: anchorId, b_id: { $in: ids } },
        { b_id: anchorId, a_id: { $in: ids } },
      ],
    }).lean<StrategicRelationDoc[]>(),
    evidenceCounts(ids),
  ]);
  const profiles = new Map((await loadProfiles(targets)).map((profile) => [String(profile.entity._id), profile]));
  const relationOf = new Map(relations.map((relation) => [relation.a_id === anchorId ? relation.b_id : relation.a_id, relation]));
  return ids.flatMap((id) => {
    const profile = profiles.get(id);
    const relation = relationOf.get(id);
    if (!profile || !relation) return [];
    return [
      {
        id: String(relation._id),
        entity: entityView(profile.entity, jobId),
        ...detailsView(profile),
        distance_km: relation.distance_km ?? null,
        distance_approximate: relation.approximate,
        walking: routeView(relation.walking),
        driving: routeView(relation.driving),
        compatibility: compatibilityView(scoreFrom(relation, anchorId)),
        matching_topics: [...relation.matching_topics],
        evidence_count: evidence.get(id) ?? 0,
      },
    ];
  });
}

export async function resultsTable(anchorId: string, jobId: string | null, query: TableQueryInput | null | undefined, viewer: StrategicViewer) {
  const { docs, total, page, page_size } = await runTableAggregate<ResultRow>(StrategicRelationModel, resultStages(anchorId, jobId, viewer), query, RESULTS);
  const ids = docs.map((row) => row.target_id);
  return { rows: await resultRows(anchorId, ids, jobId), total, page, page_size };
}

const PAGE = 100;

/** Every match of the same filters, page by page, up to a limit. */
export async function allResults(anchorId: string, jobId: string | null, query: TableQueryInput | null | undefined, viewer: StrategicViewer, limit: number) {
  const found: ResultRow[] = [];
  let total = 0;
  let page = 1;
  do {
    const batch = await runTableAggregate<ResultRow>(StrategicRelationModel, resultStages(anchorId, jobId, viewer), { ...query, page, page_size: PAGE }, RESULTS);
    found.push(...batch.docs);
    total = batch.total;
    page += 1;
  } while (found.length < Math.min(total, limit) && (page - 1) * PAGE < total);
  return { rows: found.slice(0, limit), total };
}

/** What the map draws: the same matches as the table, light enough to show at once. Those with no known place are only counted. */
export async function mapNetwork(anchor: StrategicEntityDoc, jobId: string | null, query: TableQueryInput | null | undefined, viewer: StrategicViewer) {
  const { rows, total } = await allResults(String(anchor._id), jobId, query, viewer, STRATEGIC_LIMITS.mapNodes);
  const entities = new Map((await entitiesByIds(rows.map((row) => row.target_id))).map((entity) => [String(entity._id), entity]));
  const nodes = rows.flatMap((row) => {
    const entity = entities.get(row.target_id);
    return entity?.geo ? [{ entity: entityView(entity, jobId), distance_km: row.distance_km ?? null, compatibility_score: row.compatibility_score ?? null }] : [];
  });
  return { anchor: entityView(anchor), nodes, total, unplaced: rows.length - nodes.length, truncated: total > rows.length };
}
