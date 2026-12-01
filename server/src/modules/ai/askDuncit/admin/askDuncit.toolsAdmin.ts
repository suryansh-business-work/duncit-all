import { GraphQLError } from 'graphql';
import { getCatalog } from '@microservices/mcp/catalog/catalog';
import { categoryLabel, MCP_CATEGORIES } from '@microservices/mcp/catalog/categories';
import { summaryOf } from '@microservices/mcp/tools/meta/shared';
import { applyTableQueryInMemory, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { AskDuncitRoleKey } from '../askDuncit.constants';
import { sinceDays } from '../analytics/askDuncit.analytics';
import { AskDuncitAuditModel } from '../audit/askDuncitAudit.model';
import type { AuditActor } from '../audit/askDuncitAudit.service';
import { quickToolAllowed, QUICK_TOOLS } from '../mcp/askDuncit.quickTools';
import { approvalRequired, isEngineExcluded, policyRefusal } from '../rbac/askDuncit.capabilities';
import { askDuncitSettingsService } from '../settings/askDuncitSettings.service';
import type { AskDuncitRolePolicy } from '../settings/askDuncitSettings.types';
import { askDuncitUsers } from '../users/askDuncitUser.service';

/**
 * MCP & Tool Management: every tool the assistant could reach, as one role's
 * policy sees it — allowed or not, whether it waits for approval, and how it
 * has been used. "Allowed" here is the ROLE layer only; at run time a person's
 * own overrides, the MCP refusal rules and the resolver's RBAC still apply
 * (User Access shows all of them for one person).
 */

export const TOOL_ACCESS = ['ALLOW', 'BLOCK', 'DEFAULT'] as const;
export type ToolAccess = (typeof TOOL_ACCESS)[number];

const TOOL_TABLE: TableEntityConfig = {
  searchFields: ['name', 'title', 'summary', 'category_label'],
  sortFields: { name: 'name', category: 'category', calls: 'calls', failures: 'failures', risk: 'risk' },
  filterFields: { category: { type: 'enum' }, risk: { type: 'enum' }, allowed: { type: 'boolean' }, approval_required: { type: 'boolean' }, blocked: { type: 'boolean' }, built_in: { type: 'boolean' }, standing: { type: 'enum' } },
  defaultSort: { calls: -1 },
};

async function usageByTool(days: number) {
  const rows = await AskDuncitAuditModel.aggregate<{ _id: string; calls: number; failures: number }>([
    { $match: { type: 'TOOL_CALL', created_at: { $gte: sinceDays(days) } } },
    { $group: { _id: '$tool', calls: { $sum: 1 }, failures: { $sum: { $cond: [{ $ne: ['$status', 'OK'] }, 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [r._id, r]));
}

/** Every tool as the role's policy sees it, the built-in ones first. */
function policyRows(policy: AskDuncitRolePolicy) {
  const builtIn = QUICK_TOOLS.map((tool) => {
    const allowed = quickToolAllowed(tool, policy);
    const refused = policy.blocked_tools.includes(tool.name) ? 'BLOCKED' : 'AREA_OFF';
    return {
      name: tool.name,
      title: tool.title,
      summary: tool.summary,
      category: tool.category,
      category_label: categoryLabel(tool.category),
      risk: 'READ',
      confirm: false,
      outward: false,
      allowed,
      approval_required: false,
      built_in: true,
      standing: allowed ? 'ALLOWED' : refused,
    };
  });
  const api = getCatalog()
    .tools.filter((tool) => !isEngineExcluded(tool))
    .map((tool) => {
      const refusal = policyRefusal(tool, policy, policy.allow_write);
      return {
        name: tool.name,
        title: tool.title,
        summary: summaryOf(tool.description),
        category: tool.category as string,
        category_label: categoryLabel(tool.category),
        risk: tool.risk as string,
        confirm: tool.confirm,
        outward: tool.outward,
        allowed: refusal === null,
        approval_required: approvalRequired(tool, policy),
        built_in: false,
        standing: (refusal ?? 'ALLOWED') as string,
      };
    });
  return [...builtIn, ...api];
}

const isKnownTool = (name: string): boolean => getCatalog().byName.has(name) || QUICK_TOOLS.some((tool) => tool.name === name);

export const askDuncitToolsAdmin = {
  async summary(role: AskDuncitRoleKey) {
    const rows = policyRows(await askDuncitSettingsService.policyFor(role));
    const allowed = rows.filter((row) => row.allowed);
    return {
      total: rows.length,
      allowed: allowed.length,
      reads: allowed.filter((row) => row.risk === 'READ').length,
      changes: allowed.filter((row) => row.risk !== 'READ').length,
      needs_approval: allowed.filter((row) => row.approval_required).length,
      blocked: rows.filter((row) => row.standing === 'BLOCKED').length,
    };
  },

  /** Allow, block or reset one tool for one person. */
  async setUserAccess(userId: string, toolName: string, access: ToolAccess, actor: AuditActor) {
    if (!isKnownTool(toolName)) throw new GraphQLError('Unknown tool', { extensions: { code: 'BAD_USER_INPUT' } });
    const row = await askDuncitUsers.get(userId);
    const without = (list: readonly string[] | undefined) => (list ?? []).filter((name) => name !== toolName);
    const allowed = without(row?.allowed_tools);
    const blocked = without(row?.blocked_tools);
    if (access === 'ALLOW') allowed.push(toolName);
    if (access === 'BLOCK') blocked.push(toolName);
    return askDuncitUsers.update(userId, { allowed_tools: allowed, blocked_tools: blocked }, actor);
  },

  async table(role: AskDuncitRoleKey, query: TableQueryInput | null | undefined, days = 30) {
    const [policy, usage] = await Promise.all([askDuncitSettingsService.policyFor(role), usageByTool(days)]);
    const rows = policyRows(policy).map((row) => ({
      ...row,
      blocked: policy.blocked_tools.includes(row.name),
      explicitly_allowed: policy.allowed_tools.includes(row.name),
      calls: usage.get(row.name)?.calls ?? 0,
      failures: usage.get(row.name)?.failures ?? 0,
    }));
    return applyTableQueryInMemory(rows, query, TOOL_TABLE);
  },

  categories() {
    const counts = new Map<string, number>();
    for (const tool of getCatalog().tools) {
      if (!isEngineExcluded(tool)) counts.set(tool.category, (counts.get(tool.category) ?? 0) + 1);
    }
    return MCP_CATEGORIES.filter((c) => counts.has(c.key)).map((c) => ({ key: c.key, label: categoryLabel(c.key), tools: counts.get(c.key) ?? 0 }));
  },

  /** Allow, block or reset one tool for one role, and/or force its approval. */
  async setAccess(role: AskDuncitRoleKey, toolName: string, access: ToolAccess, forceApproval: boolean | null, actor: AuditActor) {
    if (!isKnownTool(toolName)) throw new GraphQLError('Unknown tool', { extensions: { code: 'BAD_USER_INPUT' } });
    const policy = await askDuncitSettingsService.policyFor(role);
    const without = (list: string[]) => list.filter((name) => name !== toolName);
    const allowed = access === 'ALLOW' ? [...without(policy.allowed_tools), toolName] : without(policy.allowed_tools);
    const blocked = access === 'BLOCK' ? [...without(policy.blocked_tools), toolName] : without(policy.blocked_tools);
    let approval = policy.approval_tools;
    if (forceApproval === true) approval = [...without(approval), toolName];
    if (forceApproval === false) approval = without(approval);
    return askDuncitSettingsService.updateRole(role, { allowed_tools: allowed, blocked_tools: blocked, approval_tools: approval }, actor);
  },
};
