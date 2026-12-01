import { EMAILS_IN_TEXT, HTTP_URLS_IN_TEXT, PHONES_IN_TEXT } from '@utils/regex';
import { ruleMatches } from './social.autoReply.match';
import type { CommentSettings } from './social.comment.settings';
import type { SocialCommentAction, SocialCommentAutomationReason } from './social.comment.types';
import { SOCIAL_SEVERITIES, type SocialPlatform, type SocialSentiment, type SocialSeverity } from './social.types';

/**
 * What the settings say to do with a comment the AI has read. Pure: no
 * lookups, so every rule is pinned by unit tests.
 *
 * A flagged comment is only ever taken down or left to a person, never
 * answered; one that is not flagged follows its sentiment. A word the team
 * holds for a person beats both.
 */
export interface JudgedComment {
  text?: string | null;
  ai_status?: string | null;
  ai_sentiment?: string | null;
  ai_severity?: string | null;
  ai_categories?: string[] | null;
}

export interface PlannedAction {
  action: SocialCommentAction;
  reason: SocialCommentAutomationReason;
}

const leave = (reason: SocialCommentAutomationReason): PlannedAction => ({ action: 'NONE', reason });

/** A flagged comment with no severity counts as the mildest: it is taken down only when Settings takes everything. */
const rank = (severity: string | null | undefined): number => Math.max(0, SOCIAL_SEVERITIES.indexOf(severity as SocialSeverity));

function flaggedAction(comment: JudgedComment, settings: CommentSettings): PlannedAction {
  if (settings.flagged_action !== 'DELETE') return leave('NO_RULE');
  const chosen = new Set<string>(settings.delete_categories);
  const named = (comment.ai_categories ?? []).some((category) => chosen.has(category));
  const badEnough = rank(comment.ai_severity) >= rank(settings.delete_min_severity);
  return named && badEnough ? { action: 'DELETE', reason: 'FLAGGED' } : leave('NO_RULE');
}

const ACTION_FOR: Readonly<Record<SocialSentiment, 'positive_action' | 'neutral_action' | 'negative_action'>> = {
  POSITIVE: 'positive_action',
  NEUTRAL: 'neutral_action',
  NEGATIVE: 'negative_action',
};

export function plannedAction(comment: JudgedComment, settings: CommentSettings): PlannedAction {
  const text = comment.text ?? '';
  if (!text.trim()) return leave('NO_TEXT');
  if (ruleMatches({ kind: 'FAQ', keywords: settings.hold_words }, text, false)) return leave('HOLD_WORDS');
  if (comment.ai_status === 'FLAGGED') return flaggedAction(comment, settings);
  const sentiment = (comment.ai_sentiment ?? 'NEUTRAL') as SocialSentiment;
  const action = settings[ACTION_FOR[sentiment]];
  return action === 'NONE' ? leave('NO_RULE') : { action, reason: sentiment };
}

/** The account's own comment (a first comment, or a reply read back by the sync) is never acted on. */
export function isOwnComment(
  comment: { author_id?: string | null; author_handle?: string | null; author_name?: string | null },
  account: { external_id: string; handle?: string | null; name?: string | null }
): boolean {
  const bare = (value: string | null | undefined) => (value ?? '').trim().replace(/^@/, '').toLowerCase();
  const id = bare(account.external_id);
  const ours = new Set([id, `urn:li:organization:${id}`, bare(account.handle)].filter(Boolean));
  const handle = bare(comment.author_handle);
  if (ours.has(bare(comment.author_id)) || ours.has(handle)) return true;
  // YouTube names the author by their channel's address, which ends on the handle or the channel id.
  return handle.includes('/') && ours.has(bare(handle.slice(handle.lastIndexOf('/') + 1)));
}

/** Who to greet: an @handle where it is one, a name elsewhere; '' when the network says neither. */
export function greetingName(comment: { platform: SocialPlatform; author_name?: string | null; author_handle?: string | null }): string {
  const mentions = comment.platform === 'INSTAGRAM' || comment.platform === 'THREADS' || comment.platform === 'X';
  if (mentions && comment.author_handle) return `@${comment.author_handle.replace(/^@/, '')}`;
  return comment.author_name ?? '';
}

/** One of the saved replies, the same one for the same comment, with `{name}` filled in (and gone, with its space, when there is none). */
export function templateReply(templates: readonly string[], seed: string, name: string, limit: number): string {
  if (templates.length === 0) return '';
  const turn = [...seed].reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0);
  const chosen = templates[turn % templates.length];
  const filled = name ? chosen.replaceAll('{name}', name) : chosen.replaceAll(' {name}', '').replaceAll('{name}', '');
  return filled.trim().slice(0, limit);
}

/**
 * Whether a drafted reply may go out with nobody reading it first. A
 * placeholder means the AI did not know; an address, a link or a number is
 * something it may have been talked into by the comment itself.
 */
export function isSendable(text: string): boolean {
  if (!text.trim()) return false;
  if (text.includes('[') || text.includes('{')) return false;
  if (text.toLowerCase().includes('www.')) return false;
  return [HTTP_URLS_IN_TEXT, EMAILS_IN_TEXT, PHONES_IN_TEXT].every((pattern) => text.search(pattern) === -1);
}
