import type { IncomingHttpHeaders } from 'node:http';
import type { GraphQLContext } from '@context';
import type { MediaFileSource } from './uploadedFile.model';

/**
 * Who uploaded a file, on which surface, and from where ("kaha") — the
 * attribution every `media_files` record and event carries.
 *
 * The origin is the host the request came from (admin.duncit.com), read from
 * the browser's Origin, else its Referer; a native app sends neither, so a
 * MOBILE upload with no host reads "MOBILE app". An MCP tool call runs through
 * `executeAsUser` with the `mcp-tools` rate-limit label (mcp execute/pipeline.ts):
 * it is the MCP surface whatever HTTP request it rides on.
 */

/** The rate-limit label every MCP / Ask Duncit operation carries. */
export const MCP_CLIENT_APP = 'mcp-tools';

export const MOBILE_ORIGIN = 'MOBILE app';
export const MCP_ORIGIN = 'mcp';

export interface UploadRecordMeta {
  userId?: string | null;
  /** PORTALS | MOBILE | MWEB | MCP | SYSTEM | '' */
  surface?: string;
  origin?: string;
  source?: MediaFileSource;
  /** True for a file copied in from a link — its first event reads IMPORTED. */
  imported?: boolean;
  /** The type the file was sent as, when the caller knows better than its name. */
  mimeType?: string;
}

type HeaderBag = IncomingHttpHeaders | undefined;

function header(headers: HeaderBag, name: string): string {
  const raw = headers?.[name];
  const first = Array.isArray(raw) ? raw[0] : raw;
  return typeof first === 'string' ? first.trim() : '';
}

function hostOf(value: string): string {
  if (!value) return '';
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** The surface the client declared (`x-duncit-surface`) in the Upload Settings vocabulary. */
function declaredSurface(headers: HeaderBag): string {
  const declared = header(headers, 'x-duncit-surface').toUpperCase();
  if (declared === 'NATIVE') return 'MOBILE';
  if (declared === 'MWEB') return 'MWEB';
  if (declared === 'PORTAL' || declared === 'ADMIN_PORTAL') return 'PORTALS';
  return '';
}

/** One of the recorded surfaces, upper-case; '' for anything else. */
export function normalizeRecordSurface(surface: string | null | undefined): string {
  const value = (surface ?? '').trim().toUpperCase();
  return ['PORTALS', 'MOBILE', 'MWEB', 'MCP', 'SYSTEM'].includes(value) ? value : '';
}

/** The host a request came from, or "MOBILE app" for a native upload with none. */
export function originFromHeaders(headers: HeaderBag, surface = ''): string {
  const host = hostOf(header(headers, 'origin')) || hostOf(header(headers, 'referer'));
  if (host) return host;
  return surface === 'MOBILE' || declaredSurface(headers) === 'MOBILE' ? MOBILE_ORIGIN : '';
}

/** Whether this operation is an MCP tool call (Claude, ChatGPT, Ask Duncit). */
export const isMcpContext = (ctx: Pick<GraphQLContext, 'client'>): boolean => ctx.client?.app === MCP_CLIENT_APP;

/** The attribution for an upload made through a GraphQL operation. */
export function uploadMetaFromContext(
  ctx: Pick<GraphQLContext, 'client' | 'req' | 'user'>,
  surface?: string | null,
  source: MediaFileSource = 'UPLOAD'
): UploadRecordMeta {
  const userId = ctx.user?.id ?? null;
  if (isMcpContext(ctx)) return { userId, surface: 'MCP', origin: MCP_ORIGIN, source: 'MCP' };
  const headers = ctx.req?.headers;
  const recorded = normalizeRecordSurface(surface) || declaredSurface(headers);
  return { userId, surface: recorded, origin: originFromHeaders(headers, recorded), source };
}
