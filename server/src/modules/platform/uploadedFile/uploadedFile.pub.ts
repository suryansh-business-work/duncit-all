import { mediaScanService, resolveEntities } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import type { IMediaScanLog } from '@modules/ai/aiMonitoring/aiMonitoring.model';
import { effectiveVisibility } from '@modules/platform/upload/mediaStore';
import type { IMediaFile, IMediaFileEvent } from './uploadedFile.model';

/**
 * Records and events as the GraphQL contract returns them (every string field
 * has a schema default, so a stored record always carries it). Names are resolved
 * at read time in one query per page (a renamed person shows their new name),
 * and each image's AI audit is the latest AI Monitoring check of its URL.
 */

export interface MediaActor {
  id: string;
  name: string;
}

type FileRow = Pick<
  IMediaFile,
  | 'store'
  | 'kind'
  | 'status'
  | 'source'
  | 'url'
  | 'file_id'
  | 'file_name'
  | 'folder'
  | 'mime_type'
  | 'size_bytes'
  | 'visibility'
  | 'checksum'
  | 'description'
  | 'width'
  | 'height'
  | 'surface'
  | 'origin'
  | 'uploaded_by_id'
  | 'deleted_by_id'
  | 'deleted_at'
  | 'delete_reason'
  | 'created_at'
> & { _id: unknown };

type EventRow = Pick<IMediaFileEvent, 'action' | 'actor_id' | 'origin' | 'surface' | 'note' | 'created_at'> & {
  _id: unknown;
};

const iso = (value: Date | string | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

function actorOf(id: string | null | undefined, names: Map<string, string>): MediaActor | null {
  if (!id) return null;
  return { id, name: names.get(id) || id };
}

function scanOf(log: IMediaScanLog | undefined) {
  if (!log) return null;
  return {
    status: log.status,
    risk: log.risk,
    action: log.action,
    summary: log.summary,
    model: log.ai_model,
    duration_ms: Math.round(log.duration_ms),
    checked_at: iso(log.checked_at),
  };
}

export function toPubFile(doc: FileRow, names: Map<string, string>, scans: Map<string, IMediaScanLog>) {
  const visibility = effectiveVisibility(doc.folder, doc.visibility);
  return {
    id: String(doc._id),
    store: doc.store,
    kind: doc.kind,
    status: doc.status,
    source: doc.source,
    url: doc.url,
    // A private file has an address but no public link; a deleted one has neither.
    public_url: visibility === 'PUBLIC' && doc.status === 'ACTIVE' ? doc.url : null,
    visibility,
    checksum_sha256: doc.checksum ?? '',
    description: doc.description ?? '',
    file_id: doc.file_id,
    file_name: doc.file_name,
    folder: doc.folder,
    mime_type: doc.mime_type,
    size_bytes: doc.size_bytes,
    width: doc.width,
    height: doc.height,
    surface: doc.surface,
    origin: doc.origin,
    uploaded_by: actorOf(doc.uploaded_by_id, names),
    deleted_by: actorOf(doc.deleted_by_id, names),
    deleted_at: iso(doc.deleted_at),
    delete_reason: doc.delete_reason || null,
    created_at: new Date(doc.created_at).toISOString(),
    scan: doc.kind === 'IMAGE' ? scanOf(scans.get(doc.url)) : null,
  };
}

export type PubUploadedFile = ReturnType<typeof toPubFile>;

/** A page of records with their people and AI audits, in two queries whatever the page size. */
export async function toPubFiles(docs: readonly FileRow[]): Promise<PubUploadedFile[]> {
  const people = docs.flatMap((d) => [d.uploaded_by_id ?? '', d.deleted_by_id ?? '']).filter(Boolean);
  const images = docs.filter((d) => d.kind === 'IMAGE').map((d) => d.url);
  const [names, scans] = await Promise.all([resolveEntities(people), mediaScanService.latestByUrls(images)]);
  return docs.map((doc) => toPubFile(doc, names, scans));
}

export function toPubEvent(event: EventRow, names: Map<string, string>) {
  return {
    id: String(event._id),
    action: event.action,
    actor: actorOf(event.actor_id, names),
    origin: event.origin,
    surface: event.surface,
    note: event.note,
    at: new Date(event.created_at).toISOString(),
  };
}

/** Names for a set of ids — the people behind a record's events. */
export const namesFor = (ids: readonly (string | null | undefined)[]): Promise<Map<string, string>> =>
  resolveEntities(ids.filter((id): id is string => Boolean(id)));
