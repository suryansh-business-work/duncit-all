import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { allUsersExist, ownerNamesOf } from '../userNames';
import { impactRank, suggestionKey } from './competitor.analysis';
import { parseLink, sourceKey, type ParsedLink } from './competitor.links';
import { CompetitorBusinessModel, CompetitorModel, CompetitorSourceModel } from './competitor.model';
import { CompetitorCandidateModel, CompetitorSearchModel, CompetitorSuggestionModel, type CompetitorCandidateDoc, type CompetitorSearchDoc, type CompetitorSuggestionDoc } from './competitor.results.model';
import { competitorService } from './competitor.service';
import { LEVELS, LIMITS, SUGGESTION_AREAS, SUGGESTION_STATUSES } from './competitor.types';
import { checked } from './competitor.validate';
import { candidateView, searchView, suggestionView } from './competitor.view';

/** The action items, and the competitors the internet search found: what a person decides on. */

const refuse = (message: string, code = 'BAD_USER_INPUT'): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

export const SUGGESTION_TABLE: TableEntityConfig = {
  searchFields: ['title', 'detail', 'why', 'note'],
  sortFields: { title: 'title', impact: 'impact_rank', status: 'status', area: 'area', due_at: 'due_at', times_suggested: 'times_suggested', created_at: 'created_at', last_suggested_at: 'last_suggested_at' },
  filterFields: {
    status: { type: 'enum' },
    area: { type: 'enum' },
    impact: { type: 'enum' },
    effort: { type: 'enum' },
    origin: { type: 'enum' },
    assignee_id: { type: 'string' },
    due_at: { type: 'date' },
    created_at: { type: 'date' },
    times_suggested: { type: 'number' },
  },
  defaultSort: { impact_rank: -1, created_at: -1 },
};

export const CANDIDATE_TABLE: TableEntityConfig = {
  searchFields: ['name', 'website', 'city', 'why'],
  sortFields: { name: 'name', fit_score: 'fit_score', city: 'city', status: 'status', created_at: 'created_at' },
  filterFields: { status: { type: 'enum' }, fit_score: { type: 'number' }, city: { type: 'string' }, created_at: { type: 'date' } },
  defaultSort: { fit_score: -1, created_at: -1 },
};

const NEW_SUGGESTION = z.object({
  business_id: z.string().trim().min(1),
  title: z.string().trim().min(3).max(LIMITS.suggestion_title),
  detail: z.string().trim().max(LIMITS.suggestion_detail).default(''),
  area: z.enum(SUGGESTION_AREAS).default('OTHER'),
  impact: z.enum(LEVELS).default('MEDIUM'),
  effort: z.enum(LEVELS).default('MEDIUM'),
  competitor_ids: z.array(z.string()).max(20).default([]),
});

/** What can change on several at once; a field left out stays as it is, and null clears the person or the date. */
const CHANGE = z.object({
  status: z.enum(SUGGESTION_STATUSES).optional(),
  impact: z.enum(LEVELS).optional(),
  effort: z.enum(LEVELS).optional(),
  assignee_id: z.string().trim().max(60).nullable().optional(),
  due_at: z.coerce.date().nullable().optional(),
  note: z.string().trim().max(LIMITS.notes).optional(),
});

const withoutNulls = (input: unknown, clearable: readonly string[] = []): Record<string, unknown> =>
  Object.fromEntries(Object.entries((input ?? {}) as Record<string, unknown>).filter(([key, value]) => value !== undefined && (value !== null || clearable.includes(key))));

async function named(docs: readonly CompetitorSuggestionDoc[]) {
  const ids = (list: readonly string[]) => [...new Set(list)].filter((id) => isValidObjectId(id));
  const [businesses, competitors, people] = await Promise.all([
    CompetitorBusinessModel.find({ _id: { $in: ids(docs.map((doc) => doc.business_id)) } }).select('name').lean(),
    CompetitorModel.find({ _id: { $in: ids(docs.flatMap((doc) => doc.competitor_ids ?? [])) } }).select('name').lean(),
    ownerNamesOf(docs.filter((doc) => isValidObjectId(doc.assignee_id)).map((doc) => ({ owner_user_id: doc.assignee_id }))),
  ]);
  const businessNames = new Map(businesses.map(({ _id, name }) => [String(_id), name]));
  const competitorNames = new Map(competitors.map(({ _id, name }) => [String(_id), name]));
  return docs.map((doc) =>
    suggestionView(doc, {
      business: businessNames.get(doc.business_id) ?? '',
      competitors: (doc.competitor_ids ?? []).map((id) => competitorNames.get(id) ?? '').filter(Boolean),
      assignee: people.get(doc.assignee_id ?? '') ?? '',
    })
  );
}

async function checkAssignee(id: string | null | undefined): Promise<void> {
  if (id && !(await allUsersExist([id]))) refuse('Pick somebody from the list.');
}

const onlyIds = (ids: readonly string[], what: 'suggestion' | 'result'): string[] => {
  const valid = [...new Set(ids)].filter((id) => isValidObjectId(id));
  if (valid.length === 0) refuse(`Pick at least one ${what}.`);
  if (valid.length > LIMITS.bulk) refuse(`Change up to ${LIMITS.bulk} ${what}s at a time.`);
  return valid;
};

