import type { DocumentNode } from 'graphql';
import type { WebsiteExperiencePermission } from '@duncit/gql-types';
import type { Translate } from '@duncit/shell';
import type { Kind, Site, Status } from './types';

/** What the shared pages read of a record, whichever system it is of. */
export interface ExperienceRecord {
  id: string;
  name: string;
  sites: Site[];
  status: Status;
  version: number;
  live_version?: number | null;
  has_unpublished_changes: boolean;
  has_history: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  timezone: string;
  /** Occasions only: switched off by hand while its dates stay. */
  enabled?: boolean;
  /** Occasions only. */
  recurrence?: string;
}

export interface RecordData {
  record: ExperienceRecord | null;
}

/** The record a change answered. A change that answered none is not taken for one that was made. */
export function answered(t: Translate, data: RecordData | null | undefined): ExperienceRecord {
  if (!data?.record) throw new Error(t('marketing.websiteExperience.saveFailed'));
  return data.record;
}

/** What the signed-in person may do, as the server names it. */
export interface SystemPermissions {
  view: WebsiteExperiencePermission;
  create: WebsiteExperiencePermission;
  edit: WebsiteExperiencePermission;
  publish: WebsiteExperiencePermission;
  analytics: WebsiteExperiencePermission;
}

export interface SystemDocuments {
  create: DocumentNode;
  update: DocumentNode;
  duplicate: DocumentNode;
  publish: DocumentNode;
  schedule: DocumentNode;
  pause: DocumentNode;
  resume: DocumentNode;
  archive: DocumentNode;
  rollback: DocumentNode;
  remove: DocumentNode;
  /** Occasions only. */
  enable?: DocumentNode;
  versions: DocumentNode;
  validate: DocumentNode;
  calendar: DocumentNode;
  logs: DocumentNode;
}

/**
 * One of the two systems, as the shared pieces use it. They are separate
 * products: each names its own documents, addresses and permissions here, and
 * the pieces in this folder know neither.
 */
export interface ExperienceSystem {
  kind: Kind;
  path: string;
  /** Names its tables, its tabs and its test ids. */
  id: 'website-campaigns' | 'website-occasions';
  /** Where its uploaded pictures are filed. */
  folder: string;
  permissions: SystemPermissions;
  documents: SystemDocuments;
  /** The server's name of the log table, which the grid's own tools read. */
  logsKey: string;
}
