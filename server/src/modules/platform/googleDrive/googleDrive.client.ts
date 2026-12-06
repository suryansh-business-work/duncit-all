import { GraphQLError } from 'graphql';
import { driveAccessAdvice, driveIdentity, driveToken, parseDriveFolderId } from '@modules/ai/reel/reel.drive';

/**
 * Google Drive with write access, for the Drive manager (search, rename, move,
 * copy, share, trash, upload). It signs in as the SAME identity Reel Studio
 * reads footage with (driveToken): the default connected Google account when
 * there is one, else the service account with the full Drive scope. So a
 * folder this manager can see is a folder a reel can use.
 *
 * Google decides every access either way. A connected account reaches what
 * that person can open; the service account only what is shared with it, and
 * it owns no storage, which is why Google refuses a copy or upload it would
 * own outside a Shared Drive. `refusal` says so in plain words.
 */

export const API = 'https://www.googleapis.com/drive/v3';
export const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
export const DRIVE_MANAGE_SCOPE = 'https://www.googleapis.com/auth/drive';
const TIMEOUT_MS = 30_000;

export const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const driveError = (message: string) => new GraphQLError(message, { extensions: { code: 'DRIVE_ERROR' } });
export const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

interface GoogleErrorBody {
  error?: { message?: string; errors?: { reason?: string }[] };
}

/** What Drive said when it refused, in words an operator can act on. */
export async function refusal(res: Response, what: string): Promise<GraphQLError> {
  const data = (await res.json().catch(() => ({}))) as GoogleErrorBody;
  const reason = data.error?.message ?? 'no reason given';
  const reasons = (data.error?.errors ?? []).map((item) => item.reason);
  if (reasons.includes('storageQuotaExceeded')) {
    const { source, email } = await driveIdentity();
    const fix =
      source === 'OAUTH'
        ? `The Google Drive storage of ${email} is full. Free some space or put the file in a Shared Drive.`
        : 'A service account owns no storage outside a Shared Drive. Put it in a Shared Drive it is a member of (Content manager), or connect a Google Workspace account in Marketing › Google Drive › Accounts.';
    return driveError(`Google Drive has no room for a new file. ${fix} Google said: ${reason}`);
  }
  if (res.status === 404 || res.status === 403) {
    return driveError(`Google Drive cannot do that with ${what}. ${await driveAccessAdvice('edit')} Google said: ${reason}`);
  }
  return driveError(`Google Drive refused the request (HTTP ${res.status}): ${reason}`);
}

export interface DriveRequest {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  query?: Record<string, string>;
  body?: unknown;
  /** "that file", "that folder" — what the refusal names. */
  what: string;
  /** Files and permissions take Shared Drive flags; the drives list does not. */
  allDrives?: boolean;
}

async function send(path: string, request: DriveRequest): Promise<Response> {
  const query = new URLSearchParams(request.query);
  if (request.allDrives !== false) query.set('supportsAllDrives', 'true');
  const headers: Record<string, string> = { Authorization: `Bearer ${await driveToken(DRIVE_MANAGE_SCOPE)}` };
  let body: string | undefined;
  if (request.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(request.body);
  }
  const res = await fetch(`${API}${path}?${query}`, {
    method: request.method ?? 'GET',
    headers,
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw await refusal(res, request.what);
  return res;
}

/** A Drive call that answers with JSON. T is the shape of Google's own answer. */
export async function driveRequest<T>(path: string, request: DriveRequest): Promise<T> {
  const res = await send(path, request);
  return (await res.json()) as T;
}

/** A Drive call that answers with nothing (a delete). */
export async function driveDelete(path: string, what: string): Promise<void> {
  await send(path, { method: 'DELETE', what });
}

/**
 * The file or folder id inside whatever was pasted: a folder link, a file or
 * Docs link (`/d/<id>`), an `?id=` link, or the bare id. Null when it is none.
 */
export function parseDriveItemId(input: string): string | null {
  const direct = parseDriveFolderId(input);
  if (direct) return direct;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)google\.com$/i.test(url.hostname)) return null;
  return /\/d\/([\w-]{10,})/.exec(url.pathname)?.[1] ?? null;
}