export const suggestionService = {
  async table(query?: TableQueryInput | null, scope: { business_id?: string | null; competitor_id?: string | null } = {}) {
    const base = { ...(scope.business_id ? { business_id: scope.business_id } : {}), ...(scope.competitor_id ? { competitor_ids: scope.competitor_id } : {}) };
    const { docs, total, page, page_size } = await runTableQuery<CompetitorSuggestionDoc>(CompetitorSuggestionModel, base, query, SUGGESTION_TABLE);
    return { rows: await named(docs), total, page, page_size };
  },

  async create(input: unknown, userId: string) {
    const value = await checked(NEW_SUGGESTION, withoutNulls(input));
    await competitorService.business(value.business_id);
    try {
      const doc = await CompetitorSuggestionModel.create({ ...value, key: suggestionKey(value.title), impact_rank: impactRank(value.impact), origin: 'MANUAL', created_by: userId, updated_by: userId });
      const [row] = await named([doc.toObject() as CompetitorSuggestionDoc]);
      return row;
    } catch (error) {
      if (isDuplicateKeyError(error)) return refuse('This business already has a suggestion with these words.', 'CONFLICT');
      throw error;
    }
  },

  async update(ids: readonly string[], input: unknown, userId: string) {
    const valid = onlyIds(ids, 'suggestion');
    const change = await checked(CHANGE, withoutNulls(input, ['assignee_id', 'due_at']));
    await checkAssignee(change.assignee_id);
    const set: Record<string, unknown> = { ...change, updated_by: userId };
    if ('assignee_id' in change) set.assignee_id = change.assignee_id ?? '';
    if (change.impact) set.impact_rank = impactRank(change.impact);
    if (change.status) set.done_at = change.status === 'DONE' ? new Date() : null;
    await CompetitorSuggestionModel.updateMany({ _id: { $in: valid } }, { $set: set });
    return named(await CompetitorSuggestionModel.find({ _id: { $in: valid } }).lean<CompetitorSuggestionDoc[]>());
  },

  async remove(id: string): Promise<boolean> {
    const result = isValidObjectId(id) ? await CompetitorSuggestionModel.deleteOne({ _id: id }) : { deletedCount: 0 };
    if (result.deletedCount === 0) refuse('This suggestion is no longer here.', 'NOT_FOUND');
    return true;
  },
};

async function candidateDoc(id: string): Promise<CompetitorCandidateDoc> {
  const doc = isValidObjectId(id) ? await CompetitorCandidateModel.findById(id).lean<CompetitorCandidateDoc>() : null;
  return doc ?? refuse('This result is no longer here.', 'NOT_FOUND');
}

const SEARCHES_SHOWN = 10;

export const candidateService = {
  async table(query?: TableQueryInput | null, businessId?: string | null) {
    const { docs, total, page, page_size } = await runTableQuery<CompetitorCandidateDoc>(CompetitorCandidateModel, businessId ? { business_id: businessId } : {}, query, CANDIDATE_TABLE);
    return { rows: docs.map(candidateView), total, page, page_size };
  },

  async searches(businessId?: string | null) {
    const docs = await CompetitorSearchModel.find(businessId ? { business_id: businessId } : {}).sort({ created_at: -1 }).limit(SEARCHES_SHOWN).lean<CompetitorSearchDoc[]>();
    return docs.map(searchView);
  },

  /** Track it: the candidate becomes a competitor with the accounts the search found. A second press changes nothing. */
  async add(id: string, userId: string) {
    const candidate = await candidateDoc(id);
    if (candidate.status === 'ADDED') return refuse('This competitor was already added.', 'CONFLICT');
    const links = (candidate.links ?? []).map((link) => parseLink(link)).filter((link): link is ParsedLink => link !== null);
    const known = await CompetitorSourceModel.find({ owner: 'COMPETITOR', key: { $in: links.map(sourceKey) }, removed_at: null }).select('owner_id').lean();
    if (known.length > 0) return refuse('One of these accounts is already tracked under another competitor.', 'CONFLICT');
    const created = await competitorService.create(
      { name: candidate.name, description: candidate.why, city: candidate.city, business_ids: [candidate.business_id], links: candidate.links },
      userId
    );
    await CompetitorModel.updateOne({ _id: created.id }, { $set: { origin: 'FOUND' } });
    await CompetitorCandidateModel.updateOne({ _id: id }, { $set: { status: 'ADDED', competitor_id: created.id, decided_by: userId, decided_at: new Date() } });
    return { ...created, origin: 'FOUND' };
  },

  async dismiss(ids: readonly string[], userId: string): Promise<number> {
    const valid = onlyIds(ids, 'result');
    const result = await CompetitorCandidateModel.updateMany({ _id: { $in: valid }, status: 'NEW' }, { $set: { status: 'DISMISSED', decided_by: userId, decided_at: new Date() } });
    return result.modifiedCount;
  },
};
