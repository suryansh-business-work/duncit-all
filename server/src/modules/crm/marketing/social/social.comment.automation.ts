import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import {
  addRunDecisionListener,
  cancelRun,
  continueRun,
  finishRun,
  recordStep,
  startRun,
  type RunActor,
} from '../runs/marketingRun.service';
import { MarketingRunModel, type MarketingRunDecision, type MarketingRunDoc } from '../runs/marketingRun.model';
import { REPLY_LIMIT, commenter, missingRemovalPermission, missingReplyPermission, reasonOf } from './social.comment.access';
import { greetingName, isOwnComment, isSendable, plannedAction, templateReply } from './social.comment.decide';
import { removeComment } from './social.comment.remove';
import { loadCommentSettings, type CommentSettings } from './social.comment.settings';
import type { SocialCommentAction, SocialCommentAutomationReason, SocialCommentAutomationState } from './social.comment.types';
import { draftAutoReply } from './social.inbox.ai';
import { SocialAccountModel, SocialCommentModel, type SocialAccountDoc, type SocialCommentDoc } from './social.model';
import { sendCommentReply } from './social.replies';

/**
 * The comment automation: once the AI has read a comment, it is answered, taken
 * down or left to a person, as Settings says (social.comment.settings.ts). It
 * runs on a clock (social.scheduler.ts) in two passes: {@link decideComments}
 * writes one decision per comment and never a second, {@link runDueComments}
 * carries out what is due. Everything it does goes through the same checks and
 * the same send as a person's press, and is a run on Activity.
 *
 * It only ever touches a comment left after it was switched on, still open,
 * with nobody assigned, under the account's daily cap, and not our own. What
 * waits for approval is carried on by the decision on its run. A reply cut
 * short by a crash is never sent again: nobody can tell whether it went.
 */
const COMPONENT = 'social-comment-automation';
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const MINUTE_MS = 60_000;
const DECIDE_BATCH = 100;
const RUN_BATCH = 20;
const TIDY_BATCH = 100;
/** Picked up this long ago and still RUNNING: the process that held it is gone. */
const STUCK_MS = 10 * MINUTE_MS;
export const AUTO_ACTOR: RunActor = { kind: 'AGENT', name: 'Comment automation' };

/** Decisions that use up an account's daily cap: done, under way, or waiting for a yes. */
const COUNTED: readonly SocialCommentAutomationState[] = ['SCHEDULED', 'AWAITING_APPROVAL', 'RUNNING', 'DONE'];

interface Decision {
  action: SocialCommentAction;
  state: SocialCommentAutomationState;
  reason: SocialCommentAutomationReason;
  due_at: Date | null;
}

const skipped = (reason: SocialCommentAutomationReason, action: SocialCommentAction = 'NONE'): Decision => ({ action, state: 'SKIPPED', reason, due_at: null });

/** How many of one action an account has used in the last day. */
function usedToday(accountId: string, action: SocialCommentAction, now: number): Promise<number> {
  return SocialCommentModel.countDocuments({
    account_id: accountId,
    'automation.decided_at': { $gte: new Date(now - DAY_MS) },
    'automation.action': action,
    'automation.state': { $in: COUNTED },
  });
}

/** Whether this person already got an automated reply from the account within the gap. */
async function answeredLately(comment: SocialCommentDoc, gapHours: number, now: number): Promise<boolean> {
  if (gapHours === 0) return false;
  const who = [
    ...(comment.author_id ? [{ author_id: comment.author_id }] : []),
    ...(comment.author_handle ? [{ author_handle: comment.author_handle }] : []),
    ...(!comment.author_id && !comment.author_handle && comment.author_name ? [{ author_name: comment.author_name }] : []),
  ];
  if (who.length === 0) return false;
  const found = await SocialCommentModel.exists({
    account_id: comment.account_id,
    'automation.decided_at': { $gte: new Date(now - gapHours * HOUR_MS) },
    'automation.action': 'REPLY',
    'automation.state': { $in: COUNTED },
    $or: who,
  });
  return Boolean(found);
}

