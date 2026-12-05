import { logs } from '@observability/log';
import { validate } from '@utils/validate';
import { driveAccountEmail } from '@modules/ai/reel/reel.drive';
import { reelMediaLinks } from '@modules/ai/reel/reel.media';
import { FOLDER_MIME, badInput, driveDelete, driveRequest, parseDriveItemId } from './googleDrive.client';
import { FILE_FIELDS, KIND_CLAUSES, quoteQuery, toDriveFile, type DriveFile, type RawDriveFile } from './googleDrive.files';
import {
  DEFAULT_PAGE_SIZE,
  itemName,
  itemRef,
  searchSchema,
  shareSchema,
  type DriveSearchInput,
  type DriveShareInput,
} from './googleDrive.inputs';

/**
 * The Drive manager: find, read and organise what is shared with Duncit's
 * Drive service account. Every change is logged with who asked for it; the
 * MCP keeps its own record of the reason on top.
 */

const PERMISSION_FIELDS = 'id,type,role,emailAddress,domain,displayName';

interface RawPermission {
  id?: string;
  type?: string;
  role?: string;
  emailAddress?: string;
  domain?: string;
  displayName?: string;
}

export interface DrivePermission {
  id: string;
  type: string;
  role: string;
  email: string;
  domain: string;
  display_name: string;
}

const toPermission = (raw: RawPermission): DrivePermission => ({
  id: raw.id ?? '',
  type: (raw.type ?? '').toUpperCase(),
  role: (raw.role ?? '').toUpperCase(),
  email: raw.emailAddress ?? '',
  domain: raw.domain ?? '',
  display_name: raw.displayName ?? '',
});

/** A pasted link or id, checked and reduced to the Drive id. */
async function idOf(ref: unknown, field = 'file'): Promise<string> {
  const value = await validate(itemRef, ref);
  const id = parseDriveItemId(value);
  if (!id) throw badInput(`${field}: that is not a Google Drive link or id.`);
  return id;
}

const fileQuery = { fields: FILE_FIELDS };

function rawFile(id: string, what = 'that file'): Promise<RawDriveFile> {
  return driveRequest<RawDriveFile>(`/files/${encodeURIComponent(id)}`, { query: fileQuery, what });
}

async function described(raw: RawDriveFile): Promise<DriveFile> {
  return toDriveFile(raw, await reelMediaLinks());
}

