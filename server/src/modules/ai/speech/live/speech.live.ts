import { assertLanguage } from '../job/speech.jobs';
import { callWhisper } from '../provider/whisper.client';
import { speechSettingsService } from '../settings/speechSettings.service';
import type { WhisperModelName } from '../speech.constants';

/**
 * Live testing of one downloaded model: a few seconds of somebody speaking in,
 * what the model heard out. Nothing is kept on either side, and no paid provider
 * is ever asked: it is the model being tested, not the feature.
 */

/** 30 seconds of 16 kHz 16-bit mono, the most the container takes at once. */
export const LIVE_MAX_BYTES = 30 * 16_000 * 2;
/** Long enough for the largest model to be loaded from disk and read one piece. */
const LIVE_MS = 120_000;

export interface LivePiece {
  model: string;
  language: string;
  language_probability: number;
  audio_ms: number;
  load_ms: number;
  run_ms: number;
  segments: { start_ms: number; end_ms: number; text: string; confidence: number }[];
}

export async function hearLive(model: WhisperModelName, audio: Buffer, language: string): Promise<LivePiece> {
  const settings = await speechSettingsService.get();
  const options = {
    language: assertLanguage(language),
    word_timestamps: false,
    prompt: settings.vocabulary,
    candidate_languages: settings.candidate_languages,
  };
  return callWhisper<LivePiece>(`/v1/models/${model}/live`, {
    method: 'POST',
    body: new Uint8Array(audio),
    headers: {
      'content-type': 'application/octet-stream',
      'x-speech-options': Buffer.from(JSON.stringify(options)).toString('base64'),
    },
    timeoutMs: LIVE_MS,
  });
}