async function decisionFor(comment: SocialCommentDoc, account: SocialAccountDoc | undefined, settings: CommentSettings, now: number): Promise<Decision> {
  if (!account) return skipped('NOT_ALLOWED');
  if (isOwnComment(comment, account)) return skipped('OWN_COMMENT');
  const { action, reason } = plannedAction(comment, settings);
  if (action === 'NONE') return skipped(reason);
  const reply = action === 'REPLY';
  const missing = reply ? missingReplyPermission(account) : missingRemovalPermission(account);
  if (missing) return skipped('NOT_ALLOWED', action);
  const cap = reply ? settings.reply_daily_cap : settings.delete_daily_cap;
  if ((await usedToday(comment.account_id, action, now)) >= cap) return skipped('DAILY_CAP', action);
  if (reply && (await answeredLately(comment, settings.reply_person_gap_hours, now))) return skipped('PERSON_LIMIT', action);
  // A reply somebody will read first needs no pause; one nobody reads waits a little, as a person would.
  const wait = reply && !settings.reply_requires_approval ? settings.reply_delay_minutes * MINUTE_MS : 0;
  return { action, state: 'SCHEDULED', reason, due_at: new Date(now + wait) };
}

/** Decide, once each, about the comments the AI has read since the automation was switched on. */
export async function decideComments(settings: CommentSettings, now = Date.now()): Promise<number> {
  const switchedOn = settings.enabled_at?.getTime() ?? now;
  const since = new Date(Math.max(switchedOn, now - settings.max_age_hours * HOUR_MS));
  const comments = await SocialCommentModel.find({
    'automation.state': null,
    ai_status: { $in: ['CLEAN', 'FLAGGED'] },
    status: 'OPEN',
    assigned_user_id: null,
    removed_at: null,
    published_at: { $gte: since },
    ...(settings.account_ids.length > 0 ? { account_id: { $in: settings.account_ids } } : {}),
  })
    .sort({ published_at: 1 })
    .limit(DECIDE_BATCH)
    .lean<SocialCommentDoc[]>();
  if (comments.length === 0) return 0;
  const accounts = await SocialAccountModel.find({ _id: { $in: [...new Set(comments.map((comment) => comment.account_id))] } }).lean<SocialAccountDoc[]>();
  const byId = new Map(accounts.map((account) => [String(account._id), account]));
  // One after another: each decision counts against the cap the next one is measured by.
  await inSequence(comments, async (comment) => {
    const decision = await decisionFor(comment, byId.get(comment.account_id), settings, now);
    await SocialCommentModel.updateOne({ _id: comment._id, 'automation.state': null }, { $set: { automation: { ...decision, decided_at: new Date(now) } } });
  });
  return comments.length;
}

type Outcome = Partial<{ state: SocialCommentAutomationState; reason: SocialCommentAutomationReason; text: string; error: string; run_id: string }>;

/** Write how it went; a finished state is stamped with when. */
async function settle(id: string, outcome: Outcome, finished = true): Promise<void> {
  const set = Object.fromEntries(Object.entries(outcome).map(([key, value]) => [`automation.${key}`, value]));
  await SocialCommentModel.updateOne({ _id: id }, { $set: { ...set, ...(finished ? { 'automation.finished_at': new Date() } : {}) } });
}

/** Somebody answered it, closed it or took it down while it waited. */
const dealtWith = (comment: SocialCommentDoc): boolean => comment.status !== 'OPEN' || Boolean(comment.removed_at);
/** …or took it on, which is enough to leave it to them when nobody was asked first. */
const handledByPerson = (comment: SocialCommentDoc): boolean => dealtWith(comment) || Boolean(comment.assigned_user_id);

function replyText(comment: SocialCommentDoc, settings: CommentSettings): Promise<{ text: string; run_id: string }> {
  const id = String(comment._id);
  if (settings.reply_source === 'AI') return draftAutoReply(id, AUTO_ACTOR);
  const templates = { POSITIVE: settings.positive_templates, NEUTRAL: settings.neutral_templates, NEGATIVE: settings.negative_templates };
  const list = templates[(comment.ai_sentiment ?? 'NEUTRAL') as keyof typeof templates];
  return Promise.resolve({ text: templateReply(list, id, greetingName(comment), REPLY_LIMIT[comment.platform]), run_id: '' });
}

