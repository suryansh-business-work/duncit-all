import { Types } from 'mongoose';
import { effectiveRoleKeys } from '@modules/access/user/effective-roles';
import { UserModel } from '@modules/access/user/user.model';
import { getCatalog } from '@microservices/mcp/catalog/catalog';
import { categoryLabel } from '@microservices/mcp/catalog/categories';
import { reachableCategories, refusalFor } from '@microservices/mcp/catalog/visibility';
import { SCOPE_READ, SCOPE_WRITE } from '@microservices/mcp/mcp.constants';
import { mcpSettingsService } from '@microservices/mcp/settings/settings.service';
import { summaryOf } from '@microservices/mcp/tools/meta/shared';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { applyTableQueryInMemory, runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { AskDuncitRoleKey } from '../askDuncit.constants';
import { maskSensitiveText } from '../audit/askDuncit.redact';
import { quickToolAllowed, QUICK_TOOLS } from '../mcp/askDuncit.quickTools';
import { askDuncitQuota } from '../quota/askDuncit.quota';
import { approvalRequired, isEngineExcluded, policyRefusal } from '../rbac/askDuncit.capabilities';
import { heldRoleKeys } from '../rbac/askDuncit.role';
import { askDuncitSettingsService } from '../settings/askDuncitSettings.service';
import type { AskDuncitRolePolicy } from '../settings/askDuncitSettings.types';
import { AskDuncitUserModel, type IAskDuncitUser } from '../users/askDuncitUser.model';
import { activeAccess, policyForUser, userUnavailableReason, type UserAccess } from '../users/askDuncitUser.policy';
import { askDuncitUsers } from '../users/askDuncitUser.service';

/**
 * Ask Duncit › User Access: who uses the assistant, what each person may do
 * with it — tool by tool, with the layer that decided — and finding someone to
 * set access for.
 */

const iso = (date: Date | null | undefined) => (date ? date.toISOString() : null);

const USER_TABLE: TableEntityConfig = {
  searchFields: ['user_name', 'user_id', 'note'],
  sortFields: { user_name: 'user_name', messages: 'messages', violations: 'violations', last_used_at: 'last_used_at' },
  filterFields: {
    access: { type: 'enum' },
    role_key: { type: 'enum' },
    customized: { type: 'boolean' },
    user_id: { type: 'string' },
    last_used_at: { type: 'date' },
  },
  defaultSort: { last_used_at: -1 },
};

/** What an operator sees first: can this person use it right now, and why not. */
export type UserState = 'ROLE' | 'CUSTOM' | 'READ_ONLY' | 'BLOCKED' | 'SUSPENDED';

export function stateOf(row: IAskDuncitUser, now = new Date()): UserState {
  const access = activeAccess(row, now);
  const unavailable = userUnavailableReason(access, now);
  if (unavailable === 'USER_BLOCKED') return 'BLOCKED';
  if (unavailable === 'USER_SUSPENDED') return 'SUSPENDED';
  if (access.access === 'READ_ONLY') return 'READ_ONLY';
  const expired = Boolean(row.expires_at && row.expires_at <= now);
  return row.customized && !expired ? 'CUSTOM' : 'ROLE';
}

export const pubUser = (row: IAskDuncitUser) => ({
  id: String(row._id),
  user_id: row.user_id,
  user_name: row.user_name,
  role_key: row.role_key,
  state: stateOf(row),
  access: row.access ?? 'ROLE',
  allowed_categories: row.allowed_categories ?? null,
  allowed_tools: row.allowed_tools ?? [],
  blocked_tools: row.blocked_tools ?? [],
  approval_tools: row.approval_tools ?? [],
  approve_all_writes: row.approve_all_writes ?? null,
  messages_per_minute: row.messages_per_minute ?? null,
  messages_per_day: row.messages_per_day ?? null,
  tokens_per_day: row.tokens_per_day ?? null,
  model: row.model ?? '',
  disabled_features: row.disabled_features ?? [],
  instructions: row.instructions ?? '',
  note: row.note ?? '',
  expires_at: iso(row.expires_at),
  customized: Boolean(row.customized),
  suspended_until: iso(row.suspended_until),
  suspended_reason: row.suspended_reason ?? '',
  messages: row.messages ?? 0,
  violations: row.violations ?? 0,
  last_used_at: iso(row.last_used_at),
});

const plain = <T>(doc: T): T => {
  const withToObject = doc as T & { toObject?: () => T };
  return typeof withToObject.toObject === 'function' ? withToObject.toObject() : doc;
};

/** A row for someone who has none yet — everything as their role says. */
const blankUser = (userId: string, name: string, role: string): IAskDuncitUser =>
  ({ _id: new Types.ObjectId(), user_id: userId, user_name: name, role_key: role, access: 'ROLE', customized: false }) as unknown as IAskDuncitUser;

const escapeRegex = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

interface Account {
  _id: Types.ObjectId;
  profile?: { first_name?: string; last_name?: string; username?: string };
}

/** How one tool stands for one person: the first layer that refuses it, or ALLOWED. */
export type ToolStanding = 'ALLOWED' | 'BLOCKED' | 'WRITES_OFF' | 'PERSON_ONLY' | 'NOT_IN_APP' | 'AREA_OFF' | 'NO_PORTAL_ACCESS' | 'DISABLED';

/** A type alias, not an interface: the in-memory table reads rows as plain records. */
export type UserToolRow = {
  name: string;
  title: string;
  summary: string;
  category: string;
  category_label: string;
  risk: string;
  built_in: boolean;
  standing: ToolStanding;
  allowed: boolean;
  approval_required: boolean;
  /** This person's own setting for it, apart from the role's. */
  override: 'ALLOW' | 'BLOCK' | 'DEFAULT';
};

const overrideOf = (name: string, access: UserAccess): UserToolRow['override'] => {
  if (access.allowed_tools.includes(name)) return 'ALLOW';
  return access.blocked_tools.includes(name) ? 'BLOCK' : 'DEFAULT';
};

const TOOL_TABLE: TableEntityConfig = {
  searchFields: ['name', 'title', 'summary', 'category_label'],
  sortFields: { name: 'name', category: 'category', risk: 'risk', standing: 'standing' },
  filterFields: {
    category: { type: 'enum' },
    risk: { type: 'enum' },
    standing: { type: 'enum' },
    override: { type: 'enum' },
    allowed: { type: 'boolean' },
    approval_required: { type: 'boolean' },
  },
  defaultSort: { name: 1 },
};

async function personContext(userId: string, role?: AskDuncitRoleKey | null) {
  const [roles, settings, mcpSettings, row] = await Promise.all([
    effectiveRoleKeys(userId),
    askDuncitSettingsService.get(),
    mcpSettingsService.get(),
    askDuncitUsers.get(userId),
  ]);
  const held = heldRoleKeys(roles);
  const asRole = role && held.includes(role) ? role : held[0];
  const rolePolicy = await askDuncitSettingsService.policyFor(asRole);
  const access = activeAccess(row);
  return { roles, settings, mcpSettings, held, role: asRole, access, policy: policyForUser(rolePolicy, access), row };
}

type PersonContext = Awaited<ReturnType<typeof personContext>>;

function standingOf(tool: McpTool, person: PersonContext, canWrite: boolean, reachable: ReadonlySet<string>): ToolStanding {
  const viewer = { user: { id: '', roles: person.roles }, scopes: canWrite ? [SCOPE_READ, SCOPE_WRITE] : [SCOPE_READ], settings: person.mcpSettings };
  const refusal = policyRefusal(tool, person.policy, canWrite);
  if (refusal) return refusal;
  const console = refusalFor(tool, viewer as Parameters<typeof refusalFor>[1], reachable);
  if (console === 'DISABLED' || console === 'NO_PORTAL_ACCESS') return console;
  return console ? 'WRITES_OFF' : 'ALLOWED';
}

function quickRows(policy: AskDuncitRolePolicy, access: UserAccess): UserToolRow[] {
  return QUICK_TOOLS.map((tool) => {
    const allowed = quickToolAllowed(tool, policy);
    const refused: ToolStanding = policy.blocked_tools.includes(tool.name) ? 'BLOCKED' : 'AREA_OFF';
    return {
      name: tool.name,
      title: tool.title,
      summary: tool.summary,
      category: tool.category,
      category_label: categoryLabel(tool.category),
      risk: 'READ',
      built_in: true,
      standing: allowed ? 'ALLOWED' : refused,
      allowed,
      approval_required: false,
      override: overrideOf(tool.name, access),
    };
  });
}

async function toolRows(userId: string, role?: AskDuncitRoleKey | null): Promise<UserToolRow[]> {
  const person = await personContext(userId, role);
  const canWrite = person.settings.features.write_actions && person.policy.allow_write && person.mcpSettings.write_tools_enabled;
  const reachable = reachableCategories({ id: userId, roles: person.roles } as Parameters<typeof reachableCategories>[0]);
  const api = getCatalog()
    .tools.filter((tool) => !isEngineExcluded(tool))
    .map((tool): UserToolRow => {
      const standing = standingOf(tool, person, canWrite, reachable);
      return {
        name: tool.name,
        title: tool.title,
        summary: summaryOf(tool.description),
        category: tool.category,
        category_label: categoryLabel(tool.category),
        risk: tool.risk,
        built_in: false,
        standing,
        allowed: standing === 'ALLOWED',
        approval_required: approvalRequired(tool, person.policy),
        override: overrideOf(tool.name, person.access),
      };
    });
  return [...quickRows(person.policy, person.access), ...api];
}

export const askDuncitUsersAdmin = {
  async table(query: TableQueryInput | null | undefined) {
    await askDuncitUsers.backfill();
    const page = await runTableQuery<IAskDuncitUser>(AskDuncitUserModel, {}, query, USER_TABLE);
    return { rows: page.docs.map((doc) => pubUser(plain(doc))), total: page.total, page: page.page, page_size: page.page_size };
  },

  /** One person: their account's roles, what applies to them, and today's use. */
  async detail(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return null;
    const account = await UserModel.findById(userId).select('profile.first_name profile.last_name profile.username').lean<Account>();
    if (!account) return null;
    const person = await personContext(userId);
    const name = [account.profile?.first_name, account.profile?.last_name].filter(Boolean).join(' ').trim();
    const [quota, tools] = await Promise.all([askDuncitQuota.snapshot(userId, person.policy), toolRows(userId)]);
    const usable = tools.filter((tool) => tool.allowed);
    return {
      user: pubUser({ ...(person.row ?? blankUser(userId, name, person.role)), user_name: name || (person.row?.user_name ?? '') }),
      username: account.profile?.username ?? '',
      account_roles: person.roles,
      held_roles: person.held,
      active_role: person.role,
      can_write: person.policy.allow_write,
      effective_categories: person.policy.allowed_categories,
      messages_today: quota.messages_today,
      tokens_today: quota.tokens_today,
      messages_per_day: quota.messages_per_day,
      tokens_per_day: quota.tokens_per_day,
      tools_allowed: usable.length,
      tools_needing_approval: usable.filter((tool) => tool.approval_required).length,
      tools_total: tools.length,
    };
  },

  async tools(userId: string, role: AskDuncitRoleKey | null | undefined, query: TableQueryInput | null | undefined) {
    return applyTableQueryInMemory(await toolRows(userId, role), query, TOOL_TABLE);
  },

  /** Find an account to set access for. Names and handles only; contact details stay masked. */
  async people(search: string) {
    const text = String(search ?? '').trim().slice(0, 80);
    if (text.length < 2) return [];
    const pattern = new RegExp(escapeRegex(text), 'i');
    const words = text.split(/\s+/).map((word) => new RegExp(escapeRegex(word), 'i'));
    const rows = await UserModel.find({
      $or: [
        ...(Types.ObjectId.isValid(text) ? [{ _id: new Types.ObjectId(text) }] : []),
        { 'profile.username': pattern },
        { $and: words.map((word) => ({ $or: [{ 'profile.first_name': word }, { 'profile.last_name': word }] })) },
      ],
    })
      .select('profile.first_name profile.last_name profile.username')
      .limit(10)
      .lean<Account[]>();
    return rows.map((row) => ({
      id: String(row._id),
      name: maskSensitiveText([row.profile?.first_name, row.profile?.last_name].filter(Boolean).join(' ').trim(), 120),
      username: row.profile?.username ?? '',
    }));
  },
};
