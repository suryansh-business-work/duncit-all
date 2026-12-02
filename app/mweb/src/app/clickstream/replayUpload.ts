import type { ReplayChunk } from '@duncit/user-core';
import { clientHeaders } from '../../apollo';
import { urlConfigs } from '../../config/url-configs';

/**
 * Uploads one session-replay chunk to the server (POST /clickstream/replay),
 * gzipped on the device when the browser can (CompressionStream), with the same
 * identity, device and consent headers as every GraphQL call. The server
 * answers what happened — `stored`, or the reason it refused — and never
 * throws at the visitor: a failure here is the replay buffer's to retry.
 */

/** The text gzipped and base64'd, or null where the browser cannot — the chunk then goes as plain JSON. */
export async function gzipBase64(text: string): Promise<string | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    return btoa(binary);
  } catch {
    return null;
  }
}

export async function uploadReplayChunk(chunk: ReplayChunk): Promise<{ stored: boolean; reason: string | null }> {
  const json = JSON.stringify(chunk.events);
  const gzipped = await gzipBase64(json);
  const body = {
    session_id: chunk.session_id,
    seq: chunk.seq,
    kind: chunk.kind,
    platform: 'mweb',
    app_version: __APP_VERSION__,
    screen: chunk.screen,
    started_at: chunk.started_at,
    ended_at: chunk.ended_at,
    event_count: chunk.event_count,
    ...(gzipped ? { data_gzip_b64: gzipped } : { data: json }),
  };
  const response = await fetch(`${urlConfigs.apiBaseUrl}/clickstream/replay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...clientHeaders() },
    body: JSON.stringify(body),
    keepalive: false,
  });
  if (!response.ok) return { stored: false, reason: response.status === 400 ? 'INVALID' : 'NETWORK' };
  return (await response.json()) as { stored: boolean; reason: string | null };
}