/** Leave it in Approvals: the run says what would be done, and its decision carries it on. */
async function askFirst(comment: SocialCommentDoc, text: string, parentRunId: string): Promise<void> {
  const id = String(comment._id);
  const doing = text ? 'Auto-reply to' : 'Take down the comment by';
  const runId = await startRun({
    workflow: 'INBOX_REPLY',
    name: `${doing} ${commenter(comment)} on ${comment.platform} waiting for approval`,
    trigger: 'SCHEDULE',
    actor: AUTO_ACTOR,
    links: { account_id: comment.account_id, post_id: comment.post_id },
    approval_required: true,
    parent_run_id: parentRunId,
  });
  await recordStep(runId, 'comment', { status: 'OK', label: 'The comment', output_summary: comment.text ?? '' });
  await recordStep(runId, 'draft', {
    status: 'WAITING',
    label: text ? 'Reply to send once approved' : 'Comment to take down once approved',
    output_summary: text || comment.ai_reason || '',
  });
  await settle(id, { state: 'AWAITING_APPROVAL', text, run_id: runId }, false);
}

async function runReply(comment: SocialCommentDoc, settings: CommentSettings): Promise<void> {
  const id = String(comment._id);
  const { text, run_id: draftRunId } = await replyText(comment, settings);
  // A saved reply was written by the team; only the AI's own words are held back.
  const fit = settings.reply_source === 'TEMPLATE' ? text !== '' : isSendable(text);
  if (!fit) return settle(id, { state: 'SKIPPED', reason: 'NEEDS_PERSON', text });
  if (settings.reply_requires_approval) return askFirst(comment, text, draftRunId);
  await sendCommentReply(id, text, { actor: AUTO_ACTOR, parent_run_id: draftRunId });
  return settle(id, { state: 'DONE', text });
}

async function runRemoval(comment: SocialCommentDoc, settings: CommentSettings): Promise<void> {
  if (settings.delete_requires_approval) return askFirst(comment, '', '');
  await removeComment(String(comment._id), { actor: AUTO_ACTOR });
  return settle(String(comment._id), { state: 'DONE' });
}

/** Carry out one decision already claimed; whatever goes wrong is kept on the comment, never thrown. */
async function runOne(comment: SocialCommentDoc, settings: CommentSettings): Promise<void> {
  const id = String(comment._id);
  try {
    if (handledByPerson(comment)) await settle(id, { state: 'SKIPPED', reason: 'HANDLED' });
    else if (comment.automation?.action === 'DELETE') await runRemoval(comment, settings);
    else await runReply(comment, settings);
  } catch (error) {
    await settle(id, { state: 'FAILED', error: reasonOf(error) });
    logs.server.warn(COMPONENT, 'run', { error, comment_id: id, action: comment.automation?.action });
  }
}

/** The oldest decision that is due, taken so that no other process runs it too. */
function claimDue(now: number) {
  return SocialCommentModel.findOneAndUpdate(
    { 'automation.state': 'SCHEDULED', 'automation.due_at': { $lte: new Date(now) } },
    { $set: { 'automation.state': 'RUNNING', 'automation.started_at': new Date(now) } },
    { sort: { 'automation.due_at': 1 }, returnDocument: 'after' }
  ).lean<SocialCommentDoc>();
}

/** Carry out what is due, oldest first, a batch at most: how many that was. */
export async function runDueComments(settings: CommentSettings, now = Date.now(), left = RUN_BATCH): Promise<number> {
  const comment = left > 0 ? await claimDue(now) : null;
  if (!comment) return 0;
  await runOne(comment, settings);
  return 1 + (await runDueComments(settings, now, left - 1));
}

/** What a crash left RUNNING is closed as failed: whether it went out is not known, so it is not tried again. */
async function closeStuck(now: number): Promise<void> {
  await SocialCommentModel.updateMany(
    { 'automation.state': 'RUNNING', 'automation.started_at': { $lt: new Date(now - STUCK_MS) } },
    { $set: { 'automation.state': 'FAILED', 'automation.error': 'Interrupted before it finished. Check the comment on its network.', 'automation.finished_at': new Date(now) } }
  );
}

