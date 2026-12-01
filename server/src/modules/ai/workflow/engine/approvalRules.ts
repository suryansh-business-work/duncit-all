import { categoriesOf } from '@microservices/mcp/catalog/self-service';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import type { TrustedStep } from '../models/workflow.model';
import type { ApprovalMode } from '../workflow.constants';

/**
 * When a change waits for a person.
 *
 *  1. The categories the safety settings name always wait: trust cannot lift it.
 *  2. A step a person trusted, with that very tool, does not.
 *  3. Otherwise the workflow's own rule: every change, or the risky ones.
 *
 * Trust is given by a person in the console, never by an AI or over MCP.
 */

export interface ApprovalRuleInput {
  tool: Pick<McpTool, 'name' | 'risk' | 'confirm' | 'outward' | 'category' | 'alsoIn'>;
  mode: ApprovalMode;
  nodeId: string;
  trusted: readonly TrustedStep[];
  alwaysAsk: readonly string[];
}

/** What takes something away, needs a person's yes by name, or reaches outside Duncit. */
export const isRisky = (tool: Pick<McpTool, 'risk' | 'confirm' | 'outward'>): boolean => tool.risk === 'DESTRUCTIVE' || tool.confirm || tool.outward;

export function needsApproval({ tool, mode, nodeId, trusted, alwaysAsk }: ApprovalRuleInput): boolean {
  if (tool.risk === 'READ') return false;
  if (categoriesOf(tool as McpTool).some((category) => alwaysAsk.includes(category))) return true;
  if (trusted.some((step) => step.node_id === nodeId && step.tool === tool.name)) return false;
  if (mode === 'TRUSTED') return false;
  return mode === 'ALWAYS' || isRisky(tool);
}
