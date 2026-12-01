import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';
import { AskDuncitAuditModel } from '../audit/askDuncitAudit.model';
import { recordAudit, type AuditActor } from '../audit/askDuncitAudit.service';
import { AskDuncitConversationModel } from '../conversation/askDuncitConversation.model';
import { isSupportedChatModel } from '../llm/askDuncit.providers';
import { DEFAULT_FEATURES } from '../settings/askDuncitSettings.defaults';
import type { AskDuncitGuard } from '../settings/askDuncitSettings.types';
import { AskDuncitUserModel, USER_ACCESS_LEVELS, type IAskDuncitUser } from './askDuncitUser.model';
import { NO_OVERRIDES } from './askDuncitUser.policy';

/**
 * Per-person access: what an operator set for one account, how it has used the
 * assistant, and the automatic pause after repeated injection attempts. Read
 * fresh on every turn — a block takes effect on the very next message.
 */

const toolName = z.string().trim().regex(/^[a-z0-9_]{1,120}$/, 'Not a tool name');
const category = z.string().trim().regex(/^(\*|[a-z-]{2,40})$/, 'Not a tool area');
const FEATURE_KEYS = Object.keys(DEFAULT_FEATURES) as [string, ...string[]];

const overridesInput = z
  .object({
    access: z.enum(USER_ACCESS_LEVELS),
    allowed_categories: z.array(category).max(60).nullable(),
    allowed_tools: z.array(toolName).max(200),
    blocked_tools: z.array(toolName).max(200),
    approval_tools: z.array(toolName).max(200),
    approve_all_writes: z.boolean().nullable(),
    messages_per_minute: z.number().int().min(1).max(120).nullable(),
    messages_per_day: z.number().int().min(1).max(10_000).nullable(),
    tokens_per_day: z.number().int().min(1000).max(50_000_000).nullable(),
    model: z.string().trim().max(80).refine((m) => m === '' || isSupportedChatModel(m), 'Use an OpenAI (gpt-…, o…) or Gemini (gemini-…) chat model'),
    disabled_features: z.array(z.enum(FEATURE_KEYS)).max(FEATURE_KEYS.length),
    instructions: z.string().max(2000),
    note: z.string().trim().max(500),
    expires_at: z.string().datetime({ offset: true, message: 'Not a date and time' }).nullable(),
  })
  .partial()
  .strict()
  .refine((v) => !v.allowed_tools?.some((name) => v.blocked_tools?.includes(name)), 'A tool cannot be both allowed and blocked');

export type UserOverridesInput = z.input<typeof overridesInput>;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

function parse(input: unknown) {
  const parsed = overridesInput.safeParse(input);
  if (!parsed.success) throw badInput(parsed.error.issues.map((issue) => issue.message).join('; '));
  const { expires_at, ...rest } = parsed.data;
  if (expires_at === undefined) return rest;
  const expires = expires_at === null ? null : new Date(expires_at);
  if (expires && expires.getTime() <= Date.now()) throw badInput('Choose an end in the future');
  return { ...rest, expires_at: expires };
}

interface AccountName {
  profile?: { first_name?: string; last_name?: string };
}

/** The account's name, or a refusal when there is no such account. */
async function accountName(userId: string): Promise<string> {
  const account = Types.ObjectId.isValid(userId) ? await UserModel.findById(userId).select('profile.first_name profile.last_name').lean<AccountName>() : null;
  if (!account) throw new GraphQLError('Person not found', { extensions: { code: 'NOT_FOUND' } });
  return [account.profile?.first_name, account.profile?.last_name].filter(Boolean).join(' ').trim();
}

const OVERRIDE_KEYS = Object.keys(NO_OVERRIDES).filter((key) => !key.startsWith('suspended_'));
const overridesOf = (row: Partial<IAskDuncitUser> | null) => {
  const values = row as Record<string, unknown> | null;
  return Object.fromEntries(OVERRIDE_KEYS.map((key) => [key, values?.[key] ?? (NO_OVERRIDES as unknown as Record<string, unknown>)[key]]));
};

