import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { ASK_DUNCIT_TRANSCRIBE_PATH, aiLimitFromCode } from '@duncit/utils';
import { APP_HEADER, SURFACE_HEADER, nativePlatformHeaders } from '@duncit/user-core';

import { config } from '@/constants/config';
import { getAuthToken } from '@/services/auth-token';
import { raiseAiLimit } from '@/stores/ai-limit.store';

/** Ask Duncit's voice endpoints on native: the same two mWeb calls. */

export async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAuthToken();
  // Names this app like every GraphQL call does, so the AI it uses is counted as native's.
  const surface = {
    [SURFACE_HEADER]: 'NATIVE',
    [APP_HEADER]: 'native',
    ...nativePlatformHeaders(Platform.OS),
  };
  return token ? { ...surface, Authorization: `Bearer ${token}` } : surface;
}

/** A refused voice call: raises the AI limit dialog when that is why, and throws either way. */
export async function refused(what: string, res: Response): Promise<never> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  raiseAiLimit(aiLimitFromCode(body.error));
  throw new Error(`${what} ${res.status}`);
}

/**
 * Read a recorded clip on the server: the words, or null when nothing usable
 * came back. A refused or failed call is thrown, so a live dictation can keep
 * its own words instead.
 */
export async function transcribeClip(
  query: string,
  uri: string,
  mime: string,
): Promise<string | null> {
  const audio = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const res = await fetch(`${config.apiUrl}${ASK_DUNCIT_TRANSCRIBE_PATH}${query}`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio_base64: audio, mime }),
  });
  if (!res.ok) return refused('transcribe', res);
  const body = (await res.json()) as { text?: string };
  return body.text?.trim() || null;
}
