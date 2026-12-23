import { parse } from 'graphql';
import { z } from 'zod';
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { runCrm as runOperation } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';

/**
 * tech_mobile_release_readiness — "what can we release right now, and what
 * stops the rest?" in one call: the newest production build of each application
 * and platform, put through the same release check the portal shows, for every
 * place it could go. Runs the portal's own reads as the signed-in person, so it
 * answers exactly what they may see. Read-only: it releases nothing.
 */

const APPS = parse(/* GraphQL */ `
  query McpMobileReadinessApps {
    mobileApps {
      app
      name
      audience
      android {
        ...Platform
      }
      ios {
        ...Platform
      }
    }
  }
  fragment Platform on MobileAppPlatform {
    platform
    identifier
    distribution
    distribution_state
    store_configured
    connection_ok
    connection_message
    open_issues
    release_targets
    latest_production_build {
      id
      build_no
      version
      build_number
      created_at
    }
  }
`);

const PREFLIGHT = parse(/* GraphQL */ `
  query McpMobileReadinessPreflight($build_id: ID!, $target: MobileReleaseTarget!) {
    releasePreflight(build_id: $build_id, target: $target) {
      production
      organizations
      release_notes
      can_release
      checks {
        key
        status
        detail
        fix
      }
    }
  }
`);

interface BuildRef {
  id: string;
  build_no: string;
  version: string;
  build_number: string;
  created_at: string;
}

interface PlatformRow {
  platform: 'ANDROID' | 'IOS';
  identifier: string;
  distribution: string;
  distribution_state: string;
  store_configured: boolean;
  connection_ok: boolean | null;
  connection_message: string;
  open_issues: number;
  release_targets: string[];
  latest_production_build: BuildRef | null;
}

interface AppRow {
  app: AppBuildApp;
  name: string;
  audience: string;
  android: PlatformRow;
  ios: PlatformRow;
}

interface Preflight {
  production: boolean;
  organizations: string[];
  release_notes: string;
  can_release: boolean;
  checks: { key: string; status: 'PASS' | 'WARN' | 'BLOCK'; detail: string; fix: string }[];
}

const schema = z
  .object({
    app: z
      .enum(['DUNCIT', 'CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'])
      .optional()
      .describe(
        'Only this application: DUNCIT (public), CRM (Duncit CRM, private), or a public studio app: VENUE (Venue Studio), HOST (Host Studio), CLUB (Club Admin Studio), BRAND (Brand Studio) or GIG (Gig Jobs). Left out, all seven.'
      ),
    platform: z.enum(['ANDROID', 'IOS']).optional().describe('Only this platform. Left out, both.'),
  })
  .strict();

const sentences = (preflight: Preflight, status: 'WARN' | 'BLOCK'): string[] =>
  preflight.checks
    .filter((check) => check.status === status)
    .map((check) => `${check.key}: ${check.detail}${check.fix ? ` Fix: ${check.fix}` : ''}`);

/** One place a build could go. A check that could not be read is a blocker in its own words, not a failed call. */
async function targetReadiness(context: ToolContext, build: BuildRef, target: string) {
  try {
    const preflight = await runOperation<Preflight>(context, PREFLIGHT, { build_id: build.id, target }, 'releasePreflight');
    return {
      target,
      production: preflight.production,
      can_release: preflight.can_release,
      blockers: sentences(preflight, 'BLOCK'),
      warnings: sentences(preflight, 'WARN'),
      organizations: preflight.organizations,
      release_notes: preflight.release_notes,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { target, can_release: false, blockers: [reason], warnings: [] };
  }
}

async function platformReadiness(context: ToolContext, application: AppRow, row: PlatformRow) {
  const { latest_production_build: build, release_targets: targets, ...facts } = row;
  return {
    app: application.app,
    name: application.name,
    audience: application.audience,
    ...facts,
    build,
    targets: build ? await Promise.all(targets.map((target) => targetReadiness(context, build, target))) : [],
    note: build ? '' : 'There is no successful production build to release yet.',
  };
}

export const mobileReleaseReadinessTool = defineTool({
  name: 'tech_mobile_release_readiness',
  title: 'Mobile release readiness',
  description:
    '[Tech & infrastructure · Read-only] What can be released right now, and what stops the rest. For Duncit, Duncit CRM and the five studio apps (Venue Studio, Host Studio, Club Admin Studio, Brand Studio, Gig Jobs) on Android and iOS it takes the newest successful production build and runs the portal’s own release check for every place it could go (Google Play internal, closed and production; TestFlight and App Review). Returns, per place: can_release, every blocker, every warning (each with its exact fix: store listing text, App Review details, age rating, icon, 16 KB alignment and Advertising ID of the Android bundle), the organizations and the release notes, with the store connection, private distribution state and open rejections. tech_store_checklist gives the same list for one application and store without a build. Google Play’s content rating, data safety and Advertising ID answers are recorded by a person in the portal, never through this connector. Releases nothing: a release still needs tech_release_preflight and a person’s yes. Tech/Super admin only.',
  category: 'tech',
  listedOn: [GATEWAY_ENDPOINT, 'tech'],
  schema,
  async run(context, args) {
    const applications = await runOperation<AppRow[]>(context, APPS, {}, 'mobileApps');
    const rows = applications
      .filter((application) => !args.app || application.app === args.app)
      .flatMap((application) => [application.android, application.ios].map((row) => ({ application, row })))
      .filter(({ row }) => !args.platform || row.platform === args.platform);
    const platforms = await Promise.all(rows.map(({ application, row }) => platformReadiness(context, application, row)));
    const targets = platforms.flatMap((platform) => platform.targets);
    return {
      ready: targets.filter((target) => target.can_release).length,
      blocked: targets.filter((target) => !target.can_release).length,
      without_build: platforms.filter((platform) => platform.build === null).length,
      platforms,
    };
  },
});
