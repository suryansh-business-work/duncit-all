import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { logs } from '@observability/log';
import { speechIntegrations } from '../integration/speech.integrations';
import { assertLanguage, assertModel } from '../job/speech.jobs';
import { removeSpooled, spoolMedia } from '../media/speech.media';
import { callWhisper, sendFile, type WhisperBenchmark, type WhisperInfo, type WhisperMetrics, type WhisperModelRow } from '../provider/whisper.client';
import { whisperConfig, whisperMissing, type WhisperConfig } from '../provider/whisper.config';
import { rotateWhisperKey, syncWhisper } from '../provider/whisper.pairing';
import { effectiveIntegration, speechSettingsService } from '../settings/speechSettings.service';
import { SPEECH_ADMIN_ROLES, SPEECH_USAGE_ROLES, type WhisperModelName } from '../speech.constants';
import { SpeechFailure } from '../speech.types';

/** Running the engine: its health, its models and the service's settings. Only the people who run it. */

const BENCHMARK_MS = 15 * 60_000;

/** A failure of the container as the API's own error, with the sentence a person can act on. */
function asGraphQL(error: unknown): never {
  if (error instanceof SpeechFailure) throw new GraphQLError(error.message, { extensions: { code: error.code === 'PROVIDER_REJECTED' ? 'BAD_USER_INPUT' : 'BAD_GATEWAY' } });
  throw error;
}

const NOTHING = { version: '', not_ready_reason: '', active_model: '', loaded_model: null, diarization: 'NOT_INSTALLED', queue_length: 0, running: 0, deferred: '', uptime_seconds: 0 };

function describe(config: WhisperConfig) {
  return {
    enabled: config.enabled,
    address: config.baseUrl,
    using_bootstrap_key: config.usingBootstrapKey,
    device: String(config.engine.device),
    compute_type: String(config.engine.compute_type),
    cpu_threads: typeof config.engine.cpu_threads === 'number' ? config.engine.cpu_threads : null,
  };
}

async function health() {
  const config = await whisperConfig();
  const missing = whisperMissing(config);
  if (missing) return { ...NOTHING, ...describe(config), problem: missing, message: '' };
  try {
    const info = await callWhisper<WhisperInfo>('/v1/info');
    return {
      ...describe(config),
      problem: info.ready ? '' : 'NOT_READY',
      message: '',
      version: info.version,
      not_ready_reason: info.reason,
      active_model: info.active_model,
      loaded_model: info.loaded_model,
      diarization: info.diarization,
      queue_length: info.queue_length,
      running: info.running,
      deferred: info.deferred,
      uptime_seconds: info.uptime_seconds,
    };
  } catch (error) {
    return { ...NOTHING, ...describe(config), problem: 'UNREACHABLE', message: error instanceof Error ? error.message : '' };
  }
}

function metricsPub(raw: WhisperMetrics) {
  const { resources, totals, gpus, events, ...rest } = raw;
  return {
    ...resources,
    ...rest,
    gpus,
    completed: totals.completed,
    failed: totals.failed,
    cancelled: totals.cancelled,
    audio_minutes: Math.round((totals.audio_ms / 60_000) * 10) / 10,
    events: events.map((event) => ({ at: new Date(event.at * 1000).toISOString(), reason: event.reason })),
  };
}

async function settingsPub() {
  const [{ value, revision }, config] = await Promise.all([speechSettingsService.getWithRevision(), whisperConfig()]);
  return {
    ...value,
    revision,
    integrations: speechIntegrations().map(({ key, portal, label, description, default_enabled, legacy_provider, ephemeral, read_roles }) => ({
      key,
      portal,
      label,
      description,
      default_enabled,
      legacy_provider,
      ephemeral,
      read_roles,
      ...effectiveIntegration(value, key),
    })),
    external_fallback_enabled: config.externalFallback,
    fallback_provider: config.fallbackProvider,
    max_file_mb: Math.round(config.maxFileBytes / (1024 * 1024)),
    max_duration_minutes: Number(config.engine.max_duration_minutes),
    max_queue: config.maxQueue,
    max_retries: config.maxRetries,
    default_language: config.defaultLanguage,
  };
}

