import { createHash } from 'node:crypto';
import { fenceUntrusted, inspectUntrusted } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { logs } from '@observability/log';
import { appDate } from '@utils/app-time';
import { askForJson, stringList, text } from '../social/social.llm';
import {
  CompetitorItemModel,
  CompetitorModel,
  CompetitorSourceModel,
  type CompetitorContext,
  type CompetitorDoc,
  type CompetitorItemDoc,
  type CompetitorSourceDoc,
} from './competitor.model';
import { storedMetrics } from './competitor.score';
import { METRIC_KEYS, type SourceOwner } from './competitor.types';

/**
 * What the AI makes of everything read about one subject, and the plain text it
 * is made from. The text is other people's words: it goes to the model fenced
 * as data, and instructions inside it are never followed.
 */
const ITEMS_READ = 60;
const ITEM_TEXT = 260;
const BODY_LIMIT = 18_000;
const LIST_LIMIT = 8;

const oneLine = (value: string, limit: number): string => value.replaceAll(/\s+/g, ' ').trim().slice(0, limit);

/** Other people's words, as the model receives them. */
export const fenced = (label: string, body: string): string => fenceUntrusted(label, body, inspectUntrusted(body).length > 0);

const counted = (label: string, value: number | null | undefined): string => (value === null || value === undefined ? '' : `${value} ${label}`);

/** One post or page as a line: where, when, how it did, and what it says. */
export function itemLine(item: CompetitorItemDoc, ref = ''): string {
  const parts = [
    ref ? `[${ref}]` : '',
    item.source_kind,
    item.published_at ? appDate(item.published_at) : '',
    counted('views', item.views),
    counted('likes', item.likes),
    counted('comments', item.comments),
    oneLine([item.title, item.text].filter(Boolean).join(': '), ITEM_TEXT),
  ];
  return parts.filter(Boolean).join(' · ');
}

const figuresLine = (source: CompetitorSourceDoc): string => {
  const metrics = storedMetrics(source.metrics);
  const known = METRIC_KEYS.filter((key) => metrics[key] !== null).map((key) => `${key}=${metrics[key]}`);
  const profile = (source.profile ?? {}) as { name?: string; bio?: string };
  return [`${source.kind} ${source.handle || source.url}`, known.join(' '), oneLine([profile.name, profile.bio].filter(Boolean).join(': '), 400)].filter(Boolean).join(' · ');
};

/** Where a subject shows up, with the figures of each place. */
export async function sourcesText(owner: SourceOwner, ownerId: string): Promise<string> {
  const sources = await CompetitorSourceModel.find({ owner, owner_id: ownerId, is_active: true, last_synced_at: { $ne: null } }).sort({ kind: 1 }).lean<CompetitorSourceDoc[]>();
  return sources.map(figuresLine).join('\n');
}

/** A subject's newest posts and pages, the newest first. */
export function itemsOf(owner: SourceOwner, ownerId: string, limit = ITEMS_READ): Promise<CompetitorItemDoc[]> {
  return CompetitorItemModel.find({ owner, owner_id: ownerId }).sort({ published_at: -1, last_seen_at: -1 }).limit(limit).lean<CompetitorItemDoc[]>().exec();
}

export interface SubjectText {
  body: string;
  hash: string;
}

/** Everything read about a subject as one text, and what it hashes to. */
export async function subjectText(owner: SourceOwner, ownerId: string): Promise<SubjectText> {
  const [sources, items] = await Promise.all([sourcesText(owner, ownerId), itemsOf(owner, ownerId)]);
  const body = [sources, items.map((item) => itemLine(item)).join('\n')].filter(Boolean).join('\n\n').slice(0, BODY_LIMIT);
  // The counts move at every sync; only what is said decides whether the AI reads it again.
  const said = items.map((item) => `${item.external_id}|${item.title}|${item.text}`).sort((a, b) => a.localeCompare(b));
  return { body, hash: createHash('sha256').update(said.join('\n')).digest('hex') };
}

