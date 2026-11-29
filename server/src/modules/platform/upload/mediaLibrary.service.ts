import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { getImagekitConfig } from './upload.service';
import { isPrivateUploadFolder } from './uploadFolder';
import { recordDeletedFiles } from '@modules/platform/uploadedFile/uploadedFile.recorder';

/**
 * ImageKit's Media Management API — the half the browser can never touch.
 *
 * Uploading is already a direct browser call signed by `getImagekitAuth`, but
 * listing, renaming, tagging and deleting all authenticate with the PRIVATE
 * key. So the file manager's every read and write goes through here, and the
 * key stays on the server exactly as it does for uploads.
 */

const API = 'https://api.imagekit.io/v1';
/** ImageKit's own ceiling for one list call. */
const MAX_LIMIT = 1000;

async function authHeader(): Promise<string> {
  const { privateKey } = await getImagekitConfig();
  if (!privateKey) {
    throw new GraphQLError(
      'ImageKit is not configured. Add it in Tech portal → Environment Variables → ImageKit.',
      { extensions: { code: 'CONFIG_ERROR' } }
    );
  }
  const credentials = Buffer.from(`${privateKey}:`).toString('base64');
  return `Basic ${credentials}`;
}

/**
 * One call to ImageKit, with its error message carried through.
 *
 * ImageKit answers a bad request with a JSON `message` that names the actual
 * problem ("Your account cannot be authenticated", "File not found"). Replacing
 * that with a status code would throw away the only useful part.
 */
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: await authHeader(),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message = body?.message || res.statusText;
    logs.server.warn('mediaLibrary', 'imagekit', { path, status: res.status, message });
    throw new GraphQLError(`ImageKit: ${message}`, { extensions: { code: 'BAD_GATEWAY', status: res.status } });
  }
  return body as T;
}

/** One file or folder as the portal renders it. */
export interface MediaItem {
  fileId: string;
  name: string;
  filePath: string;
  url: string;
  thumbnail: string | null;
  type: string;
  fileType: string | null;
  mime: string | null;
  size: number;
  width: number | null;
  height: number | null;
  tags: string[];
  createdAt: string | null;
  updatedAt: string | null;
  versionId: string | null;
}

const toItem = (raw: any): MediaItem => ({
  // A folder has no fileId; its folderId is the stable handle instead.
  fileId: String(raw.fileId ?? raw.folderId ?? ''),
  name: String(raw.name ?? ''),
  filePath: String(raw.filePath ?? ''),
  url: String(raw.url ?? ''),
  thumbnail: raw.thumbnail ?? null,
  type: String(raw.type ?? 'file'),
  fileType: raw.fileType ?? null,
  mime: raw.mime ?? null,
  size: Number(raw.size ?? 0),
  width: raw.width ?? null,
  height: raw.height ?? null,
  tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
  createdAt: raw.createdAt ?? null,
  updatedAt: raw.updatedAt ?? null,
  versionId: raw.versionId ?? null,
});

/**
 * A search box that behaves like a search box.
 *
 * ImageKit's `searchQuery` is an expression language, not a substring — typing
 * `logo` into it is a syntax error. What a person means is "name contains
 * this", so that is what gets built, with the quote escaped so a stray `"` is
 * a search for a quote rather than a broken query.
 *
 * Image-vs-other does NOT belong in here. `type` inside a searchQuery means
 * `file` / `file-version` / `folder`, so `type = "image"` is valid syntax that
 * matches nothing at all — no error, just an empty page. That silence is what
 * made the console agent report "there are no images in the media library"
 * while ImageKit held thousands. Kind is its own query parameter; see `list`.
 */
function searchExpression(search?: string | null): string | undefined {
  const term = search?.trim();
  if (!term) return undefined;
  const escaped = term.replaceAll('"', String.raw`\"`);
  return `name : "${escaped}"`;
}

/** ImageKit's own `fileType` values. Anything else means "do not filter". */
const FILE_TYPES = new Set(['image', 'non-image']);

interface ListInput {
  search?: string | null;
  path?: string | null;
  fileType?: string | null;
  skip?: number | null;
  limit?: number | null;
  sort?: string | null;
}

