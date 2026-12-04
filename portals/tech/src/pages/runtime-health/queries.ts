import { gql } from '@apollo/client';

/**
 * Runtime Health: what broke at runtime, where, and since which deploy.
 * One query for the whole board (runtimeHealthOverview) and one for the
 * errors behind a single failing page (runtimeHealthRouteErrors).
 */
export const RUNTIME_HEALTH_OVERVIEW = gql`
  query RuntimeHealthOverview($hours: Int) {
    runtimeHealthOverview(hours: $hours) {
      environment
      hours
      generatedAt
      release
      totalErrors
      totalCrashes
      apps { source errors crashes warnings lastSeenAt latestRelease }
      failedRoutes { source page errors lastMessage lastSeenAt }
      apiFailures { operation errors requests errorRate }
      trend { bucket errors crashes }
      deployments {
        id
        environment
        release
        services
        status
        smokePassed
        smokeSummary
        rolledBack
        startedAt
        finishedAt
        runUrl
      }
    }
  }
`;

export const RUNTIME_HEALTH_ROUTE_ERRORS = gql`
  query RuntimeHealthRouteErrors($source: String!, $page: String!, $hours: Int) {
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
`;

export interface RuntimeHealthApp {
  source: string;
  errors: number;
  crashes: number;
  warnings: number;
  lastSeenAt: string | null;
  latestRelease: string | null;
}

export interface RuntimeHealthRoute {
  source: string;
  page: string;
  errors: number;
  lastMessage: string | null;
  lastSeenAt: string | null;
}

export interface RuntimeHealthApiFailure {
  operation: string;
  errors: number;
  requests: number;
  errorRate: number;
}

export interface RuntimeHealthTrendPoint {
  bucket: string;
  errors: number;
  crashes: number;
}

export interface RuntimeDeployment {
  id: string;
  environment: string;
  release: string;
  services: string[];
  status: string;
  smokePassed: boolean | null;
  smokeSummary: string | null;
  rolledBack: boolean;
  startedAt: string;
  finishedAt: string | null;
  runUrl: string | null;
}

export interface RuntimeHealthOverview {
  environment: string;
  hours: number;
  generatedAt: string;
  release: string;
  totalErrors: number;
  totalCrashes: number;
  apps: RuntimeHealthApp[];
  failedRoutes: RuntimeHealthRoute[];
  apiFailures: RuntimeHealthApiFailure[];
  trend: RuntimeHealthTrendPoint[];
  deployments: RuntimeDeployment[];
}

export interface RuntimeHealthErrorSample {
  id: string;
  message: string;
  name: string | null;
  stack: string | null;
  release: string | null;
  url: string | null;
  createdAt: string;
}

/** The windows the board offers, in hours, with the copy key that names each. */
export const WINDOWS: ReadonlyArray<{ hours: number; key: string }> = [
  { hours: 1, key: 'tech.runtimeHealth.window1h' },
  { hours: 24, key: 'tech.runtimeHealth.window24h' },
  { hours: 168, key: 'tech.runtimeHealth.window7d' },
  { hours: 720, key: 'tech.runtimeHealth.window30d' },
];

export const DEFAULT_WINDOW = 24;

/** Status → copy key and chip colour. An unknown status reads as itself. */
type ChipColor = 'success' | 'error' | 'warning' | 'info' | 'default';

const STATUS_META = new Map<string, { key: string; color: ChipColor }>([
  ['HEALTHY', { key: 'tech.runtimeHealth.statusHealthy', color: 'success' }],
  ['FAILED', { key: 'tech.runtimeHealth.statusFailed', color: 'error' }],
  ['ROLLED_BACK', { key: 'tech.runtimeHealth.statusRolledBack', color: 'warning' }],
  ['STARTED', { key: 'tech.runtimeHealth.statusStarted', color: 'info' }],
]);

export function deploymentStatusMeta(status: string): { key: string | null; color: ChipColor } {
  return STATUS_META.get(status) ?? { key: null, color: 'default' };
}

/** A git sha as people read it. */
export const shortSha = (sha: string | null | undefined): string => (sha ? sha.slice(0, 9) : '');

/** errorRate (0..1) as a percentage with one decimal. */
export const percent = (rate: number): string => `${(Math.round(rate * 1000) / 10).toFixed(1)}%`;
