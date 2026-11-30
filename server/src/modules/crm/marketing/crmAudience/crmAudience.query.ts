import type { PipelineStage, Types } from 'mongoose';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { runTableAggregate, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { PRESENCE } from './crmAudience.contact';
import { FILLED, anyOf, type Filter } from './crmAudience.types';

/** Reading leads of several kinds as one list: every read here unions the five collections. */

export type CompiledAudience = ReadonlyMap<CrmLeadEntityType, Filter>;

interface UnionModel {
  aggregate<T>(pipeline: PipelineStage[]): { allowDiskUse(allow: boolean): PromiseLike<T[]> } & PromiseLike<T[]>;
  collection: { name: string };
}
const modelOf = (type: CrmLeadEntityType) => LEAD_MODELS[type] as unknown as UnionModel;

export interface AudienceLead {
  _id: Types.ObjectId;
  lead_type: CrmLeadEntityType;
  name?: string;
  city?: string;
  area?: string;
  lead_status?: string;
  priority?: string;
  lead_source?: string;
  assigned_to?: string;
  quality_score?: number | null;
  contacts?: { name?: string; email?: string; mobile_number?: string; whatsapp_number?: string }[];
  has_instagram?: boolean;
  last_activity_at?: Date | null;
  created_at?: Date;
}

const project = (type: CrmLeadEntityType): Record<string, unknown> => ({
  lead_type: { $literal: type },
  name: `$${LEAD_NAME_FIELDS[type]}`,
  city: 1,
  area: 1,
  lead_status: 1,
  priority: 1,
  lead_source: 1,
  assigned_to: 1,
  quality_score: { $ifNull: ['$quality.score', null] },
  contacts: 1,
  instagram_link: 1,
  social_links: 1,
  last_activity_at: { $max: '$activity_log.created_at' },
  created_at: 1,
});

/** The stages that turn a compiled audience into one stream of leads, and the model they start on. */
function union(audience: CompiledAudience, fields: (type: CrmLeadEntityType) => Record<string, unknown>) {
  const parts = [...audience].map(([type, filter]) => ({
    type,
    stages: [...(Object.keys(filter).length > 0 ? [{ $match: filter }] : []), { $project: fields(type) }] as PipelineStage[],
  }));
  const [first, ...rest] = parts;
  const stages: PipelineStage[] = [
    ...first.stages,
    ...rest.map((part) => ({ $unionWith: { coll: modelOf(part.type).collection.name, pipeline: part.stages } }) as PipelineStage),
  ];
  return { model: modelOf(first.type), stages };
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
  const { model, stages } = union(audience, project);
  return runTableAggregate<AudienceLead>(model, stages, input, TABLE);
}

export interface AudienceCounts {
  total: number;
  by_type: { lead_type: CrmLeadEntityType; count: number }[];
  with_email: number;
  with_whatsapp: number;
  unique_emails: number;
}

const counted = (rows: { n: number }[] | undefined): number => rows?.[0]?.n ?? 0;
const HAS_NUMBER = anyOf([PRESENCE.has_whatsapp, PRESENCE.has_mobile]);

/** How big an audience is, and how many of it can be written to. */
export async function audienceCounts(audience: CompiledAudience): Promise<AudienceCounts> {
  const { model, stages } = union(audience, (type) => ({ lead_type: { $literal: type }, contacts: 1 }));
  const [facets] = await model
    .aggregate<{
      by_type: { _id: CrmLeadEntityType; n: number }[];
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
  const byType = new Map((facets?.by_type ?? []).map((row) => [row._id, row.n]));
  const by_type = [...audience.keys()].map((lead_type) => ({ lead_type, count: byType.get(lead_type) ?? 0 }));
  return {
    total: by_type.reduce((sum, row) => sum + row.count, 0),
    by_type,
    with_email: counted(facets?.with_email),
    with_whatsapp: counted(facets?.with_whatsapp),
    unique_emails: counted(facets?.unique_emails),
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
  const { model, stages } = union(audience, (type) => ({
    lead_type: { $literal: type },
    name: `$${LEAD_NAME_FIELDS[type]}`,
    city: 1,
    contacts: 1,
  }));
  return model.aggregate<AudienceLead>(stages).allowDiskUse(true);
}

/** Every lead in an audience, as references. */
export function audienceRefs(audience: CompiledAudience): PromiseLike<{ _id: Types.ObjectId; lead_type: CrmLeadEntityType }[]> {
  const { model, stages } = union(audience, (type) => ({ lead_type: { $literal: type } }));
  return model.aggregate<{ _id: Types.ObjectId; lead_type: CrmLeadEntityType }>(stages).allowDiskUse(true);
}
