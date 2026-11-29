import { GraphQLError } from 'graphql';
import { LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import { runAutoChecks } from './leadQuality.checks';
import { leadFacts, leadModel, type StoredLead } from './leadQuality.lead';
import { LeadQualityModel, type LeadQualityDoc } from './leadQuality.model';
import { enabledItems, scoreLead, type QualityLeadType, type QualityResult } from './leadQuality.rules';
import { evidenceOf, mergeChecks, prepareScore, statusMap, type StoredEvidence } from './leadQuality.service';
import { leadQualityConfigService, SYSTEM_ACTOR, type QualityActor, type QualityConfig } from './leadQualityConfig.service';

/**
 * "Preview score changes": what a recheck would do to a lead's score, worked
 * out exactly as the real one but never written — no evidence, no score, no
 * history event. With `use_draft` the draft scoring model is used, so an admin
 * can see a new model's effect (for example a newly enabled Instagram check)
 * before publishing it.
 *
 * The bulk preview never calls out: it re-scores each lead's stored evidence,
 * and reads Instagram checks from the last stored profile read only.
 */

const BULK_LIMIT = { default: 100, max: 300 };
const TOP_CHANGES = 20;

export interface PreviewOptions {
  external?: boolean;
  deep?: boolean;
  use_draft?: boolean;
  actor?: QualityActor;
}

export interface PreviewChange {
  item_key: string;
  name: string;
  points: number;
  status_before: string;
  status_after: string;
  evidence: string;
  source_url: string;
}

async function configFor(entity_type: QualityLeadType, useDraft: boolean): Promise<{ config: QualityConfig; uses_draft: boolean }> {
  if (useDraft) {
    const draft = await leadQualityConfigService.draft(entity_type);
    if (!draft) throw new GraphQLError('There is no draft scoring model for this lead type to preview.', { extensions: { code: 'BAD_USER_INPUT' } });
    return { config: draft, uses_draft: true };
  }
  return { config: await leadQualityConfigService.published(entity_type), uses_draft: false };
}

/** Item by item, what moved between two results (status or earned points). */
export function changesBetween(before: QualityResult | null, after: QualityResult, items: readonly StoredEvidence[]): PreviewChange[] {
  const old = new Map((before?.criteria ?? []).flatMap((c) => c.items).map((i) => [i.key, i.status]));
  const byKey = new Map(items.map((i) => [i.item_key, i]));
  return after.criteria
    .flatMap((c) => c.items)
    .filter((item) => (old.get(item.key) ?? 'PENDING') !== item.status)
    .map((item) => ({
      item_key: item.key,
      name: item.name,
      points: item.points,
      status_before: old.get(item.key) ?? 'PENDING',
      status_after: item.status,
      evidence: byKey.get(item.key)?.evidence ?? '',
      source_url: byKey.get(item.key)?.source_url ?? '',
    }));
}

export async function previewLeadQuality(entity_type: QualityLeadType, lead_id: string, options: PreviewOptions) {
  const { config, uses_draft } = await configFor(entity_type, options.use_draft === true);
  const prepared = await prepareScore(entity_type, lead_id, { external: options.external, deep: options.deep, actor: options.actor ?? SYSTEM_ACTOR }, config);
  const items = mergeChecks(evidenceOf(prepared.previous), prepared.run.outcomes, prepared.now, prepared.merge);
  const after = scoreLead(config, statusMap(items));
  const before = (prepared.previous?.result as QualityResult | null | undefined) ?? null;
  return {
    entity_type,
    lead_id,
    lead_name: String(prepared.lead[LEAD_NAME_FIELDS[entity_type]] ?? ''),
    config_version: config.version,
    uses_draft,
    before,
    after,
    score_delta: Math.round((after.score - (before?.score ?? 0)) * 100) / 100,
    changes: changesBetween(before, after, items),
    skipped_checks: prepared.run.skipped,
    diagnostics: prepared.diagnostics,
    findings: prepared.findings ?? [],
  };
}

interface BulkRow {
  lead_id: string;
  lead_name: string;
  score_before: number | null;
  score_after: number;
  qualification_before: string;
  qualification_after: string;
}

/** Many leads of one type against the published (or draft) model, from stored evidence and stored Instagram reads only. */
export async function previewLeadQualityBulk(entity_type: QualityLeadType, options: { use_draft?: boolean; limit?: number | null }) {
  const { config, uses_draft } = await configFor(entity_type, options.use_draft === true);
  const limit = Math.min(Math.max(options.limit ?? BULK_LIMIT.default, 1), BULK_LIMIT.max);
  const leads = await leadModel(entity_type).find({}, `_id ${LEAD_NAME_FIELDS[entity_type]} city area instagram_link handle contacts website`).sort({ _id: -1 }).limit(limit).lean();
  const records = await LeadQualityModel.find({ entity_type, lead_id: { $in: leads.map((l) => String(l._id)) } }).lean<LeadQualityDoc[]>();
  const recordOf = new Map(records.map((r) => [r.lead_id, r]));
  const instagramItems = enabledItems(config).filter((item) => item.auto_check.startsWith('INSTAGRAM_'));
  const rows: BulkRow[] = [];
  let fromSnapshots = 0;
  for (const lead of leads as StoredLead[]) {
    const record = recordOf.get(String(lead._id)) ?? null;
    const facts = leadFacts(entity_type, lead);
    const run = instagramItems.length > 0 && facts.instagram_handle ? await runAutoChecks(facts, instagramItems, { external: false, cache_only: true, actor: { id: 'SYSTEM', email: '' } }) : null;
    if (run && run.outcomes.size > 0) fromSnapshots += 1;
    const items = run ? mergeChecks(evidenceOf(record), run.outcomes, new Date()) : evidenceOf(record);
    const after = scoreLead(config, statusMap(items));
    const before = (record?.result as QualityResult | null | undefined) ?? null;
    rows.push({
      lead_id: String(lead._id),
      lead_name: String(lead[LEAD_NAME_FIELDS[entity_type]] ?? ''),
      score_before: before?.score ?? null,
      score_after: after.score,
      qualification_before: before?.qualification ?? '',
      qualification_after: after.qualification,
    });
  }
  const moved = rows.filter((r) => r.score_before !== r.score_after);
  const avg = (values: number[]) => (values.length === 0 ? null : Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 100) / 100);
  return {
    entity_type,
    config_version: config.version,
    uses_draft,
    leads_checked: rows.length,
    leads_with_instagram_reads: fromSnapshots,
    higher: rows.filter((r) => r.score_after > (r.score_before ?? 0)).length,
    lower: rows.filter((r) => r.score_before !== null && r.score_after < r.score_before).length,
    unchanged: rows.length - moved.length,
    newly_qualified: rows.filter((r) => r.qualification_after === 'QUALIFIED' && r.qualification_before !== 'QUALIFIED').length,
    no_longer_qualified: rows.filter((r) => r.qualification_before === 'QUALIFIED' && r.qualification_after !== 'QUALIFIED').length,
    average_before: avg(rows.map((r) => r.score_before).filter((s): s is number => s !== null)),
    average_after: avg(rows.map((r) => r.score_after)),
    top_changes: moved.sort((a, b) => Math.abs(b.score_after - (b.score_before ?? 0)) - Math.abs(a.score_after - (a.score_before ?? 0))).slice(0, TOP_CHANGES),
  };
}
