import { randomInt } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { validate } from '@utils/validate';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { SURVEY_CODE_LENGTH, type ExternalSurveyStatus } from './externalSurvey.constants';
import { ExternalSurveyModel, ExternalSurveyResponseModel, type IExternalSurvey, type IExternalSurveyResponse } from './externalSurvey.model';
import { answerableCount, surveyUrl, toResponsePub, toSurveyPub } from './externalSurvey.present';
import { externalSurveyInputSchema } from './externalSurvey.validator';
import { surveyLogService } from './surveyLog.service';
import type { SurveyLogEvent } from './surveyLog.model';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const MAX_CODE_TRIES = 5;

const notFound = () => new GraphQLError('Survey not found', { extensions: { code: 'NOT_FOUND' } });
const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** A malformed id reads as "not there" rather than a cast error from Mongoose. */
export const objectId = (id: string) => (Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null);

const newCode = () => Array.from({ length: SURVEY_CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const isDuplicateCode = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000 && String((error as Error).message).includes('code');

/** Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1). */
const SURVEY_TABLE: TableEntityConfig = {
  searchFields: ['title', 'description', 'code'],
  sortFields: { title: 'title', audience: 'audience', mode: 'mode', status: 'status', views: 'views', created_at: 'created_at', updated_at: 'updated_at' },
  filterFields: {
    title: { type: 'string' },
    audience: { type: 'enum' },
    mode: { type: 'enum' },
    status: { type: 'enum' },
    views: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { updated_at: -1 },
};

const RESPONSE_TABLE: TableEntityConfig = {
  searchFields: ['name', 'email'],
  sortFields: { created_at: 'created_at', completed_at: 'completed_at', progress: 'progress', status: 'status', email: 'email', duration_seconds: 'duration_seconds' },
  filterFields: {
    status: { type: 'enum' },
    email_verified: { type: 'boolean' },
    email: { type: 'string' },
    progress: { type: 'number' },
    created_at: { type: 'date' },
    completed_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

async function present(doc: IExternalSurvey) {
  return toSurveyPub(doc, await surveyUrl(doc.audience, doc.code));
}

async function log(event: SurveyLogEvent, doc: Pick<IExternalSurvey, '_id' | 'title' | 'audience'>, actorId: string | null, detail?: string) {
  await surveyLogService.record({
    channel: 'EXTERNAL',
    event,
    source: 'PORTAL',
    survey_id: String(doc._id),
    survey_title: doc.title,
    audience: doc.audience,
    actor_id: actorId,
    detail: detail ?? null,
  });
}

async function findSurvey(id: string): Promise<IExternalSurvey> {
  const _id = objectId(id);
  const doc = _id ? await ExternalSurveyModel.findById(_id).lean<IExternalSurvey>() : null;
  if (!doc) throw notFound();
  return doc;
}

/** Insert with a fresh public code; a collision (astronomically rare) just draws again. */
async function insertWithCode(fields: Record<string, unknown>): Promise<IExternalSurvey> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop -- each try depends on the previous one failing
      const doc = await ExternalSurveyModel.create({ ...fields, code: newCode() });
      return doc.toObject<IExternalSurvey>();
    } catch (error) {
      if (!isDuplicateCode(error) || attempt >= MAX_CODE_TRIES) throw error;
    }
  }
}

export const externalSurveyService = {
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IExternalSurvey>(ExternalSurveyModel, {}, input, SURVEY_TABLE);
    const rows = await Promise.all(docs.map(present));
    return { rows, total, page, page_size };
  },

  async getById(id: string) {
    const _id = objectId(id);
    const doc = _id ? await ExternalSurveyModel.findById(_id).lean<IExternalSurvey>() : null;
    return doc ? present(doc) : null;
  },

  async create(raw: unknown, actorId: string) {
    const input = await validate(externalSurveyInputSchema, raw);
    const doc = await insertWithCode({ ...input, status: 'DRAFT', created_by: actorId, updated_by: actorId });
    await log('SURVEY_CREATED', doc, actorId);
    return present(doc);
  },

  async update(id: string, raw: unknown, actorId: string) {
    const input = await validate(externalSurveyInputSchema, raw);
    const current = await findSurvey(id);
    // A live survey must keep something to answer; emptying it is a draft's privilege.
    if (current.status === 'PUBLISHED' && input.questions.every((q) => q.type === 'SECTION')) {
      throw badInput('A published survey needs at least one question. Close it first to empty it.');
    }
    const doc = await ExternalSurveyModel.findByIdAndUpdate(current._id, { $set: { ...input, updated_by: actorId } }, { new: true, runValidators: true })
      .orFail(notFound)
      .lean<IExternalSurvey>();
    await log('SURVEY_UPDATED', doc, actorId);
    return present(doc);
  },

  /** A copy as a fresh draft with its own link; responses stay with the original. */
  async duplicate(id: string, actorId: string, title?: string | null) {
    const src = await findSurvey(id);
    const copy = {
      title: title?.trim() || src.title,
      description: src.description,
      audience: src.audience,
      mode: src.mode,
      cover_image_url: src.cover_image_url,
      questions: src.questions,
      thank_you_title: src.thank_you_title,
      thank_you_message: src.thank_you_message,
      cta_label: src.cta_label,
      cta_url: src.cta_url,
      show_progress: src.show_progress,
      close_at: src.close_at,
      response_limit: src.response_limit,
    };
    const doc = await insertWithCode({ ...copy, status: 'DRAFT', created_by: actorId, updated_by: actorId });
    await log('SURVEY_CREATED', doc, actorId, `Copied from ${String(src._id)}`);
    return present(doc);
  },

  async setStatus(id: string, status: ExternalSurveyStatus, actorId: string) {
    const current = await findSurvey(id);
    if (status === 'PUBLISHED' && answerableCount(current) === 0) {
      throw badInput('Add at least one question before publishing');
    }
    const set: Record<string, unknown> = { status, updated_by: actorId };
    if (status === 'PUBLISHED' && !current.published_at) set.published_at = new Date();
    const doc = await ExternalSurveyModel.findByIdAndUpdate(current._id, { $set: set }, { new: true })
      .orFail(notFound)
      .lean<IExternalSurvey>();
    const events: Partial<Record<ExternalSurveyStatus, SurveyLogEvent>> = { PUBLISHED: 'SURVEY_PUBLISHED', CLOSED: 'SURVEY_CLOSED' };
    await log(events[status] ?? 'SURVEY_UPDATED', doc, actorId, `Status ${current.status} → ${status}`);
    return present(doc);
  },

  /**
   * Deletes a survey nobody has finished. Once a person has completed it the
   * answers are a record — close it instead, so the link stops taking answers
   * and the record stays.
   */
  async remove(id: string, actorId: string) {
    const current = await findSurvey(id);
    if (await ExternalSurveyResponseModel.exists({ survey_id: current._id, status: 'COMPLETED' })) {
      throw badInput('This survey has completed responses. Close it instead of deleting it.');
    }
    await ExternalSurveyResponseModel.deleteMany({ survey_id: current._id });
    await ExternalSurveyModel.deleteOne({ _id: current._id });
    await log('SURVEY_DELETED', current, actorId);
    return true;
  },

  async responsesTable(surveyId: string, input?: TableQueryInput | null) {
    const survey = await findSurvey(surveyId);
    const { docs, total, page, page_size } = await runTableQuery<IExternalSurveyResponse>(
      ExternalSurveyResponseModel,
      { survey_id: survey._id },
      input,
      RESPONSE_TABLE
    );
    return { rows: docs.map((r) => toResponsePub(r, survey)), total, page, page_size };
  },

  async response(id: string) {
    const _id = objectId(id);
    const r = _id ? await ExternalSurveyResponseModel.findById(_id).lean<IExternalSurveyResponse>() : null;
    if (!r) return null;
    const survey = await ExternalSurveyModel.findById(r.survey_id).select('title code questions').lean<IExternalSurvey>();
    return toResponsePub(r, survey);
  },

  /** Removes one response (spam, a test). Logged, so the record of its removal stays. */
  async removeResponse(id: string, actorId: string) {
    const _id = objectId(id);
    const r = _id ? await ExternalSurveyResponseModel.findByIdAndDelete(_id).lean<IExternalSurveyResponse>() : null;
    if (!r) throw new GraphQLError('Response not found', { extensions: { code: 'NOT_FOUND' } });
    const survey = await ExternalSurveyModel.findById(r.survey_id).select('title audience').lean<IExternalSurvey>();
    await surveyLogService.record({
      channel: 'EXTERNAL',
      event: 'RESPONSE_DELETED',
      source: 'PORTAL',
      survey_id: String(r.survey_id),
      survey_title: survey?.title ?? '',
      audience: survey?.audience ?? r.audience,
      response_id: String(r._id),
      respondent_email: r.email ?? null,
      actor_id: actorId,
    });
    return true;
  },
};
