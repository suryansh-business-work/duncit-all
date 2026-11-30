/**
 * Server-shaped data for the Uploads console's suites. MockedProvider adds
 * `__typename` to every document, so every object here carries one.
 */

const actor = (id: string, name: string) => ({ __typename: 'MediaActor', id, name });
const bucket = (key: string, files: number, bytes: number) => ({ __typename: 'UploadsBucket', key, files, bytes });

export function dashboard(over: Record<string, unknown> = {}) {
  return {
    __typename: 'UploadsDashboard',
    total_files: 1234,
    total_bytes: 5 * 1024 ** 3,
    deleted_files: 12,
    by_store: [bucket('IMAGEKIT', 1200, 3 * 1024 ** 3), bucket('VPS', 34, 2 * 1024 ** 3)],
    by_kind: [bucket('IMAGE', 1000, 1024 ** 3), bucket('VIDEO', 234, 4 * 1024 ** 3)],
    by_surface: [bucket('PORTALS', 300, 1024 ** 3), bucket('MOBILE', 900, 3 * 1024 ** 3), bucket('', 34, 1024)],
    by_source: [bucket('UPLOAD', 1100, 4 * 1024 ** 3), bucket('BACKFILL', 134, 1024 ** 3)],
    by_day: [{ __typename: 'UploadsDayPoint', date: '2026-10-26', uploads: 6, deletes: 1, bytes: 2048 }],
    top_uploaders: [
      { __typename: 'UploadsUploaderStat', user: actor('u1', 'Asha Rao'), files: 40, bytes: 1024 ** 2 },
      { __typename: 'UploadsUploaderStat', user: actor('u2', ''), files: 3, bytes: 1024 },
    ],
    disk: {
      __typename: 'UploadsDiskUsage',
      total_bytes: 100 * 1024 ** 3,
      free_bytes: 40 * 1024 ** 3,
      used_by_media_bytes: 2 * 1024 ** 3,
      reserve_bytes: 10 * 1024 ** 3,
    },
    scan: { __typename: 'UploadsScanStats', pending: 2, low: 900, medium: 5, high: 1, not_scanned: 326 },
    ...over,
  };
}

export function fileRow(over: Record<string, unknown> = {}) {
  return {
    __typename: 'UploadedFile',
    id: 'file-1',
    store: 'IMAGEKIT',
    kind: 'IMAGE',
    status: 'ACTIVE',
    source: 'UPLOAD',
    url: 'https://ik.imagekit.io/duncit/production/pods/p1/cover.jpg',
    visibility: 'PUBLIC',
    file_name: 'cover.jpg',
    folder: '/production/pods/p1',
    mime_type: 'image/jpeg',
    size_bytes: 2048,
    surface: 'PORTALS',
    origin: 'admin.duncit.com',
    created_at: '2026-10-26T09:30:00.000Z',
    uploaded_by: actor('u1', 'Asha Rao'),
    scan: { __typename: 'MediaFileScan', risk: 'LOW' },
    ...over,
  };
}

export function fileDetail(over: Record<string, unknown> = {}, events?: unknown[]) {
  return {
    __typename: 'UploadedFileDetail',
    file: {
      ...fileRow(),
      public_url: 'https://ik.imagekit.io/duncit/production/pods/p1/cover.jpg',
      description: 'Launch cover',
      checksum_sha256: 'abc123',
      file_id: 'ik-123',
      width: 1600,
      height: 800,
      deleted_by: null,
      deleted_at: null,
      delete_reason: null,
      scan: {
        __typename: 'MediaFileScan',
        status: 'COMPLETED',
        risk: 'LOW',
        action: 'ALLOWED',
        summary: 'A pod cover with people at a cafe.',
        model: 'claude-haiku',
        duration_ms: 1200,
        checked_at: '2026-10-26T09:31:00.000Z',
      },
      ...over,
    },
    events: events ?? [
      {
        __typename: 'UploadedFileEvent',
        id: 'ev-1',
        action: 'UPLOADED',
        actor: actor('u1', 'Asha Rao'),
        origin: 'admin.duncit.com',
        surface: 'PORTALS',
        note: '',
        at: '2026-10-26T09:30:00.000Z',
      },
      {
        __typename: 'UploadedFileEvent',
        id: 'ev-2',
        action: 'RESCANNED',
        actor: null,
        origin: '',
        surface: '',
        note: 'Asked again after a model update',
        at: '2026-10-27T09:30:00.000Z',
      },
    ],
  };
}
