/**
 * Just enough RTSP (RFC 2326) to check a stream: OPTIONS, then DESCRIBE, with
 * Basic or Digest sign-in. Pure text in and out; the TCP socket lives in
 * lanSockets.ts. A username or password only ever goes into an Authorization
 * header on the venue's own network — never into a URL, a log or the server.
 */

export interface RtspTarget {
  host: string;
  port: number;
  path: string;
}

/** The stream's address, without any sign-in in it. */
export function rtspUrlOf(target: RtspTarget): string {
  const path = target.path.startsWith('/') ? target.path : `/${target.path}`;
  return `rtsp://${target.host}:${target.port}${path}`;
}

export function rtspRequest(
  method: 'OPTIONS' | 'DESCRIBE',
  url: string,
  cseq: number,
  authorization: string | null,
): string {
  const lines = [`${method} ${url} RTSP/1.0`, `CSeq: ${cseq}`, 'User-Agent: VenueStudio'];
  if (method === 'DESCRIBE') lines.push('Accept: application/sdp');
  if (authorization) lines.push(`Authorization: ${authorization}`);
  return `${lines.join('\r\n')}\r\n\r\n`;
}

export interface RtspResponse {
  status: number;
  /** Header names in lower case. */
  headers: Record<string, string>;
}

const HEADER_END = '\r\n\r\n';

/** The status and headers of one response; status 0 when the text is not RTSP. */
export function parseRtspResponse(text: string): RtspResponse {
  const end = text.indexOf(HEADER_END);
  const block = end < 0 ? text : text.slice(0, end);
  const firstBreak = block.indexOf('\r\n');
  const statusLine = firstBreak < 0 ? block : block.slice(0, firstBreak);
  const headerLines = firstBreak < 0 ? [] : block.slice(firstBreak + 2).split('\r\n');
  const status = statusLine.startsWith('RTSP/') ? Number(statusLine.split(' ')[1]) || 0 : 0;
  const headers: Record<string, string> = {};
  for (const line of headerLines) {
    const colon = line.indexOf(':');
    if (colon > 0)
      headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }
  return { status, headers };
}

/**
 * The first whole response at the start of what the socket received (headers,
 * plus the body its Content-Length announces), and what came after it; null
 * while it is still arriving.
 */
export function takeResponse(received: string): { response: string; rest: string } | null {
  const end = received.indexOf(HEADER_END);
  if (end < 0) return null;
  const headerText = received.slice(0, end);
  const length = Number(parseRtspResponse(received).headers['content-length'] ?? 0) || 0;
  const total = end + HEADER_END.length + length;
  if (received.length < total) return null;
  return { response: headerText, rest: received.slice(total) };
}

/** A Digest challenge's parameters (realm, nonce, qop, opaque, algorithm). */
export function parseChallenge(header: string): { scheme: string; params: Record<string, string> } {
  const space = header.indexOf(' ');
  const scheme = (space < 0 ? header : header.slice(0, space)).toLowerCase();
  const params: Record<string, string> = {};
  for (const part of (space < 0 ? '' : header.slice(space + 1)).split(',')) {
    const pair = part.trim();
    const eq = pair.indexOf('=');
    // A parameter needs a name: `=value` and bare words are skipped.
    if (eq > 0)
      params[pair.slice(0, eq).toLowerCase()] = pair
        .slice(eq + 1)
        .split('"')
        .join('');
  }
  return { scheme, params };
}

export interface CameraCredentials {
  username: string;
  password: string;
}

/** MD5 as lower-case hex (expo-crypto on the phone). */
export type Md5 = (text: string) => Promise<string>;
/** Base64 of a UTF-8 string. */
export type Base64 = (text: string) => string;

/**
 * The Authorization header answering a 401's WWW-Authenticate, or null for a
 * scheme this check does not speak. Digest follows RFC 2617 (with or without
 * qop=auth), as IP cameras use it.
 */
export async function authorizationFor(
  challenge: string,
  credentials: CameraCredentials,
  request: { method: string; url: string },
  crypto: { md5: Md5; base64: Base64; cnonce: string },
): Promise<string | null> {
  const { scheme, params } = parseChallenge(challenge);
  if (scheme === 'basic') {
    const token = crypto.base64(`${credentials.username}:${credentials.password}`);
    return `Basic ${token}`;
  }
  if (scheme !== 'digest' || !params.realm || !params.nonce) return null;
  const ha1 = await crypto.md5(`${credentials.username}:${params.realm}:${credentials.password}`);
  const ha2 = await crypto.md5(`${request.method}:${request.url}`);
  const withQop = (params.qop ?? '').split(',').some((value) => value.trim() === 'auth');
  const nc = '00000001';
  const response = await crypto.md5(
    withQop
      ? `${ha1}:${params.nonce}:${nc}:${crypto.cnonce}:auth:${ha2}`
      : `${ha1}:${params.nonce}:${ha2}`,
  );
  const fields = [
    `username="${credentials.username}"`,
    `realm="${params.realm}"`,
    `nonce="${params.nonce}"`,
    `uri="${request.url}"`,
    `response="${response}"`,
  ];
  if (withQop) fields.push('qop=auth', `nc=${nc}`, `cnonce="${crypto.cnonce}"`);
  if (params.opaque) fields.push(`opaque="${params.opaque}"`);
  return `Digest ${fields.join(', ')}`;
}