async function patchFile(id: string, body: unknown, query: Record<string, string> = {}): Promise<DriveFile> {
  const raw = await driveRequest<RawDriveFile>(`/files/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    query: { ...fileQuery, ...query },
    body,
    what: 'that file',
  });
  return described(raw);
}

async function folderId(ref: unknown, field: string): Promise<string> {
  const id = await idOf(ref, field);
  const raw = await rawFile(id, 'that folder');
  if (raw.mimeType !== FOLDER_MIME) throw badInput(`${field}: that Google Drive link is not a folder.`);
  return id;
}

/** The Drive `q` for a search: every filter given, joined with `and`. */
async function searchClauses(input: DriveSearchInput): Promise<string> {
  const clauses = [`trashed = ${input.in_trash === true}`];
  if (input.text) clauses.push(`fullText contains '${quoteQuery(input.text)}'`);
  if (input.name) clauses.push(`name contains '${quoteQuery(input.name)}'`);
  if (input.kind) clauses.push(KIND_CLAUSES[input.kind]);
  if (input.folder) clauses.push(`'${await idOf(input.folder, 'folder')}' in parents`);
  if (typeof input.starred === 'boolean') clauses.push(`starred = ${input.starred}`);
  if (input.modified_after) clauses.push(`modifiedTime > '${new Date(input.modified_after).toISOString()}'`);
  return clauses.join(' and ');
}

/** Drive sorts a full-text search by relevance only; everything else by folder, then name or newest. */
function orderOf(input: DriveSearchInput): Record<string, string> {
  if (input.text) return {};
  return { orderBy: input.folder ? 'folder,name_natural' : 'folder,modifiedTime desc' };
}

function corpusOf(input: DriveSearchInput): Record<string, string> {
  if (input.shared_drive_id) return { corpora: 'drive', driveId: input.shared_drive_id };
  return { corpora: 'allDrives' };
}

async function listPermissions(id: string): Promise<DrivePermission[]> {
  const data = await driveRequest<{ permissions?: RawPermission[] }>(`/files/${encodeURIComponent(id)}/permissions`, {
    query: { fields: `permissions(${PERMISSION_FIELDS})` },
    what: 'that file',
  });
  return (data.permissions ?? []).map(toPermission);
}

const by = (actorId: string) => ({ by: actorId });

export const googleDriveService = {
  async status() {
    const service_account_email = await driveAccountEmail();
    return { configured: service_account_email !== '', service_account_email };
  },

  async search(rawInput: unknown) {
    const input = await validate(searchSchema, rawInput ?? {});
    const query: Record<string, string> = {
      q: await searchClauses(input),
      fields: `nextPageToken,incompleteSearch,files(${FILE_FIELDS})`,
      pageSize: String(input.page_size ?? DEFAULT_PAGE_SIZE),
      includeItemsFromAllDrives: 'true',
      ...corpusOf(input),
      ...orderOf(input),
    };
    if (input.page_token) query.pageToken = input.page_token;
    const data = await driveRequest<{ files?: RawDriveFile[]; nextPageToken?: string; incompleteSearch?: boolean }>(
      '/files',
      { query, what: input.folder ? 'that folder' : 'that search' }
    );
    const links = await reelMediaLinks();
    return {
      files: (data.files ?? []).map((raw) => toDriveFile(raw, links)),
      next_page_token: data.nextPageToken ?? '',
      incomplete: data.incompleteSearch === true,
    };
  },

  async file(ref: unknown) {
    return described(await rawFile(await idOf(ref)));
  },

  async permissions(ref: unknown) {
    return listPermissions(await idOf(ref));
  },

  async sharedDrives() {
    const data = await driveRequest<{ drives?: { id?: string; name?: string }[] }>('/drives', {
      query: { pageSize: '100', fields: 'drives(id,name)' },
      what: 'the Shared Drives list',
      allDrives: false,
    });
    return (data.drives ?? []).map((drive) => ({ id: drive.id ?? '', name: drive.name ?? '' }));
  },

  async createFolder(rawName: unknown, parentRef: unknown, actorId: string) {
    const name = await validate(itemName, rawName);
    const parent = await folderId(parentRef, 'parent');
    const raw = await driveRequest<RawDriveFile>('/files', {
      method: 'POST',
      query: fileQuery,
      body: { name, mimeType: FOLDER_MIME, parents: [parent] },
      what: 'that folder',
    });
    logs.server.info('google-drive', 'folder-create', { file_id: raw.id, parent, ...by(actorId) });
    return described(raw);
  },

  async rename(ref: unknown, rawName: unknown, actorId: string) {
    const id = await idOf(ref);
    const name = await validate(itemName, rawName);
    const file = await patchFile(id, { name });
    logs.server.info('google-drive', 'rename', { file_id: id, ...by(actorId) });
    return file;
  },

  async move(ref: unknown, toRef: unknown, actorId: string) {
    const id = await idOf(ref);
    const to = await folderId(toRef, 'to_folder');
    if (to === id) throw badInput('A folder cannot be moved into itself.');
    const current = (await rawFile(id)).parents ?? [];
    const others = current.filter((parent) => parent !== to);
    if (others.length === 0 && current.includes(to)) return described(await rawFile(id));
    const parents: Record<string, string> = { addParents: to };
    if (others.length > 0) parents.removeParents = others.join(',');
    const file = await patchFile(id, {}, parents);
    logs.server.info('google-drive', 'move', { file_id: id, to, from: others, ...by(actorId) });
    return file;
  },

  async copy(ref: unknown, rawName: unknown, toRef: unknown, actorId: string) {
    const id = await idOf(ref);
    const source = await rawFile(id);
    if (source.mimeType === FOLDER_MIME) {
      throw badInput('Google Drive cannot copy a folder. Make a new folder and copy the files into it one by one.');
    }
    const body: { name?: string; parents?: string[] } = {};
    if (rawName !== undefined && rawName !== null) body.name = await validate(itemName, rawName);
    if (toRef !== undefined && toRef !== null) body.parents = [await folderId(toRef, 'to_folder')];
    const raw = await driveRequest<RawDriveFile>(`/files/${encodeURIComponent(id)}/copy`, {
      method: 'POST',
      query: fileQuery,
      body,
      what: 'that file',
    });
    logs.server.info('google-drive', 'copy', { file_id: id, copy_id: raw.id, ...by(actorId) });
    return described(raw);
  },

  async share(rawInput: unknown, actorId: string) {
    const input: DriveShareInput = await validate(shareSchema, rawInput);
    const id = await idOf(input.file);
    const toPerson = input.type === 'USER' || input.type === 'GROUP';
    const query: Record<string, string> = { fields: PERMISSION_FIELDS };
    // Google refuses the notification flags for a domain or anyone-with-the-link share.
    if (toPerson) {
      const notify = input.notify !== false;
      query.sendNotificationEmail = String(notify);
      if (notify && input.message) query.emailMessage = input.message;
    }
    const body = {
      type: input.type.toLowerCase(),
      role: input.role.toLowerCase(),
      ...(toPerson ? { emailAddress: input.email } : {}),
      ...(input.type === 'DOMAIN' ? { domain: input.domain } : {}),
    };
    const raw = await driveRequest<RawPermission>(`/files/${encodeURIComponent(id)}/permissions`, {
      method: 'POST',
      query,
      body,
      what: 'that file',
    });
    logs.server.info('google-drive', 'share', { file_id: id, type: input.type, role: input.role, ...by(actorId) });
    return toPermission(raw);
  },

  async removePermission(ref: unknown, permissionId: unknown, actorId: string) {
    const id = await idOf(ref);
    const wanted = typeof permissionId === 'string' ? permissionId.trim() : '';
    const found = (await listPermissions(id)).find((permission) => permission.id === wanted);
    if (!found) throw badInput('permission_id: that file has no such permission. Read its permissions first.');
    if (found.role === 'OWNER') throw badInput("The owner's access cannot be removed.");
    await driveDelete(`/files/${encodeURIComponent(id)}/permissions/${encodeURIComponent(wanted)}`, 'that file');
    logs.server.info('google-drive', 'unshare', { file_id: id, type: found.type, role: found.role, ...by(actorId) });
    return true;
  },

  async setTrashed(ref: unknown, trashed: boolean, actorId: string) {
    const id = await idOf(ref);
    const file = await patchFile(id, { trashed });
    logs.server.info('google-drive', trashed ? 'trash' : 'restore', { file_id: id, ...by(actorId) });
    return file;
  },
};
