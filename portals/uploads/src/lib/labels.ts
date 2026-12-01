import type { StatusChipColor } from '@duncit/ui';

/**
 * The server's uploads vocabularies (uploadedFile typeDefs) and the copy key
 * each value renders as. Every key is written out in full, never composed, so
 * the translation gate can see that it is rendered.
 */

export type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

export interface Vocabulary {
  key: string;
  color: StatusChipColor;
}

/** Where a file lives: ImageKit, or the VPS store. */
export const MEDIA_STORE: Readonly<Record<string, Vocabulary>> = {
  IMAGEKIT: { key: 'uploads.store.imagekit', color: 'info' },
  VPS: { key: 'uploads.store.vps', color: 'warning' },
};

/** Where a new file may be sent. */
export const UPLOAD_STORAGE: Readonly<Record<string, Vocabulary>> = {
  AUTO: { key: 'uploads.store.auto', color: 'default' },
  IMAGEKIT: { key: 'uploads.store.imagekit', color: 'info' },
  VPS: { key: 'uploads.store.vps', color: 'warning' },
};

/** Who may open a file. */
export const MEDIA_VISIBILITY: Readonly<Record<string, Vocabulary>> = {
  PUBLIC: { key: 'uploads.visibility.public', color: 'success' },
  PRIVATE: { key: 'uploads.visibility.private', color: 'error' },
};

/** What a file is. */
export const MEDIA_KIND: Readonly<Record<string, Vocabulary>> = {
  IMAGE: { key: 'uploads.kind.image', color: 'default' },
  VIDEO: { key: 'uploads.kind.video', color: 'default' },
  AUDIO: { key: 'uploads.kind.audio', color: 'default' },
  DOCUMENT: { key: 'uploads.kind.document', color: 'default' },
  ARCHIVE: { key: 'uploads.kind.archive', color: 'default' },
  OTHER: { key: 'uploads.kind.other', color: 'default' },
};

/** Whether a file is still there. */
export const MEDIA_STATUS: Readonly<Record<string, Vocabulary>> = {
  ACTIVE: { key: 'uploads.status.active', color: 'success' },
  DELETED: { key: 'uploads.status.deleted', color: 'default' },
};

/** How a file came in. */
export const MEDIA_SOURCE: Readonly<Record<string, Vocabulary>> = {
  UPLOAD: { key: 'uploads.source.upload', color: 'default' },
  IMPORT: { key: 'uploads.source.import', color: 'default' },
  REEL_EXPORT: { key: 'uploads.source.reelExport', color: 'default' },
  APP_BUILD: { key: 'uploads.source.appBuild', color: 'default' },
  MCP: { key: 'uploads.source.mcp', color: 'default' },
  BACKFILL: { key: 'uploads.source.backfill', color: 'default' },
};

/** The surface a request came from ('' = unknown). */
export const MEDIA_SURFACE: Readonly<Record<string, Vocabulary>> = {
  PORTALS: { key: 'uploads.surface.portals', color: 'default' },
  MOBILE: { key: 'uploads.surface.mobile', color: 'default' },
  MWEB: { key: 'uploads.surface.mweb', color: 'default' },
  MCP: { key: 'uploads.surface.mcp', color: 'default' },
  SYSTEM: { key: 'uploads.surface.system', color: 'default' },
};

/** One step of a file's history. */
export const MEDIA_ACTION: Readonly<Record<string, Vocabulary>> = {
  UPLOADED: { key: 'uploads.action.uploaded', color: 'success' },
  IMPORTED: { key: 'uploads.action.imported', color: 'info' },
  DELETED: { key: 'uploads.action.deleted', color: 'error' },
  BACKFILLED: { key: 'uploads.action.backfilled', color: 'default' },
  RESCANNED: { key: 'uploads.action.rescanned', color: 'info' },
  DUPLICATE: { key: 'uploads.action.duplicate', color: 'default' },
};

/** The AI audit's risk for an image (AI Monitoring's levels). */
export const SCAN_RISK: Readonly<Record<string, Vocabulary>> = {
  PENDING: { key: 'uploads.risk.pending', color: 'default' },
  LOW: { key: 'uploads.risk.low', color: 'success' },
  MEDIUM: { key: 'uploads.risk.medium', color: 'warning' },
  HIGH: { key: 'uploads.risk.high', color: 'error' },
};

/** Where an image's AI audit is (AI Monitoring's check statuses). */
export const SCAN_STATUS: Readonly<Record<string, Vocabulary>> = {
  PENDING: { key: 'uploads.scanStatus.pending', color: 'default' },
  COMPLETED: { key: 'uploads.scanStatus.completed', color: 'success' },
  FAILED: { key: 'uploads.scanStatus.failed', color: 'error' },
  SKIPPED: { key: 'uploads.scanStatus.skipped', color: 'default' },
};

/** What the AI audit did about an image. */
export const SCAN_ACTION: Readonly<Record<string, Vocabulary>> = {
  NONE: { key: 'uploads.scanAction.none', color: 'default' },
  ALLOWED: { key: 'uploads.scanAction.allowed', color: 'success' },
  FLAGGED: { key: 'uploads.scanAction.flagged', color: 'warning' },
  BLOCKED: { key: 'uploads.scanAction.blocked', color: 'error' },
};

/** A vocabulary value in the reader's language; an unknown value reads as itself, a blank one as "Unknown". */
export function vocabularyLabel(vocabulary: Readonly<Record<string, Vocabulary>>, value: string, t: Translate): string {
  if (!value) return t('uploads.common.unknown');
  const entry = vocabulary[value.toUpperCase()];
  return entry ? t(entry.key) : value;
}

/** Chip colours and `enum` column options for a vocabulary — shared with every console. */
export { vocabularyColors, vocabularyOptions } from '@duncit/ui';
