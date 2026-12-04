import { parse } from 'graphql';
import { z } from 'zod';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { runCrm as runOperation } from '../crm/lead-tools.shared';
import { defineTool } from '../define';

/**
 * Tech > Runtime Health for an AI client: is the release running here healthy,
 * and which app, page or API call is failing — plus the latest errors behind
 * one failing page. Both run the portal's own GraphQL as the signed-in person,
 * so the resolver's TECH_MANAGER gate decides who may read them. Read-only.
 */

const OVERVIEW = parse(/* GraphQL */ `
  query McpRuntimeHealthOverview($hours: Int) {
    runtimeHealthOverview(hours: $hours) {
      environment
      hours
      generatedAt
      release
      totalErrors
      totalCrashes
      apps {
        source
        errors
        crashes
        warnings
        lastSeenAt
        latestRelease
      }
      failedRoutes {
        source
        page
        errors
        lastMessage
        lastSeenAt
      }
      apiFailures {
        operation
        errors
        requests
        errorRate
      }
      deployments {
        release
        status
        services
        smokePassed
        rolledBack
        startedAt
        finishedAt
      }
    }
  }
`);

const ROUTE_ERRORS = parse(/* GraphQL */ `
  query McpRuntimeHealthRouteErrors($source: String!, $page: String!, $hours: Int) {
    runtimeHealthRouteErrors(source: $source, page: $page, hours: $hours) {
      id
      message
      name
      stack
      release
      url
      createdAt
    }
  }
`);

interface Overview {
  environment: string;
  hours: number;
  generatedAt: string;
  release: string;
  totalErrors: number;
  totalCrashes: number;
  apps: { source: string; errors: number; crashes: number; warnings: number; lastSeenAt: string | null; latestRelease: string | null }[];
  failedRoutes: { source: string; page: string; errors: number; lastMessage: string | null; lastSeenAt: string | null }[];
  apiFailures: { operation: string; errors: number; requests: number; errorRate: number }[];
  deployments: { release: string; status: string; services: string[]; smokePassed: boolean | null; rolledBack: boolean; startedAt: string; finishedAt: string | null }[];
}

/** How many rows of each list the summary carries; the portal shows the rest. */
const SHOWN = 10;
const SHOWN_DEPLOYS = 5;

const hours = z.number().int().min(1).max(720).optional().describe('The window in hours, 1 to 720. Left out, the last 24 hours.');

function verdict(overview: Overview): string {
  const latest = overview.deployments[0];
  const deploy = latest ? ` Latest deploy: ${latest.release.slice(0, 7)} ${latest.status}.` : ' No deploy recorded here yet.';
  if (overview.totalCrashes > 0) {
    return `${overview.totalCrashes} crashes and ${overview.totalErrors} errors in ${overview.environment} over the last ${overview.hours} hours.${deploy}`;
  }
  if (overview.totalErrors > 0) {
    return `No crashes; ${overview.totalErrors} errors in ${overview.environment} over the last ${overview.hours} hours.${deploy}`;
  }
  return `No errors logged in ${overview.environment} over the last ${overview.hours} hours.${deploy}`;
}

export const runtimeHealthTool = defineTool({
  name: 'tech_runtime_health',
  title: 'Runtime health',
  description:
    '[Tech & infrastructure · Read-only] Is the release running in this environment healthy? Over the last hours (default 24): total errors and crashes (a page’s error boundary that caught, or a fatal global error), every app and portal ranked by crashes then errors with the newest app version it reported, the pages with the most errors and their latest message, the GraphQL operations that failed most with their error rate (0 to 1), and the latest deploys with their smoke result. Follow a failing page with tech_runtime_error_details. Tech/Super admin only.',
  category: 'tech',
  listedOn: [GATEWAY_ENDPOINT, 'tech'],
  schema: z.object({ hours }).strict(),
  async run(context, args) {
    const overview = await runOperation<Overview>(context, OVERVIEW, { hours: args.hours ?? null }, 'runtimeHealthOverview');
    return {
      summary: verdict(overview),
      environment: overview.environment,
      hours: overview.hours,
      release: overview.release,
      generated_at: overview.generatedAt,
      total_errors: overview.totalErrors,
      total_crashes: overview.totalCrashes,
      apps: overview.apps.slice(0, SHOWN),
      top_failed_routes: overview.failedRoutes.slice(0, SHOWN),
      top_api_failures: overview.apiFailures.slice(0, SHOWN),
      latest_deployments: overview.deployments.slice(0, SHOWN_DEPLOYS),
    };
  },
});

export const runtimeErrorDetailsTool = defineTool({
  name: 'tech_runtime_error_details',
  title: 'Runtime error details',
  description:
    '[Tech & infrastructure · Read-only] The latest errors (up to 20) one app logged on one page: message, error name, the first lines of the stack, the release and the path, newest first. Take source and page exactly as tech_runtime_health returned them. Says nothing about who hit the error. Tech/Super admin only.',
  category: 'tech',
  listedOn: [GATEWAY_ENDPOINT, 'tech'],
  schema: z
    .object({
      source: z.string().trim().min(1).max(300).describe('The app or portal, as tech_runtime_health names it (e.g. mWeb, mobileApp:ios, portal:crm).'),
      page: z.string().trim().min(1).max(300).describe('The page, as tech_runtime_health names it (a route path such as /pods/:id).'),
      hours,
    })
    .strict(),
  async run(context, args) {
    const samples = await runOperation<unknown[]>(
      context,
      ROUTE_ERRORS,
      { source: args.source, page: args.page, hours: args.hours ?? null },
      'runtimeHealthRouteErrors',
    );
    return { source: args.source, page: args.page, count: samples.length, samples };
  },
});