const admin = (ctx: GraphQLContext) => requireRole(ctx, SPEECH_ADMIN_ROLES);

/** The portal's entry names the model, so a switch is written there and not only told to the container. */
async function saveModel(name: WhisperModelName | string): Promise<void> {
  await EnvEntryModel.updateOne({ category: 'WHISPER', is_active: true, is_default: true }, { $set: { 'config.model': name } });
}

async function benchmark(name: string, fileId: string, language: string | null | undefined): Promise<WhisperBenchmark> {
  const config = await whisperConfig();
  const media = await spoolMedia({ kind: 'UPLOAD', value: fileId }, config.maxFileBytes);
  try {
    return await sendFile<WhisperBenchmark>(`/v1/models/${name}/benchmark`, media.path, media.sizeBytes, { language: assertLanguage(language || 'hi'), word_timestamps: false }, BENCHMARK_MS);
  } finally {
    await removeSpooled(media.path);
  }
}

export const whisperResolvers = {
  Query: {
    whisperHealth: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, SPEECH_USAGE_ROLES);
      return health();
    },
    whisperMetrics: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return metricsPub(await callWhisper<WhisperMetrics>('/v1/metrics').catch(asGraphQL));
    },
    whisperModels: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return callWhisper<WhisperModelRow[]>('/v1/models').catch(asGraphQL);
    },
    speechSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      return settingsPub();
    },
  },
  Mutation: {
    whisperTestConnection: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      admin(ctx);
      const startedAt = Date.now();
      try {
        const info = await callWhisper<WhisperInfo>('/v1/info');
        const message = info.ready ? `Connected. ${info.active_model} is active.` : `Connected, but not ready: ${info.reason}.`;
        return { ok: info.ready, message, latency_ms: Date.now() - startedAt };
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : 'The speech service could not be reached.', latency_ms: null };
      }
    },
    downloadWhisperModel: async (_p: unknown, args: { name: string }, ctx: GraphQLContext) => {
      admin(ctx);
      const { started } = await callWhisper<{ started: boolean }>(`/v1/models/${assertModel(args.name)}/download`, { method: 'POST' }).catch(asGraphQL);
      return started;
    },
    activateWhisperModel: async (_p: unknown, args: { name: string }, ctx: GraphQLContext) => {
      const user = admin(ctx);
      const name = assertModel(args.name);
      await callWhisper(`/v1/models/${name}/activate`, { method: 'POST' }).catch(asGraphQL);
      await saveModel(name);
      logs.server.info('speech', 'activate', { model: name, user_id: user.id });
      return true;
    },
    removeWhisperModel: async (_p: unknown, args: { name: string }, ctx: GraphQLContext) => {
      const user = admin(ctx);
      const name = assertModel(args.name);
      await callWhisper(`/v1/models/${name}`, { method: 'DELETE' }).catch(asGraphQL);
      logs.server.info('speech', 'removeModel', { model: name, user_id: user.id });
      return true;
    },
    benchmarkWhisperModel: (_p: unknown, args: { name: string; file_id: string; language?: string | null }, ctx: GraphQLContext) => {
      admin(ctx);
      return benchmark(assertModel(args.name), args.file_id, args.language).catch(asGraphQL);
    },
    rotateWhisperKey: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = admin(ctx);
      await rotateWhisperKey().catch(asGraphQL);
      logs.server.info('speech', 'rotateKey', { user_id: user.id });
      return true;
    },
    updateSpeechSettings: async (_p: unknown, args: { input: unknown; revision: number }, ctx: GraphQLContext) => {
      const user = admin(ctx);
      await speechSettingsService.update(args.input, args.revision, user.id);
      // The container hears of it now when it can; the minute sweep tells it otherwise.
      await syncWhisper().catch((error: unknown) => logs.server.warn('speech', 'sync', { error }));
      return settingsPub();
    },
    updateSpeechIntegration: async (_p: unknown, args: { key: string; input: unknown; revision: number }, ctx: GraphQLContext) => {
      const user = admin(ctx);
      await speechSettingsService.updateIntegration(args.key, args.input, args.revision, user.id);
      return settingsPub();
    },
  },
};