/** What waits in Approvals for a comment somebody dealt with, or on a run somebody cancelled, waits no longer. */
async function tidyWaiting(): Promise<void> {
  const waiting = await SocialCommentModel.find({ 'automation.state': 'AWAITING_APPROVAL' }).limit(TIDY_BATCH).lean<SocialCommentDoc[]>();
  if (waiting.length === 0) return;
  const runIds = waiting.map((comment) => comment.automation?.run_id ?? '').filter(Boolean);
  const cancelled = await MarketingRunModel.find({ _id: { $in: runIds }, status: 'CANCELLED' }).select('_id').lean();
  const gone = new Set(cancelled.map((run) => String(run._id)));
  await inSequence(waiting, async (comment) => {
    const id = String(comment._id);
    const runId = comment.automation?.run_id ?? '';
    if (gone.has(runId)) {
      await settle(id, { state: 'REJECTED' });
    } else if (dealtWith(comment)) {
      await cancelRun(runId).catch((error: unknown) => logs.server.warn(COMPONENT, 'tidyWaiting', { error, comment_id: id, run_id: runId }));
      await settle(id, { state: 'SKIPPED', reason: 'HANDLED' });
    }
  });
}

/** The scheduler's pass. Switched off, it only says so on what was still waiting for its time. */
export async function runCommentAutomation(now = Date.now()): Promise<{ decided: number; done: number }> {
  await closeStuck(now);
  await tidyWaiting();
  const settings = await loadCommentSettings();
  if (!settings.enabled) {
    await SocialCommentModel.updateMany(
      { 'automation.state': 'SCHEDULED' },
      { $set: { 'automation.state': 'SKIPPED', 'automation.reason': 'SWITCHED_OFF', 'automation.finished_at': new Date(now) } }
    );
    return { decided: 0, done: 0 };
  }
  const decided = await decideComments(settings, now);
  const done = await runDueComments(settings, now);
  return { decided, done };
}

/** What was approved: the reply its run showed, or the delete. */
async function carryOut(comment: SocialCommentDoc, runId: string): Promise<void> {
  const id = String(comment._id);
  const sender = { actor: AUTO_ACTOR, parent_run_id: runId };
  if (comment.automation?.action === 'DELETE') await removeComment(id, sender);
  else await sendCommentReply(id, comment.automation?.text ?? '', sender);
}

/** A person decided on what waited: approved, it is done under the same run, unless somebody dealt with the comment meanwhile. */
export async function onCommentDecision(run: MarketingRunDoc, decision: MarketingRunDecision): Promise<void> {
  const runId = String(run._id);
  const approved = decision === 'APPROVED';
  const comment = await SocialCommentModel.findOneAndUpdate(
    { 'automation.run_id': runId, 'automation.state': 'AWAITING_APPROVAL' },
    { $set: approved ? { 'automation.state': 'RUNNING', 'automation.started_at': new Date() } : { 'automation.state': 'REJECTED', 'automation.finished_at': new Date() } },
    { returnDocument: 'after' }
  ).lean<SocialCommentDoc>();
  // Not a comment's run, or already handled.
  if (!comment || !approved) return;
  const id = String(comment._id);
  if (dealtWith(comment)) {
    await settle(id, { state: 'SKIPPED', reason: 'HANDLED' });
    await recordStep(runId, 'send', { status: 'SKIPPED', label: 'Somebody dealt with the comment first' });
    await finishRun(runId, 'COMPLETED');
    return;
  }
  try {
    await continueRun(runId, (ctx) => ctx.step('send', 'Carry out what was approved', () => carryOut(comment, runId)));
    await settle(id, { state: 'DONE' });
  } catch (error) {
    await settle(id, { state: 'FAILED', error: reasonOf(error) });
    throw error;
  }
}

addRunDecisionListener('INBOX_REPLY', onCommentDecision);

const WEEK_MS = 7 * DAY_MS;

/** What the automation did in the last week, for the Settings page. */
export async function commentAutomationStats(now = Date.now()) {
  const rows = await SocialCommentModel.aggregate<{ _id: { action: string; state: string }; n: number }>([
    { $match: { 'automation.decided_at': { $gte: new Date(now - WEEK_MS) } } },
    { $group: { _id: { action: '$automation.action', state: '$automation.state' }, n: { $sum: 1 } } },
  ]);
  const sum = (state: string, action?: string) =>
    rows.filter((row) => row._id.state === state && (!action || row._id.action === action)).reduce((total, row) => total + row.n, 0);
  return { replied: sum('DONE', 'REPLY'), deleted: sum('DONE', 'DELETE'), waiting: sum('AWAITING_APPROVAL'), left: sum('SKIPPED'), failed: sum('FAILED') };
}
