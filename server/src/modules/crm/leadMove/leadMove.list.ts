import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { leadTableConfig } from '@modules/crm/crm/crm.service';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';

/**
 * The leads of one type, as Move leads offers them for picking: name, where,
 * status, owner and score — never a phone or an email, which picking a lead
 * does not need. Search, sort, filters and paging follow the CRM's own lead
 * listings.
 */

export interface LeadToMove {
  id: string;
  entity_type: CrmLeadEntityType;
  name: string;
  city: string;
  area: string;
  lead_status: string;
  assigned_to: string;
  quality_score: number | null;
  created_at: string | null;
}

interface StoredRow {
  _id: unknown;
  city?: string | null;
  area?: string | null;
  lead_status?: string | null;
  assigned_to?: string | null;
  quality?: { score?: number | null } | null;
  created_at?: Date | null;
  [field: string]: unknown;
}

/** The CRM listing's own allowlists, with the name column called `name` whatever the type calls it. */
export function moveTableConfig(type: CrmLeadEntityType): TableEntityConfig {
  const nameField = LEAD_NAME_FIELDS[type];
  return leadTableConfig(nameField, {
    sortFields: { name: nameField },
    filterFields: { name: { path: nameField, type: 'string' } },
  });
}

/** runTableQuery pages hydrated documents; their fields are read off a plain copy. */
type PageDoc = { toObject: () => StoredRow };

export function toLeadToMove(type: CrmLeadEntityType, doc: StoredRow): LeadToMove {
  const score = doc.quality?.score;
  return {
    id: String(doc._id),
    entity_type: type,
    name: String(doc[LEAD_NAME_FIELDS[type]] ?? ''),
    city: doc.city ?? '',
    area: doc.area ?? '',
    lead_status: doc.lead_status ?? '',
    assigned_to: doc.assigned_to ?? '',
    quality_score: typeof score === 'number' ? score : null,
    created_at: doc.created_at instanceof Date ? doc.created_at.toISOString() : null,
  };
}

export async function leadsToMove(type: CrmLeadEntityType, input?: TableQueryInput | null) {
  const projection: Record<string, 0 | 1> = {
    [LEAD_NAME_FIELDS[type]]: 1,
    city: 1,
    area: 1,
    lead_status: 1,
    assigned_to: 1,
    'quality.score': 1,
    created_at: 1,
  };
  const { docs, total, page, page_size } = await runTableQuery<PageDoc>(LEAD_MODELS[type], {}, input, moveTableConfig(type), { projection });
  return { total, page, page_size, rows: docs.map((doc) => toLeadToMove(type, doc.toObject())) };
}
