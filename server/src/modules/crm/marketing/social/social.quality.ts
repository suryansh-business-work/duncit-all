import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { SocialPostModel } from './social.model';
import { SocialScheduledPostModel } from './social.publish.model';
import { loadCalendarSettings } from './social.calendar.settings';
import { askForJson, text } from './social.llm';
import { isBlank, judgedHash, plannedContent, publishedContent, qualityFacts, qualityImages, type PlannedPostFacts, type QualityContent } from './social.quality.content';
import { SocialPostQualityModel, type CalendarRef, type ParameterScore, type QualityVerdict, type SocialCalendarKind, type StoredQuality } from './social.quality.model';

/**
 * How good a post is, judged by the AI on the parameters the team keeps in
 * Social Calendar › Settings. The AI scores each parameter; the post's score is
 * worked out here from those, so it always adds up. A check is kept with a hash
 * of what was judged: an edit, or other parameters, shows it as out of date.
 */

/** How many posts one call checks; the AI is asked about each on its own. */
export const MAX_CHECKS = 10;
const MAX_SCORE = 10;

export interface QualityMark {
  score: number;
  stale: boolean;
  checked_at: string;
}

export type PubQuality = QualityVerdict & { checked_at: string; stale: boolean };

export interface QualityCheckResult extends CalendarRef {
  quality: PubQuality | null;
  /** Why there is none. */
  message: string | null;
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

const clampScore = (value: unknown): number => Math.max(0, Math.min(MAX_SCORE, Math.round(Number(value) || 0)));

/** The answer's scores by the parameter's number; what names no parameter of ours is left out. */
function scoresOf(answer: Record<string, unknown>, parameters: readonly string[]): ParameterScore[] {
  const rows = Array.isArray(answer.parameters) ? answer.parameters : [];
  const byNumber = new Map<number, Record<string, unknown>>();
  for (const row of rows) {
    if (typeof row === 'object' && row !== null) byNumber.set(Number((row as Record<string, unknown>).n), row as Record<string, unknown>);
  }
  return parameters.flatMap((name, index) => {
    const row = byNumber.get(index + 1);
    return row && row.score !== undefined ? [{ name, score: clampScore(row.score), reason: text(row.reason), fix: text(row.fix) }] : [];
  });
}

/** The post's score: the parameters' average, out of 100. */
const overall = (scores: readonly ParameterScore[]): number =>
  Math.round((scores.reduce((total, item) => total + item.score, 0) / (scores.length * MAX_SCORE)) * 100);

async function judge(content: QualityContent, parameters: readonly string[], userId: string, detail: string): Promise<QualityVerdict> {
  if (isBlank(content)) badInput('Write something or add media before checking the quality.');
  const answer = await askForJson({
    task: 'marketing.social_post_quality',
    systemKey: 'social.post_quality',
    userKey: 'social.post_quality.user',
    variables: { parameters: parameters.map((name, index) => `${index + 1}. ${name}`).join('\n'), post: qualityFacts(content) },
    detail,
    maxTokens: 3000,
    images: qualityImages(content),
    userId,
  });
  const scores = scoresOf(answer, parameters);
  if (scores.length === 0) throw new GraphQLError('The AI did not score any parameter. Try again.', { extensions: { code: 'AI_UNREADABLE' } });
  return { score: overall(scores), summary: text(answer.summary), parameters: scores, improved_text: text(answer.improved_text) };
}

const pubQuality = (verdict: QualityVerdict, checkedAt: Date, stale: boolean): PubQuality => ({
  score: verdict.score,
  summary: verdict.summary,
  parameters: verdict.parameters.map(({ name, score, reason, fix }) => ({ name, score, reason, fix })),
  improved_text: verdict.improved_text,
  checked_at: checkedAt.toISOString(),
  stale,
});

interface SyncedFacts {
  platform: string;
  text?: string | null;
  media_url?: string | null;
}

/** What a post on the calendar is judged on; null when there is no such post. */
async function contentOf({ kind, id }: CalendarRef): Promise<QualityContent | null> {
  if (!isValidObjectId(id)) return null;
  if (kind === 'PLANNED') {
    const post = await SocialScheduledPostModel.findById(id).select('text media media_url media_type targets.platform captions post_type first_comment').lean<PlannedPostFacts>();
    return post ? plannedContent(post) : null;
  }
  const post = await SocialPostModel.findById(id).select('platform text media_url').lean<SyncedFacts>();
  return post ? publishedContent(post) : null;
}

/** Check one post and keep the result. A later check replaces it. */
async function checkOne(ref: CalendarRef, parameters: readonly string[], userId: string): Promise<PubQuality> {
  const content = await contentOf(ref);
  if (!content) badInput('This post is no longer there.');
  const verdict = await judge(content, parameters, userId, `${ref.kind} ${ref.id}`);
  const checkedAt = new Date();
  await SocialPostQualityModel.updateOne(
    { kind: ref.kind, post_id: ref.id },
    { $set: { ...verdict, judged_hash: judgedHash(content, parameters), checked_at: checkedAt, checked_by: userId } },
    { upsert: true }
  );
  return pubQuality(verdict, checkedAt, false);
}

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The marks of posts of one kind, by id, for whoever already holds the posts. */
export async function qualityMarks(kind: SocialCalendarKind, posts: readonly { id: string; content: QualityContent }[]): Promise<Map<string, QualityMark>> {
  if (posts.length === 0) return new Map();
  const [rows, settings] = await Promise.all([
    SocialPostQualityModel.find({ kind, post_id: { $in: posts.map((post) => post.id) } })
      .select('post_id score judged_hash checked_at')
      .lean<Pick<StoredQuality, 'post_id' | 'score' | 'judged_hash' | 'checked_at'>[]>(),
    loadCalendarSettings(),
  ]);
  const contents = new Map(posts.map((post) => [post.id, post.content]));
  return new Map(
    rows.flatMap((row) => {
      const content = contents.get(row.post_id);
      if (!content) return [];
      const stale = row.judged_hash !== judgedHash(content, settings.quality_parameters);
      return [[row.post_id, { score: row.score, stale, checked_at: row.checked_at.toISOString() }] as const];
    })
  );
}

/** Forget the checks of posts that are gone. */
export async function forgetQuality(refs: readonly CalendarRef[]): Promise<void> {
  if (refs.length === 0) return;
  await SocialPostQualityModel.deleteMany({ $or: refs.map(({ kind, id }) => ({ kind, post_id: id })) });
}

export const socialQualityService = {
  /** Check several posts; one that cannot be checked says why and does not stop the others. */
  async check(refs: readonly CalendarRef[], userId: string): Promise<QualityCheckResult[]> {
    if (refs.length === 0) badInput('Pick at least one post to check.');
    if (refs.length > MAX_CHECKS) badInput(`Check at most ${MAX_CHECKS} posts at a time.`);
    const { quality_parameters: parameters } = await loadCalendarSettings();
    return Promise.all(
      refs.map(async ({ kind, id }) => {
        try {
          return { kind, id, quality: await checkOne({ kind, id }, parameters, userId), message: null };
        } catch (error) {
          if (!(error instanceof GraphQLError)) logs.server.error('social-quality', 'check', { error, kind, post_id: id, msg: 'a quality check failed' });
          return { kind, id, quality: null, message: reasonOf(error) };
        }
      })
    );
  },

  /** Words not saved yet, judged as they stand; nothing is kept. */
  async checkDraft(content: QualityContent, userId: string): Promise<PubQuality> {
    const { quality_parameters: parameters } = await loadCalendarSettings();
    return pubQuality(await judge(content, parameters, userId, 'composer'), new Date(), false);
  },

  /** The last check of one post, whole; null when it never had one. */
  async get(ref: CalendarRef): Promise<PubQuality | null> {
    const [row, content, settings] = await Promise.all([
      SocialPostQualityModel.findOne({ kind: ref.kind, post_id: ref.id }).lean<StoredQuality>(),
      contentOf(ref),
      loadCalendarSettings(),
    ]);
    if (!row || !content) return null;
    return pubQuality(row, row.checked_at, row.judged_hash !== judgedHash(content, settings.quality_parameters));
  },

  /** After a save, when the team asked for it: checked in the background, and a failure is only logged. */
  async autoCheck(id: string, userId: string): Promise<void> {
    const { quality_auto_check: wanted, quality_parameters: parameters } = await loadCalendarSettings();
    if (!wanted) return;
    await checkOne({ kind: 'PLANNED', id }, parameters, userId);
  },
};

/** Off in the background: the marketer gets the saved post back without waiting for the AI. */
export function autoCheckInBackground(id: string, userId: string): void {
  socialQualityService.autoCheck(id, userId).catch((error: unknown) => {
    logs.server.warn('social-quality', 'autoCheck', { error, post_id: id, msg: 'the quality check after a save failed' });
  });
}
