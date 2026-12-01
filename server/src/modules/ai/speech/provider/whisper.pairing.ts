import { createHash, randomBytes } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { speechSettingsService } from '../settings/speechSettings.service';
import { callWhisperWith, WhisperRefusal } from './whisper.client';
import { whisperConfig, whisperMissing, type WhisperConfig } from './whisper.config';

/**
 * Keeping the container and the Tech portal in step: the first entry, the
 * internal key, and the engine settings.
 */

const KEY_BYTES = 32;
export const newInternalKey = (): string => randomBytes(KEY_BYTES).toString('base64url');

const ENTRY_NAME = 'Duncit Speech Intelligence';

/**
 * The first Whisper entry, with a key made here and nobody's to type. On in
 * staging and off in production: production is switched on by a person, after
 * staging was checked. Only where the deploy put the container, and only once.
 */
export async function ensureWhisperEntry(): Promise<boolean> {
  const address = (process.env.WHISPER_INTERNAL_URL ?? '').trim();
  if (!address || (await EnvEntryModel.exists({ category: 'WHISPER' }))) return false;
  await EnvEntryModel.create({
    name: ENTRY_NAME,
    category: 'WHISPER',
    description: 'The self-hosted speech-to-text service on this server.',
    is_default: true,
    is_active: true,
    config: { enabled: process.env.APP_ENV === 'staging', base_url: address, model: 'turbo', device: 'cpu', compute_type: 'int8', internal_api_key: newInternalKey() },
  });
  return true;
}

const rotateOn = (config: Pick<WhisperConfig, 'baseUrl' | 'apiKey'>, key: string) => callWhisperWith(config, '/v1/keys/rotate', { method: 'POST', json: { key } });

/** Give the container the portal's key, vouching with the one the deploy left for both. */
async function pair(config: WhisperConfig): Promise<void> {
  const bootstrap = (process.env.WHISPER_BOOTSTRAP_KEY ?? '').trim();
  if (!bootstrap || bootstrap === config.apiKey) return;
  await rotateOn({ baseUrl: config.baseUrl, apiKey: bootstrap }, config.apiKey);
  logs.server.info('speech', 'paired', { address: config.baseUrl });
}

async function isKeyKnown(config: WhisperConfig): Promise<boolean> {
  try {
    await callWhisperWith(config, '/v1/info');
    return true;
  } catch (error) {
    if (error instanceof WhisperRefusal && error.whisperCode === 'UNAUTHORIZED') return false;
    throw error;
  }
}

let pushed = '';

/** What the container should run with: the environment entry's values and the tuning from Settings. */
async function engineSettings(config: WhisperConfig): Promise<Record<string, string | number | boolean>> {
  const { engine } = await speechSettingsService.get();
  return { ...config.engine, ...engine };
}

/** Pair if needed, then push the settings when they differ from the last push. Returns whether anything was sent. */
export async function syncWhisper(): Promise<boolean> {
  await ensureWhisperEntry();
  const config = await whisperConfig();
  if (whisperMissing(config)) return false;
  if (!(await isKeyKnown(config))) await pair(config);
  const settings = await engineSettings(config);
  const info = await callWhisperWith<{ config: Record<string, unknown> }>(config, '/v1/info');
  const differs = Object.entries(settings).some(([key, value]) => info.config[key] !== value);
  const fingerprint = createHash('sha256').update(JSON.stringify(settings)).digest('hex');
  if (!differs) {
    pushed = fingerprint;
    return false;
  }
  await callWhisperWith(config, '/v1/config', { method: 'PUT', json: settings });
  if (pushed !== fingerprint) logs.server.info('speech', 'configured', { model: String(settings.model), device: String(settings.device) });
  pushed = fingerprint;
  return true;
}

/**
 * Replace the internal key with a new random one. The container is told first
 * and keeps the old one for a few minutes, so work in flight is not refused.
 */
export async function rotateWhisperKey(): Promise<Date> {
  const entry = await EnvEntryModel.findOne({ category: 'WHISPER', is_active: true, is_default: true });
  if (!entry) throw new GraphQLError('Add a Whisper entry in Tech › Environment Variables first.', { extensions: { code: 'CONFIG_ERROR' } });
  const config = await whisperConfig();
  const key = newInternalKey();
  if (!(await isKeyKnown(config))) await pair(config);
  await rotateOn(config, key);
  entry.set('config', { ...(entry.config as Record<string, unknown>), internal_api_key: key });
  entry.markModified('config');
  try {
    await entry.save();
  } catch (error) {
    // The portal still holds the old key: put the container back on it.
    await rotateOn({ baseUrl: config.baseUrl, apiKey: key }, config.apiKey).catch(() => undefined);
    throw error;
  }
  return new Date();
}
