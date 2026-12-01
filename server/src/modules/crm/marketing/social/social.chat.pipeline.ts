import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { leadPageUrl } from '@modules/crm/crm/leadLinks';
import { MarketingLeadModel, type MarketingLeadDoc } from '../leads/marketingLead.model';

/**
 * Where a chat's person is in the Marketing lead pipeline: which pipeline and
 * stage, since when, and the CRM record they became once handed to sales. What
 * "In the lead pipeline" on a chat opens.
 */
export interface PipelineLead {
  id: string;
  name: string;
  pipeline: MarketingLeadDoc['pipeline'];
  stage: MarketingLeadDoc['stage'];
  source: MarketingLeadDoc['source'];
  created_at: string | null;
  /** The CRM record it became; null while it is in Marketing's pipeline only. */
  crm_type: CrmLeadEntityType | null;
  crm_id: string | null;
  /** That record's page in the CRM portal. */
  crm_url: string | null;
}

function crmType(ref: MarketingLeadDoc['crm_ref']): CrmLeadEntityType | null {
  if (!ref?.kind) return null;
  // A record moved to another kind since says which; until then it is the kind it was promoted to.
  return ref.lead_type ?? `${ref.kind}_LEAD`;
}

/** The CRM record a lead became, and its page. */
function crmRecord(ref: MarketingLeadDoc['crm_ref']): Pick<PipelineLead, 'crm_type' | 'crm_id' | 'crm_url'> {
  const type = crmType(ref);
  return type && ref ? { crm_type: type, crm_id: ref.id, crm_url: leadPageUrl(type, ref.id) } : { crm_type: null, crm_id: null, crm_url: null };
}

/** The pipeline leads with these ids, by id; one query for all of them. */
export async function pipelineLeads(ids: readonly (string | null)[]): Promise<Map<string, PipelineLead>> {
  const wanted = [...new Set(ids.filter((id): id is string => id !== null))];
  if (wanted.length === 0) return new Map();
  const leads = await MarketingLeadModel.find({ _id: { $in: wanted } })
    .select('name pipeline stage source crm_ref created_at')
    .lean<MarketingLeadDoc[]>();
  return new Map(
    leads.map((lead) => [
      String(lead._id),
      {
        id: String(lead._id),
        name: lead.name,
        pipeline: lead.pipeline,
        stage: lead.stage,
        source: lead.source,
        created_at: lead.created_at?.toISOString() ?? null,
        ...crmRecord(lead.crm_ref),
      },
    ])
  );
}