export const askDuncitUsers = {
  async get(userId: string): Promise<IAskDuncitUser | null> {
    return await AskDuncitUserModel.findOne({ user_id: userId }).lean<IAskDuncitUser>();
  },

  /** Set (some of) one person's overrides. */
  async update(userId: string, input: UserOverridesInput, actor: AuditActor): Promise<IAskDuncitUser> {
    const data = parse(input);
    const [name, before] = await Promise.all([accountName(userId), this.get(userId)]);
    const doc = await AskDuncitUserModel.findOneAndUpdate(
      { user_id: userId },
      { $set: { ...data, user_name: name, customized: true, updated_by: actor.user_id } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
      .lean<IAskDuncitUser>()
      .orFail();
    const was = overridesOf(before);
    const now = overridesOf(doc);
    const changed = Object.keys(data);
    await recordAudit({
      type: 'ACCESS_CHANGED',
      actor,
      reason: doc.note,
      detail: {
        scope: 'USER',
        target: userId,
        changed,
        before: Object.fromEntries(changed.map((key) => [key, was[key]])),
        after: Object.fromEntries(changed.map((key) => [key, now[key]])),
      },
    });
    return doc;
  },

  /** Back to exactly what the person's role says, any pause lifted. Their usage stays. */
  async reset(userId: string, actor: AuditActor): Promise<IAskDuncitUser> {
    const doc = await AskDuncitUserModel.findOneAndUpdate(
      { user_id: userId },
      { $set: { ...NO_OVERRIDES, customized: false, updated_by: actor.user_id } },
      { new: true }
    ).lean<IAskDuncitUser>();
    if (!doc) throw new GraphQLError('This person has no Ask Duncit access to reset', { extensions: { code: 'NOT_FOUND' } });
    await recordAudit({ type: 'ACCESS_CHANGED', actor, detail: { scope: 'USER', target: userId, op: 'RESET' } });
    return doc;
  },

  /** Count one message. Best-effort: a failed counter must never stop a turn. */
  async noteUse(userId: string, userName: string, roleKey: string): Promise<void> {
    try {
      await AskDuncitUserModel.updateOne(
        { user_id: userId },
        { $inc: { messages: 1 }, $set: { user_name: userName, role_key: roleKey, last_used_at: new Date() } },
        { upsert: true, setDefaultsOnInsert: true }
      );
    } catch (error) {
      logs.server.warn('askDuncit', 'noteUse', { error, user_id: userId });
    }
  },

  /**
   * Count one injection or escalation attempt and, when the guard says so, pause
   * the person after too many in the window. Returns when the pause ends.
   */
  async noteAttack(actor: AuditActor, guard: AskDuncitGuard, kind: string): Promise<Date | null> {
    const userId = actor.user_id;
    if (!userId) return null;
    await AskDuncitUserModel.updateOne({ user_id: userId }, { $inc: { violations: 1 } }, { upsert: true, setDefaultsOnInsert: true });
    if (!guard.auto_suspend) return null;
    const attempts = await AskDuncitAuditModel.countDocuments({
      type: 'VIOLATION',
      user_id: userId,
      violation_kind: { $in: ['PROMPT_INJECTION', 'PRIVILEGE_ESCALATION'] },
      status: { $in: ['BLOCKED', 'DENIED'] },
      created_at: { $gte: new Date(Date.now() - guard.suspend_window_minutes * 60_000) },
    });
    if (attempts < guard.suspend_after) return null;
    const until = new Date(Date.now() + guard.suspend_hours * 3_600_000);
    await AskDuncitUserModel.updateOne({ user_id: userId }, { $set: { suspended_until: until, suspended_reason: kind } });
    await recordAudit({
      type: 'ACCESS_CHANGED',
      severity: 'CRITICAL',
      actor,
      reason: `Paused after ${attempts} blocked attempts`,
      detail: { scope: 'USER', target: userId, op: 'SUSPEND', until: until.toISOString(), kind },
    });
    return until;
  },

  /**
   * People who talked to the assistant before this collection existed. Filled
   * once, from their conversations; never overwrites a row that is there.
   */
  async backfill(): Promise<void> {
    if (await AskDuncitUserModel.exists({ last_used_at: { $ne: null } })) return;
    const rows = await AskDuncitConversationModel.aggregate<{ _id: string; messages: number; violations: number; last: Date | null; role: string }>([
      { $group: { _id: '$user_id', messages: { $sum: { $divide: ['$message_count', 2] } }, violations: { $sum: '$violation_count' }, last: { $max: '$last_message_at' }, role: { $last: '$role_key' } } },
    ]);
    if (!rows.length) return;
    const names = await askDuncitUsers.namesOf(rows.map((row) => row._id));
    await AskDuncitUserModel.bulkWrite(
      rows.map((row) => ({
        updateOne: {
          filter: { user_id: row._id },
          update: {
            $setOnInsert: { user_id: row._id, access: 'ROLE' as const },
            $set: { user_name: names.get(row._id) ?? '', role_key: row.role ?? '', messages: Math.round(row.messages), violations: row.violations, last_used_at: row.last },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  },

  async namesOf(userIds: readonly string[]): Promise<Map<string, string>> {
    const ids = userIds.filter((id) => Types.ObjectId.isValid(id));
    const accounts = await UserModel.find({ _id: { $in: ids } })
      .select('profile.first_name profile.last_name')
      .lean<Array<AccountName & { _id: Types.ObjectId }>>();
    return new Map(accounts.map((a) => [String(a._id), [a.profile?.first_name, a.profile?.last_name].filter(Boolean).join(' ').trim()]));
  },
};
