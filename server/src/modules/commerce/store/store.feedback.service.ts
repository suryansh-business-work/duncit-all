import { displayFrom, userDisplayMap } from '@modules/access/user/user.display';
import type { ReviewStatus } from '@modules/venues/productReview/productReview.model';
import { isTestServer } from '@config/url-configs';
import { badInput, notFound, scalarText, toObjectId } from './store.shared';
import { STORE_FEEDBACK_SOURCES, StoreFeedbackModel, type IStoreFeedback, type StoreFeedbackSource } from './storeFeedback.model';

type Doc = Record<string, unknown>;

const MAX_WORDS = 1000;
const MAX_NAME = 60;
const HOME_RATING = 4;

function wordsOf(input: Doc) {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) badInput('Choose 1 to 5 stars');
  const comment = scalarText(input.comment).trim();
  if (!comment) badInput('Write the review');
  if (comment.length > MAX_WORDS) badInput(`A review holds up to ${MAX_WORDS} characters`);
  return { rating, comment };
}

/** Rows with the writer's name: the account's own, or the one an operator typed. */
async function named(rows: IStoreFeedback[]) {
  const people = await userDisplayMap(rows.flatMap((row) => (row.user_id ? [String(row.user_id)] : [])));
  return rows.map(({ _id, user_id, name, created_at, updated_at: _updated, ...row }) => ({
    ...row,
    id: String(_id),
    name: user_id ? displayFrom(people, user_id).name : name,
    by_shopper: user_id !== null,
    created_at: created_at.toISOString(),
  }));
}

/** Approved reviews of the store fit for the home page, newest first. Samples show only off production. */
export async function homeFeedback(limit: number) {
  const hidden: StoreFeedbackSource[] = (await isTestServer()) ? [] : ['SAMPLE'];
  const rows = await StoreFeedbackModel.find({ status: 'APPROVED', rating: { $gte: HOME_RATING }, source: { $nin: hidden } })
    .sort({ created_at: -1 })
    .limit(limit)
    .lean<IStoreFeedback[]>();
  return named(rows);
}

/** A signed-in shopper's review of the store. It waits for an operator, and so does every change to it. */
export async function submitFeedback(userId: string, input: Doc) {
  await StoreFeedbackModel.findOneAndUpdate(
    { user_id: toObjectId(userId) },
    { $set: { ...wordsOf(input), source: 'STORE', status: 'PENDING' } },
    { upsert: true, setDefaultsOnInsert: true, runValidators: true }
  );
  return true;
}

export const storeAdminFeedbackService = {
  /** Every review of the store, the waiting ones first. */
  async list(status?: ReviewStatus | null) {
    const rows = await StoreFeedbackModel.find(status ? { status } : {}).sort({ created_at: -1 }).lean<IStoreFeedback[]>();
    const waiting = (row: IStoreFeedback) => Number(row.status === 'PENDING');
    return named([...rows].sort((a, b) => waiting(b) - waiting(a)));
  },

  /** Add one a customer sent elsewhere, or correct one added before. A shopper's own words cannot be edited. */
  async save(id: string | null | undefined, input: Doc) {
    const name = scalarText(input.name).trim();
    if (!name) badInput('Enter who said it');
    if (name.length > MAX_NAME) badInput(`A name holds up to ${MAX_NAME} characters`);
    const source = scalarText(input.source) as StoreFeedbackSource;
    if (source === 'STORE' || !STORE_FEEDBACK_SOURCES.includes(source)) badInput('Choose where the review came from');
    const fields = { ...wordsOf(input), name, source, user_id: null };
    if (!id) {
      const created = await StoreFeedbackModel.create({ ...fields, status: 'APPROVED' });
      return (await named([created.toObject()]))[0];
    }
    const saved = await StoreFeedbackModel.findOneAndUpdate({ _id: toObjectId(id), user_id: null }, { $set: fields }, { new: true, runValidators: true }).lean<IStoreFeedback>();
    return saved ? (await named([saved]))[0] : notFound('That review cannot be edited: it is gone, or a shopper wrote it');
  },

  async setStatus(id: string, status: ReviewStatus) {
    const res = await StoreFeedbackModel.updateOne({ _id: toObjectId(id) }, { $set: { status } }, { runValidators: true });
    if (res.matchedCount === 0) notFound('Review not found');
    return true;
  },

  async remove(id: string) {
    await StoreFeedbackModel.deleteOne({ _id: toObjectId(id) });
    return true;
  },
};