export const mediaLibraryService = {
  /** A page of files, newest first unless asked otherwise. */
  async list(input: ListInput): Promise<MediaItem[]> {
    return (await mediaLibraryService.listPage(input)).items;
  },

  /**
   * The same page, with how many entries ImageKit returned before the private
   * ones were dropped — what a caller paging to the end has to compare with the
   * limit, or a page that held one private file would read as the last.
   */
  async listPage(input: ListInput): Promise<{ items: MediaItem[]; fetched: number }> {
    const params = new URLSearchParams();
    params.set('limit', String(Math.min(MAX_LIMIT, Math.max(1, input.limit ?? 40))));
    params.set('skip', String(Math.max(0, input.skip ?? 0)));
    params.set('sort', input.sort || 'DESC_CREATED');
    if (input.path) params.set('path', input.path);
    // Its own parameter, not a searchQuery clause — see searchExpression.
    if (input.fileType && FILE_TYPES.has(input.fileType)) params.set('fileType', input.fileType);
    const query = searchExpression(input.search);
    if (query) params.set('searchQuery', query);
    const raw = (await call<any[]>(`/files?${params.toString()}`)) ?? [];
    // The drawer is open to every signed-in person; private payment evidence
    // (and the folders that hold it) is Finance's alone, so it is never listed.
    const items = raw.filter((item) => item?.isPrivateFile !== true && !isPrivateUploadFolder(item?.filePath)).map(toItem);
    return { items, fetched: raw.length };
  },

  /** Everything ImageKit knows about one file — the details panel. */
  async byId(fileId: string): Promise<MediaItem> {
    return toItem(await call<any>(`/files/${fileId}/details`));
  },

  /**
   * Delete by id, in one call.
   *
   * The bulk endpoint reports which ids it could not delete instead of failing
   * the batch, so a file someone else already removed does not cost the caller
   * the other nineteen.
   */
  async remove(fileIds: string[], actor: { id: string; origin?: string; surface?: string }): Promise<number> {
    if (fileIds.length === 0) return 0;
    logs.server.warn('mediaLibrary', 'delete', { userId: actor.id, count: fileIds.length });
    const result = await call<{ successfullyDeletedFileIds?: string[] }>('/files/batch/deleteByFileIds', {
      method: 'POST',
      body: JSON.stringify({ fileIds }),
    });
    const deleted = result?.successfullyDeletedFileIds ?? [];
    // The Uploads portal's history: who removed each file, and from where.
    recordDeletedFiles({ store: 'IMAGEKIT', fileIds: deleted, actorId: actor.id, origin: actor.origin, surface: actor.surface });
    return deleted.length;
  },

  /**
   * Delete one file. A file ImageKit no longer has is reported as MISSING
   * rather than thrown: the caller wants it gone, and it is.
   */
  async removeOne(fileId: string): Promise<'DELETED' | 'MISSING'> {
    try {
      await call(`/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
      return 'DELETED';
    } catch (error) {
      if (error instanceof GraphQLError && error.extensions?.status === 404) return 'MISSING';
      throw error;
    }
  },

  /**
   * Rename in place. `purgeCache` costs an ImageKit purge credit, so it is the
   * caller's decision rather than something done on every rename.
   */
  async rename(fileId: string, newFileName: string, purgeCache: boolean): Promise<MediaItem> {
    const file = await mediaLibraryService.byId(fileId);
    await call('/files/rename', {
      method: 'PUT',
      body: JSON.stringify({ filePath: file.filePath, newFileName, purgeCache }),
    });
    return mediaLibraryService.byId(fileId);
  },

  /** Tags and the focus rectangle a smart crop uses. */
  async update(fileId: string, input: { tags?: string[] | null; customCoordinates?: string | null }) {
    const body: Record<string, unknown> = {};
    if (input.tags) body.tags = input.tags;
    if (input.customCoordinates) body.customCoordinates = input.customCoordinates;
    return toItem(await call<any>(`/files/${fileId}/details`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }));
  },

  /** Whether a video has an audio track — ImageKit names an `audioCodec` only when it does. */
  async hasAudio(url: string): Promise<boolean> {
    const params = new URLSearchParams({ url });
    const metadata = await call<{ audioCodec?: string }>(`/metadata?${params.toString()}`);
    return !!metadata?.audioCodec;
  },

  /**
   * Create a folder, parents included — ImageKit creates every missing folder
   * in `parentFolderPath` itself. Asking for one that already exists is not an
   * error worth stopping for, so the caller decides whether a failure matters.
   */
  async createFolder(folderPath: string): Promise<void> {
    const segments = folderPath.split('/').filter(Boolean);
    const folderName = segments.pop();
    if (!folderName) return;
    await call('/folder', {
      method: 'POST',
      body: JSON.stringify({ folderName, parentFolderPath: `/${segments.join('/')}` }),
    });
  },

  /**
   * Copy one file into a folder, keeping its name. The source is left exactly
   * where it was, so every URL already pointing at it keeps working. A file of
   * the same name already at the destination gains a version rather than a
   * duplicate, which is what makes a retried copy harmless.
   */
  async copy(sourceFilePath: string, destinationPath: string): Promise<void> {
    await call('/files/copy', {
      method: 'POST',
      body: JSON.stringify({ sourceFilePath, destinationPath, includeFileVersions: false }),
    });
  },

  /** Drop a URL from ImageKit's CDN cache after replacing what sits behind it. */
  async purge(url: string): Promise<string> {
    const result = await call<{ requestId?: string }>('/files/purge', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
    return result?.requestId ?? '';
  },
};
