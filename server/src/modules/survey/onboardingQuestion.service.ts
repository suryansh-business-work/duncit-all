import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { validate } from '@utils/validate';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { OnboardingQuestionModel, type IOnboardingQuestion, type OnboardingQuestionKind } from './onboardingQuestion.model';
import { onboardingQuestionInputSchema } from './onboardingQuestion.validator';

const toPub = (doc: IOnboardingQuestion) => ({
  id: String(doc._id),
  kind: doc.kind,
  question: doc.question,
  answer: doc.answer,
  tags: doc.tags ?? [],
  is_active: doc.is_active,
  sort_order: doc.sort_order,
  created_at: doc.created_at.toISOString(),
  updated_at: doc.updated_at.toISOString(),
});

export type OnboardingQuestionPub = ReturnType<typeof toPub>;

/** Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1). */
const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['question', 'answer', 'tags'],
  sortFields: {
    question: 'question',
    kind: 'kind',
    sort_order: 'sort_order',
    is_active: 'is_active',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    question: { type: 'string' },
    kind: { type: 'enum' },
    sort_order: { type: 'number' },
    is_active: { type: 'boolean' },
    created_at: { type: 'date' },
  },
  defaultSort: { sort_order: 1, created_at: -1 },
};

const notFound = () => new GraphQLError('Onboarding question not found', { extensions: { code: 'NOT_FOUND' } });

/** A malformed id reads as "not there" rather than a cast error from Mongoose. */
const objectId = (id: string) => (Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null);

/** What the Onboarding AI reads: every active question, optionally narrowed to one kind plus GENERAL. */
export interface KnowledgeEntry {
  kind: OnboardingQuestionKind;
  question: string;
  answer: string;
  tags: string[];
}

export const onboardingQuestionService = {
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IOnboardingQuestion>(
      OnboardingQuestionModel,
      {},
      input,
      TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async getById(id: string) {
    const _id = objectId(id);
    if (!_id) return null;
    const doc = await OnboardingQuestionModel.findById(_id);
    return doc ? toPub(doc) : null;
  },

  async create(raw: unknown) {
    const input = await validate(onboardingQuestionInputSchema, raw);
    const doc = await OnboardingQuestionModel.create(input);
    return toPub(doc);
  },

  async update(id: string, raw: unknown) {
    const input = await validate(onboardingQuestionInputSchema, raw);
    const _id = objectId(id);
    const doc = _id
      ? await OnboardingQuestionModel.findByIdAndUpdate(
          _id,
          { $set: input },
          { new: true, runValidators: true }
        )
      : null;
    if (!doc) throw notFound();
    return toPub(doc);
  },

  async remove(id: string) {
    const _id = objectId(id);
    if (!_id) throw notFound();
    const doc = await OnboardingQuestionModel.findByIdAndDelete(_id);
    if (!doc) throw notFound();
    return true;
  },

  /** The knowledge base the Onboarding AI answers from, in the table's own order. */
  async knowledge(): Promise<KnowledgeEntry[]> {
    const docs = await OnboardingQuestionModel.find({ is_active: true })
      .select('kind question answer tags')
      .sort({ kind: 1, sort_order: 1, created_at: -1 })
      .lean<KnowledgeEntry[]>();
    return docs.map(({ kind, question, answer, tags }) => ({ kind, question, answer, tags: tags ?? [] }));
  },
};