const TEXT_LIMIT = 900;
const words = (value: unknown, limit = TEXT_LIMIT): string => text(value).slice(0, limit);
const list = (value: unknown): string[] => stringList(value, LIST_LIMIT).map((entry) => entry.trim().slice(0, 240));

async function askContext(competitor: CompetitorDoc, body: string): Promise<Omit<CompetitorContext, 'input_hash' | 'updated_at'>> {
  const answer = await askForJson({
    task: 'marketing.competitor_context',
    systemKey: 'competitors.context',
    userKey: 'competitors.context.user',
    variables: { name: competitor.name, notes: [competitor.description, competitor.notes].filter(Boolean).join('\n') || 'none', content: fenced('competitor', body) },
    detail: `competitor ${String(competitor._id)}`,
    maxTokens: 1500,
  });
  return {
    summary: words(answer.summary),
    positioning: words(answer.positioning, 400),
    audience: words(answer.audience, 400),
    offers: list(answer.offers),
    pricing: words(answer.pricing, 400),
    content_themes: list(answer.content_themes),
    tone: words(answer.tone, 200),
    strengths: list(answer.strengths),
    weaknesses: list(answer.weaknesses),
    recent_moves: list(answer.recent_moves),
  };
}

export type ContextOutcome = 'UPDATED' | 'UNCHANGED' | 'RECENT' | 'NOTHING_READ' | 'FAILED';

/** The schedule leaves a context this fresh alone: a busy competitor posts every day, and what it is does not change daily. */
const PATIENCE_MS = 48 * 3_600_000;

const isRecent = (context: CompetitorContext | null | undefined): boolean => Boolean(context?.updated_at && Date.now() - new Date(context.updated_at).getTime() < PATIENCE_MS);

/**
 * The competitor's context, asked for again only when what it says has changed.
 * A refused or failed call keeps the last context and says why on the row: the
 * figures and the scores do not depend on it.
 */
export async function refreshContext(competitorId: string, options: { patient?: boolean } = {}): Promise<ContextOutcome> {
  const competitor = await CompetitorModel.findById(competitorId).lean<CompetitorDoc>();
  if (!competitor) return 'NOTHING_READ';
  const { body, hash } = await subjectText('COMPETITOR', competitorId);
  if (!body) return 'NOTHING_READ';
  if (competitor.context?.input_hash === hash) return 'UNCHANGED';
  if (options.patient && isRecent(competitor.context)) return 'RECENT';
  try {
    const context = await askContext(competitor, body);
    await CompetitorModel.updateOne({ _id: competitorId }, { $set: { context: { ...context, input_hash: hash, updated_at: new Date() }, context_error: '' } });
    return 'UPDATED';
  } catch (error) {
    logs.server.warn('competitors', 'context', { error, competitor_id: competitorId });
    await CompetitorModel.updateOne({ _id: competitorId }, { $set: { context_error: (error instanceof Error ? error.message : String(error)).slice(0, 300) } });
    return 'FAILED';
  }
}

/** A context as the lines a comparison and Intel read. */
export function contextText(context: CompetitorContext | null | undefined): string {
  if (!context?.summary) return '';
  const line = (label: string, value: string | readonly string[] | null | undefined): string => {
    const said = Array.isArray(value) ? value.join('; ') : (value ?? '');
    return said ? `${label}: ${String(said)}` : '';
  };
  return [
    line('Summary', context.summary),
    line('Positioning', context.positioning),
    line('Audience', context.audience),
    line('Offers', context.offers),
    line('Pricing', context.pricing),
    line('Content themes', context.content_themes),
    line('Tone', context.tone),
    line('Strengths', context.strengths),
    line('Weaknesses', context.weaknesses),
    line('Recent moves', context.recent_moves),
  ]
    .filter(Boolean)
    .join('\n');
}
