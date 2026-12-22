import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { MobileAppAuditModel, type IMobileAppAudit } from './mobileApp.model';

/** The actions the Audit Logs table filters on. */
export type MobileAuditAction =
  | 'BUILD_TRIGGERED'
  | 'BUILD_DELETED'
  | 'RELEASE_STARTED'
  | 'RELEASE_FINISHED'
  | 'RELEASE_FAILED'
  | 'ROLLOUT_CHANGED'
  | 'TESTING_CHANGED'
  | 'LISTING_SAVED'
  | 'LISTING_PUBLISHED'
  | 'DISTRIBUTION_SAVED'
  | 'DISTRIBUTION_CONFIRMED'
  | 'VISIBILITY_CHECKED'
  | 'CONNECTION_TESTED'
  | 'SIGNING_GENERATED'
  | 'SIGNING_DOWNLOADED'
  | 'SETTINGS_SAVED'
  | 'OWNERSHIP_APPLIED'
  | 'USERS_NOTIFIED'
  | 'DECLARATION_RECORDED'
  | 'ASSETS_SYNCED'
  | 'AVAILABILITY_CHANGED'
  | 'AVAILABILITY_APPLIED';

export interface MobileAuditEntry {
  app: AppBuildApp;
  platform?: AppBuildPlatform | null;
  action: MobileAuditAction;
  /** One line, never a credential. */
  summary: string;
  actor: string;
}

/** Write one entry. A failed write is logged and swallowed: it must never fail the action it records. */
export async function recordMobileAudit(entry: MobileAuditEntry): Promise<void> {
  try {
    await MobileAppAuditModel.create({ ...entry, platform: entry.platform ?? null });
  } catch (err) {
    logs.server.error('mobileApp', 'audit', { error: err, action: entry.action, app: entry.app });
  }
}

const AUDIT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['summary', 'actor', 'action'],
  sortFields: { created_at: 'created_at', action: 'action', actor: 'actor', platform: 'platform', summary: 'summary' },
  filterFields: {
    action: { type: 'enum' },
    platform: { type: 'enum' },
    actor: { type: 'string' },
    summary: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** One app's audit trail — never the other app's, whatever the table asks for. */
export async function mobileAppAuditTable(app: AppBuildApp, query?: TableQueryInput | null) {
  const { docs, total, page, page_size } = await runTableQuery<IMobileAppAudit>(
    MobileAppAuditModel,
    { app },
    query,
    AUDIT_TABLE_CONFIG
  );
  return {
    rows: docs.map((doc) => ({
      id: String(doc._id),
      app: doc.app,
      platform: doc.platform,
      action: doc.action,
      summary: doc.summary,
      actor: doc.actor,
      created_at: doc.created_at.toISOString(),
    })),
    total,
    page,
    page_size,
  };
}
