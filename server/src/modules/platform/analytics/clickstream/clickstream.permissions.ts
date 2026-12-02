/**
 * Clickstream & Behaviour permissions (spec §19).
 *
 * Duncit's roles are whole-portal seats, so the fine-grained permissions below
 * are this module's own, decided on the server for every operation
 * (access/clickstreamAccess.ts). No client ever sends one.
 *
 * Watching one person is never anyone's by default: session replays and screen
 * recordings are granted person by person by the Super Admin, so monitoring an
 * individual member or employee always has a named, audited holder.
 */

export const CLICKSTREAM_PERMISSIONS = [
  'clickstream.analytics.global.view',
  'clickstream.analytics.user.view',
  'clickstream.heatmaps.view',
  'clickstream.replays.view',
  'clickstream.recordings.view',
  'clickstream.simulator.access',
  'clickstream.config.manage',
  'clickstream.recording_config.manage',
  'clickstream.storage.manage',
  'clickstream.retention.manage',
  'clickstream.scheduler.manage',
  'clickstream.export',
  'clickstream.delete.preview',
  'clickstream.delete.execute',
  'clickstream.audit.view',
  'clickstream.mcp.access',
] as const;

export type ClickstreamPermission = (typeof CLICKSTREAM_PERMISSIONS)[number];

const ANALYST: readonly ClickstreamPermission[] = [
  'clickstream.analytics.global.view',
  // The Analytics console has always shown a member's timeline to its staff (Product › User Analytics).
  'clickstream.analytics.user.view',
  'clickstream.heatmaps.view',
  'clickstream.mcp.access',
];

const OPERATOR: readonly ClickstreamPermission[] = [
  'clickstream.analytics.global.view',
  'clickstream.heatmaps.view',
  'clickstream.config.manage',
  'clickstream.storage.manage',
  'clickstream.retention.manage',
  'clickstream.scheduler.manage',
  'clickstream.delete.preview',
  'clickstream.audit.view',
  'clickstream.mcp.access',
];

/** What each role holds until Access Management says otherwise. The Super Admin holds everything. */
export const CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS: Readonly<Record<string, readonly ClickstreamPermission[]>> = {
  ANALYTICS_MANAGER: ANALYST,
  TECH_MANAGER: OPERATOR,
};

/** What an AI acting for somebody may never do, whoever that somebody is: look at pixels, or switch pixel capture on. */
export const CLICKSTREAM_HUMAN_ONLY: ReadonlySet<ClickstreamPermission> = new Set<ClickstreamPermission>([
  'clickstream.recordings.view',
  'clickstream.recording_config.manage',
]);
