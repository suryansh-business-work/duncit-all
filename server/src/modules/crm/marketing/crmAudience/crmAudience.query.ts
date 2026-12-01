import type { PipelineStage, Types } from 'mongoose';
import { buildTableFilter, resolveSort, runTableAggregate, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { PRESENCE } from './crmAudience.contact';
import { SOURCES } from './crmAudience.source';
import { FILLED, allOf, anyOf, type AudienceLeadType, type Filter } from './crmAudience.types';

/** Reading leads of several kinds as one list: every read here unions their collections. */

export type CompiledAudience = ReadonlyMap<AudienceLeadType, Filter>;

export interface AudienceLead {
  _id: Types.ObjectId;
  lead_type: AudienceLeadType;
  name?: string;
  city?: string;
  area?: string;
  /** A WhatsApp lead's only. */
  state?: string;
  lead_status?: string;
  priority?: string;
  lead_source?: string;
  assigned_to?: string;
  quality_score?: number | null;
  contacts?: { name?: string; email?: string; mobile_number?: string; whatsapp_number?: string }[];
  /** A WhatsApp lead's only: whether the CRM or the lead said not to write, and whether the number is on WhatsApp. */
  consent?: { do_not_campaign?: boolean; opted_out_at?: Date | null; number_status?: string };
  last_activity_at?: Date | null;
  created_at?: Date;
}

type Projection = (type: AudienceLeadType) => Record<string, unknown>;

const typed: Projection = (type) => ({ lead_type: { $literal: type } });
/** The lead types under one name, with what they are called and where they are. */
const called: Projection = (type) => ({ ...typed(type), name: SOURCES[type].name, city: 1, area: 1, contacts: SOURCES[type].contacts });
const tableRow: Projection = (type) => ({ ...called(type), ...SOURCES[type].row });

/** A type's own documents that match. A filter of nothing is every lead of that type, never every document. */
function matchStages(type: AudienceLeadType, filter: Filter): PipelineStage[] {
  const parts = [SOURCES[type].scope, filter].filter((part) => Object.keys(part).length > 0);
  return parts.length > 0 ? [{ $match: allOf(parts) }] : [];
}

/** The stages that turn a compiled audience into one stream of leads, and the collection they start on. */
function union(audience: CompiledAudience, fields: Projection) {
  const parts = [...audience].map(([type, filter]) => ({
    leads: SOURCES[type].leads,
    stages: [...matchStages(type, filter), { $project: fields(type) }] as PipelineStage[],
  }));
  const [first, ...rest] = parts;
  const stages: PipelineStage[] = [
    ...first.stages,
    ...rest.map((part) => ({ $unionWith: { coll: part.leads.collection.name, pipeline: part.stages } }) as PipelineStage),
  ];
  return { model: first.leads, stages };
}

const TABLE: TableEntityConfig = {
  // Name and place only: matching an address somebody may not read would be reading it.
  searchFields: ['name', 'city', 'area'],
  sortFields: {
    name: 'name',
    city: 'city',
    lead_type: 'lead_type',
    lead_status: 'lead_status',
    priority: 'priority',
    quality_score: 'quality_score',
    last_activity_at: 'last_activity_at',
    created_at: 'created_at',
  },
  filterFields: {
    name: { type: 'string' },
    city: { type: 'string' },
    lead_type: { type: 'enum' },
    lead_status: { type: 'enum' },
    priority: { type: 'enum' },
    quality_score: { type: 'number' },
    last_activity_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** One page of the leads an audience holds. */
export function audiencePage(audience: CompiledAudience, input?: TableQueryInput | null) {
  const { model, stages } = union(audience, tableRow);
  return runTableAggregate<AudienceLead>(model, stages, input, TABLE);
}

/**
 * References to every lead the members table matches for this query, or to rows `from`–`to` of it,
 * counted from 1 in the table's own order. Page and page size are the table's, not the action's.
 */
export function audienceSelectionRefs(
  audience: CompiledAudience,
  input: TableQueryInput | null | undefined,
  rows?: { from: number; to: number }
): PromiseLike<Pick<AudienceLead, '_id' | 'lead_type'>[]> {
  const q = input ?? {};
  const { model, stages } = union(audience, tableRow);
  const match = buildTableFilter(q, TABLE);
  const range: PipelineStage[] = rows ? [{ $sort: resolveSort(q, TABLE) }, { $skip: rows.from - 1 }, { $limit: rows.to - rows.from + 1 }] : [];
  return model
    .aggregate<Pick<AudienceLead, '_id' | 'lead_type'>>([
      ...stages,
      ...(Object.keys(match).length > 0 ? [{ $match: match } as PipelineStage] : []),
      ...range,
      { $project: { lead_type: 1 } },
    ])
    .allowDiskUse(true);
}

export interface AudienceCounts {
  total: number;
  by_type: { lead_type: AudienceLeadType; count: number }[];
  with_email: number;
  with_whatsapp: number;
  unique_emails: number;
}

const counted = (rows: readonly { n: number }[]): number => rows[0]?.n ?? 0;
const HAS_NUMBER = anyOf([PRESENCE.has_whatsapp, PRESENCE.has_mobile]);

/** How big an audience is, and how many of it can be written to. */
export async function audienceCounts(audience: CompiledAudience): Promise<AudienceCounts> {
  const { model, stages } = union(audience, (type) => ({ ...typed(type), contacts: SOURCES[type].contacts }));
  const [facets] = await model
    .aggregate<{
      by_type: { _id: AudienceLeadType; n: number }[];
      with_email: { n: number }[];
      with_whatsapp: { n: number }[];
      unique_emails: { n: number }[];
    }>([
      ...stages,
      {
        $facet: {
          by_type: [{ $group: { _id: '$lead_type', n: { $sum: 1 } } }],
          with_email: [{ $match: PRESENCE.has_email }, { $count: 'n' }],
          with_whatsapp: [{ $match: HAS_NUMBER }, { $count: 'n' }],
          unique_emails: [
            { $unwind: '$contacts' },
            { $match: { 'contacts.email': FILLED } },
            { $group: { _id: { $toLower: '$contacts.email' } } },
            { $count: 'n' },
          ],
        },
      },
    ])
    .allowDiskUse(true);
  const byType = new Map(facets.by_type.map((row) => [row._id, row.n]));
  const by_type = [...audience.keys()].map((lead_type) => ({ lead_type, count: byType.get(lead_type) ?? 0 }));
  return {
    total: by_type.reduce((sum, row) => sum + row.count, 0),
    by_type,
    with_email: counted(facets.with_email),
    with_whatsapp: counted(facets.with_whatsapp),
    unique_emails: counted(facets.unique_emails),
  };
}

/** Just the number of leads, for a list's row. */
export async function audienceSize(audience: CompiledAudience): Promise<number> {
  const { model, stages } = union(audience, () => ({ _id: 1 }));
  const rows = await model.aggregate<{ n: number }>([...stages, { $count: 'n' }]).allowDiskUse(true);
  return counted(rows);
}

/** Every lead in an audience with what a send reads, name and contacts. */
export function audienceLeads(audience: CompiledAudience): PromiseLike<AudienceLead[]> {
  const { model, stages } = union(audience, (type) => ({ ...called(type), state: 1, ...SOURCES[type].consent }));
  return model.aggregate<AudienceLead>(stages).allowDiskUse(true);
}

/** Every lead in an audience, as references. */
export function audienceRefs(audience: CompiledAudience): PromiseLike<Pick<AudienceLead, '_id' | 'lead_type'>[]> {
  const { model, stages } = union(audience, typed);
  return model.aggregate<Pick<AudienceLead, '_id' | 'lead_type'>>(stages).allowDiskUse(true);
}
