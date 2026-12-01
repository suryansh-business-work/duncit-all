import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type { Request, Response } from 'express';
import type { AuthUser } from '@context';
import { getCatalog } from '@microservices/mcp/catalog/catalog';
import type { CallSession } from '@microservices/mcp/execute/pipeline';
import { GATEWAY_ENDPOINT, SUPPORTED_SCOPES } from '@microservices/mcp/mcp.constants';
import { mcpSettingsService } from '@microservices/mcp/settings/settings.service';
import { identityForToken } from '@modules/access/auth/token-identity';
import { askDuncitApollo } from '@modules/ai/askDuncit/mcp/askDuncit.session';
import { hasRole } from '@middleware/rbac';
import { WORKFLOW_CLIENT_NAME, WORKFLOW_ROLES, WorkflowStepError } from '../workflow.constants';

/**
 * A run's way into Duncit: the person it runs for, with the roles they hold
 * right now, through the same MCP pipeline an AI client uses. A role taken away
 * takes it away from every run of theirs at once.
 */

const nothing = () => undefined;

/** A run has no HTTP request behind it. Resolvers that read one get an empty one. */
function backgroundHttp(): { req: Request; res: Response } {
  const incoming = new IncomingMessage(new Socket());
  const req = Object.assign(incoming, { get: nothing, header: nothing, ip: undefined, body: {}, query: {}, cookies: {} });
  const res = new ServerResponse(incoming);
  return { req: req as unknown as Request, res: res as unknown as Response };
}

/** The account a run acts as, or an error when it may no longer run workflows. */
export async function runIdentity(userId: string): Promise<AuthUser> {
  const user = await identityForToken(userId, Math.floor(Date.now() / 1000));
  if (!user) throw new WorkflowStepError('NO_ACCOUNT', 'The account this workflow runs for is no longer active.');
  if (!hasRole(user, WORKFLOW_ROLES)) throw new WorkflowStepError('NO_ACCESS', 'The person this workflow runs for may no longer run workflows.');
  return user;
}

export async function buildRunSession(user: AuthUser, isCancelled: () => boolean): Promise<CallSession> {
  return {
    caller: { apollo: askDuncitApollo(), user, ...backgroundHttp(), isClientGone: isCancelled },
    endpoint: GATEWAY_ENDPOINT,
    scopes: [...SUPPORTED_SCOPES],
    connection: { id: '', clientName: WORKFLOW_CLIENT_NAME },
    publicUrl: '',
    catalog: getCatalog(),
    settings: await mcpSettingsService.get(),
    meta: { ip: null, userAgent: WORKFLOW_CLIENT_NAME },
  };
}
