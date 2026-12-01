import { GraphQLError } from 'graphql';
import { isObjectIdOrHexString } from 'mongoose';
import type { AuthUser, GraphQLContext } from '@context';
import { hasRole, requireAuth, requireRole, UPLOADS_MANAGER } from '@middleware/rbac';
import { MediaFileModel, type IMediaFile } from '@modules/platform/uploadedFile/uploadedFile.model';
import { uploadMetaFromContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { uploadSessionService } from '@modules/platform/uploadedFile/uploadSession.service';
import { effectiveVisibility } from '@modules/platform/upload/mediaStore';
import { isPrivateUploadFolder } from '@modules/platform/upload/uploadFolder';
import { inSequence } from '@utils/in-sequence';
import type { TableQueryInput } from '@utils/table-query';
import { analyzeTranscript, analysisOf, reviewAnalysis } from '../analysis/speech.analysis';
import { speechIntegration, speechIntegrations } from '../integration/speech.integrations';
import { cancelTranscription, enqueueTranscription, latestJobFor, retryTranscription } from '../job/speech.jobs';
import { viewOf } from '../job/speech.run';
import type { LeanSpeechJob } from '../job/transcriptionJob.model';
import { canTranscribe, PROVIDERS } from '../provider/provider.registry';
import { whisperConfig } from '../provider/whisper.config';
import { effectiveIntegration, speechSettingsService } from '../settings/speechSettings.service';
import { SPEECH_ADMIN_ROLES, SPEECH_LIMITS, SPEECH_PROVIDERS, SPEECH_USAGE_ROLES, STUDIO_FOLDER, type ExportFormat, type SpeechTask } from '../speech.constants';
import { BATCH_LIMIT, jobsPub, speechJobsTable, speechUsage } from '../speech.dashboard';
import { analysisPub, resultPub, transcriptPub } from '../speech.pub';
import { deleteTranscript, editTranscript, exportedTranscript, readableJob, readableTranscript, canReadJob } from '../transcript/transcript.service';
import { STUDIO } from '../integration/studio.integration';

/** Who may hand a file to the service: the people who run it, and the consoles whose files it reads. */
const TRANSCRIBE_ROLES = [...SPEECH_USAGE_ROLES, UPLOADS_MANAGER];

/** Acting on a transcript is for the consoles that work with them; each transcript's own rule comes on top. */
const worker = (ctx: GraphQLContext): AuthUser => requireRole(ctx, [...TRANSCRIBE_ROLES, ...speechIntegrations().flatMap((integration) => integration.read_roles)]);

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const notFound = (message: string) => new GraphQLError(message, { extensions: { code: 'NOT_FOUND' } });

interface FileInput {
  file_id: string;
  language?: string | null;
  model?: string | null;
  task?: SpeechTask | null;
  diarize?: boolean | null;
  analyze?: boolean | null;
  force?: boolean | null;
}

/** An upload this person may have read out: their own, or one anybody with its link can open. */
async function readableFile(user: AuthUser, id: string): Promise<IMediaFile> {
  const file = isObjectIdOrHexString(id) ? await MediaFileModel.findOne({ _id: id, status: 'ACTIVE' }).lean<IMediaFile>() : null;
  const own = file?.uploaded_by_id === user.id || hasRole(user, ['SUPER_ADMIN']);
  const open = file && effectiveVisibility(file.folder, file.visibility) === 'PUBLIC';
  if (!file || isPrivateUploadFolder(file.folder) || (!own && !open)) throw notFound('That file does not exist, or it is private to somebody else.');
  return file;
}

async function startJob(user: AuthUser, input: FileInput, kinds: readonly string[]): Promise<LeanSpeechJob> {
  const file = await readableFile(user, input.file_id);
  if (!kinds.includes(file.kind)) throw badInput(`That file is not ${kinds.map((kind) => kind.toLowerCase()).join(' or ')}.`);
  return enqueueTranscription({
    integration: STUDIO,
    source_id: input.file_id,
    media: { kind: 'UPLOAD', value: input.file_id },
    requested_by: user.id,
    file_name: file.file_name,
    mime_type: file.mime_type,
    priority: 'HIGH',
    force: input.force ?? false,
    options: {
      ...(input.language ? { language: input.language } : {}),
      ...(input.model ? { model: input.model } : {}),
      ...(input.task ? { task: input.task } : {}),
      ...(typeof input.diarize === 'boolean' ? { diarize: input.diarize } : {}),
      ...(typeof input.analyze === 'boolean' ? { analyze: input.analyze } : {}),
    },
  });
}

const one = async (job: LeanSpeechJob) => (await jobsPub([job]))[0];

/** Stop or repeat: the person who asked, or whoever runs the service. */
async function actOn(user: AuthUser, jobId: string, act: (id: string) => Promise<LeanSpeechJob>) {
  if (!hasRole(user, SPEECH_ADMIN_ROLES)) {
    const job = await readableJob(user, jobId);
    if (job.requested_by !== user.id) throw notFound('That transcription does not exist.');
  }
  return one(await act(jobId));
}

async function resultOf(user: AuthUser, args: { job_id?: string | null; transcript_id?: string | null }) {
  if (args.job_id) return resultPub(user, await readableJob(user, args.job_id));
  if (args.transcript_id) return resultPub(user, (await readableTranscript(user, args.transcript_id)).job);
  throw badInput('Give job_id or transcript_id.');
}

export const speechResolvers = {
  Query: {
    getTranscript: (_p: unknown, args: { job_id?: string | null; transcript_id?: string | null }, ctx: GraphQLContext) => resultOf(requireAuth(ctx), args),
    transcriptionStatus: async (_p: unknown, args: { job_id: string }, ctx: GraphQLContext) => one(await readableJob(requireAuth(ctx), args.job_id)),
    listTranscriptionJobs: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return speechJobsTable(args.query, hasRole(user, SPEECH_ADMIN_ROLES) ? {} : { requested_by: user.id });
    },
    speechForSource: async (_p: unknown, args: { integration: string; source_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const job = speechIntegration(args.integration) ? await latestJobFor(args.integration, args.source_id) : null;
      return job && (await canReadJob(user, job)) ? resultPub(user, job) : null;
    },
    speechAvailability: async (_p: unknown, args: { integration: string }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      const integration = speechIntegration(args.integration);
      const [settings, config] = await Promise.all([speechSettingsService.get(), whisperConfig()]);
      return {
        integration: args.integration,
        enabled: integration ? effectiveIntegration(settings, integration.key).enabled : false,
        available: integration ? await canTranscribe(integration, settings) : false,
        max_file_mb: Math.min(SPEECH_LIMITS.maxFileMb, Math.round(config.maxFileBytes / (1024 * 1024))),
        max_duration_minutes: Number(config.engine.max_duration_minutes),
      };
    },
    generateSubtitles: (_p: unknown, args: { transcript_id: string; format: 'SRT' | 'VTT' }, ctx: GraphQLContext) => exportedTranscript(requireAuth(ctx), args.transcript_id, args.format),
    exportTranscript: (_p: unknown, args: { transcript_id: string; format: ExportFormat }, ctx: GraphQLContext) => exportedTranscript(requireAuth(ctx), args.transcript_id, args.format),
    getCommunicationQualityScore: async (_p: unknown, args: { transcript_id: string }, ctx: GraphQLContext) => {
      const { transcript } = await readableTranscript(requireAuth(ctx), args.transcript_id);
      const analysis = await analysisOf(transcript._id);
      if (analysis?.status !== 'READY') return null;
      return { transcript_id: args.transcript_id, score: analysis.score, coverage: analysis.coverage, criteria: analysis.criteria, reviewed: analysis.reviewed_at !== null };
    },
    getTranscriptionProviders: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, SPEECH_USAGE_ROLES);
      return Promise.all(
        SPEECH_PROVIDERS.map(async (key) => {
          const provider = PROVIDERS[key];
          const reason = await provider.unavailableReason();
          return { key, label: provider.label, external: provider.external, available: reason === '', unavailable_reason: reason };
        })
      );
    },
    speechUsage: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, SPEECH_USAGE_ROLES);
      return speechUsage(args.days ?? 30);
    },
  },
  Mutation: {
    createRecordingUpload: (_p: unknown, args: { file_name: string; mime_type?: string | null }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, TRANSCRIBE_ROLES);
      return uploadSessionService.createLink({
        userId: user.id,
        folder: STUDIO_FOLDER,
        fileName: args.file_name,
        mimeType: args.mime_type,
        storage: 'VPS',
        visibility: 'PRIVATE',
        surface: 'PORTALS',
        meta: uploadMetaFromContext(ctx, 'PORTALS'),
      });
    },
    transcribeAudio: async (_p: unknown, args: { input: FileInput }, ctx: GraphQLContext) => one(await startJob(requireRole(ctx, TRANSCRIBE_ROLES), args.input, ['AUDIO'])),
    transcribeVideo: async (_p: unknown, args: { input: FileInput }, ctx: GraphQLContext) => one(await startJob(requireRole(ctx, TRANSCRIBE_ROLES), args.input, ['VIDEO'])),
    batchTranscribe: async (_p: unknown, args: { input: Omit<FileInput, 'file_id' | 'task' | 'diarize' | 'force'> & { file_ids: string[] } }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, TRANSCRIBE_ROLES);
      const { file_ids, ...rest } = args.input;
      const ids = [...new Set(file_ids)];
      if (ids.length === 0 || ids.length > BATCH_LIMIT) throw badInput(`Give between 1 and ${BATCH_LIMIT} files.`);
      return jobsPub(await inSequence(ids, (file_id) => startJob(user, { ...rest, file_id }, ['AUDIO', 'VIDEO'])));
    },
    cancelTranscription: (_p: unknown, args: { job_id: string }, ctx: GraphQLContext) => actOn(worker(ctx), args.job_id, cancelTranscription),
    retryTranscription: (_p: unknown, args: { job_id: string }, ctx: GraphQLContext) => actOn(worker(ctx), args.job_id, retryTranscription),
    updateTranscript: async (_p: unknown, args: { transcript_id: string; input: unknown }, ctx: GraphQLContext) => {
      const user = worker(ctx);
      const saved = await editTranscript(user, args.transcript_id, args.input);
      const { job } = await readableTranscript(user, args.transcript_id);
      // A corrected transcript is handed on again: whatever was made from the old words is remade.
      await speechIntegration(job.integration)?.onCorrected?.(viewOf(job), saved.text);
      return transcriptPub(saved);
    },
    deleteTranscript: (_p: unknown, args: { transcript_id: string }, ctx: GraphQLContext) => deleteTranscript(worker(ctx), args.transcript_id),
    analyzeConversation: async (_p: unknown, args: { transcript_id: string }, ctx: GraphQLContext) => {
      const user = worker(ctx);
      const { transcript } = await readableTranscript(user, args.transcript_id);
      return analysisPub(await analyzeTranscript(transcript, { requestedBy: user.id }), transcript.revision);
    },
    reviewConversationAnalysis: async (_p: unknown, args: { transcript_id: string; input: { note?: string | null; overrides: { key: string; score?: number | null; note?: string | null }[] } }, ctx: GraphQLContext) => {
      const user = worker(ctx);
      const { transcript } = await readableTranscript(user, args.transcript_id);
      const input = { note: args.input.note ?? '', overrides: args.input.overrides.map((row) => ({ key: row.key, score: row.score ?? null, note: row.note ?? '' })) };
      return analysisPub(await reviewAnalysis(transcript._id, input, user.id), transcript.revision);
    },
  },
};
