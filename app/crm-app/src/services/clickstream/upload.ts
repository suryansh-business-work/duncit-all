import type { ReplayChunk } from '@duncit/user-core';

import { appVersion } from '@/services/feedback';
import { clientHeaders } from '@/services/graphql.client';
import { activeApiUrl } from '@/stores/workspace.store';
import { CLICKSTREAM_PLATFORM } from './gate';

/**
 * The clickstream's two REST doors (POST /clickstream/replay and
 * /clickstream/recording) on the server this app talks to, with the same
 * token, device id and consent headers as every GraphQL call. The server
 * always answers what happened; a failure here never reaches the person.
 */

export interface RecordingAnswer {
  stored: boolean;
  /** The app stops recording when this is true. */
  stop: boolean;
  reason: string | null;
}

async function post<T>(path: string, body: object): Promise<T | null> {
  const apiUrl = await activeApiUrl();
  const headers = await clientHeaders();
  const response = await fetch(`${apiUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!response.ok) return null;
  return (await response.json()) as T;
}

/** One UI-state replay chunk; its events travel as JSON text. */
export async function uploadReplayChunk(
  chunk: ReplayChunk,
): Promise<{ stored: boolean; reason: string | null }> {
  const answer = await post<{ stored: boolean; reason: string | null }>('/clickstream/replay', {
    session_id: chunk.session_id,
    seq: chunk.seq,
    kind: chunk.kind,
    platform: CLICKSTREAM_PLATFORM,
    app_version: appVersion(),
    screen: chunk.screen,
    started_at: chunk.started_at,
    ended_at: chunk.ended_at,
    event_count: chunk.event_count,
    data: JSON.stringify(chunk.events),
  });
  return answer ?? { stored: false, reason: 'NETWORK' };
}

export interface RecordingBatch {
  recording_key: string;
  session_id: string;
  screen: string;
  seq: number;
  fps: number;
  width: number;
  height: number;
  started_at: string;
  final: boolean;
  frames: { t_ms: number; data_b64: string }[];
}

/** One batch of screen-recording frames; null when it did not get through. */
export function uploadRecordingBatch(batch: RecordingBatch): Promise<RecordingAnswer | null> {
  return post<RecordingAnswer>('/clickstream/recording', {
    ...batch,
    platform: CLICKSTREAM_PLATFORM,
    app_version: appVersion(),
    trigger: 'SAMPLED',
  });
}
