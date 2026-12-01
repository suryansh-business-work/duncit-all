import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { requireSimulator } from './access/simulatorAccess.service';
import { simulatorPublicationService } from './publish/simulatorPublication.service';
import { simulatorRecordingService } from './recordings/simulatorRecording.service';
import { recordingsTable } from './recordings/simulatorRecording.store';
import { simulatorRenderService } from './renders/simulatorRender.service';
import { badInput } from './simulator.errors';
import type { AutoEditOptions } from './studio/simulatorAutoEdit';
import { NARRATION_LANGUAGES, simulatorNarrationService, type NarrationLanguage } from './studio/simulatorNarration';
import { simulatorProjectService } from './studio/simulatorProject.service';
import { projectsTable } from './studio/simulatorProject.store';

type Parent = unknown;
interface ById { id: string }
interface BySession { session_id: string }
interface Input { input: unknown }
interface Table { query?: TableQueryInput | null }

function languageOf(value: string): NarrationLanguage {
  if (!(value in NARRATION_LANGUAGES)) throw badInput('Pick a language from the list.', 'language');
  return value as NarrationLanguage;
}

export const simulatorStudioResolvers = {
  Query: {
    simulatorRecording: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorRecordingService.get(args.id, await requireSimulator(ctx, 'simulator.recordings.view', 'simulatorRecording')),
    simulatorRecordingsTable: async (_p: Parent, args: Table, ctx: GraphQLContext) =>
      recordingsTable(args.query, await requireSimulator(ctx, 'simulator.recordings.view', 'simulatorRecordingsTable')),
    simulatorVideoProject: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorProjectService.get(args.id, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorVideoProject')),
    simulatorVideoProjectsTable: async (_p: Parent, args: Table, ctx: GraphQLContext) =>
      projectsTable(args.query, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorVideoProjectsTable')),
    simulatorVideoVersions: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorProjectService.versions(args.id, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorVideoVersions')),
    simulatorVideoEstimate: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorNarrationService.estimate(args.id, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorVideoEstimate')),
    simulatorRender: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorRenderService.get(args.id, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorRender')),
    simulatorRendersTable: async (_p: Parent, args: Table, ctx: GraphQLContext) =>
      simulatorRenderService.table(args.query, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorRendersTable')),
    simulatorPublication: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorPublicationService.get(args.id, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorPublication')),
    simulatorPublicationsTable: async (_p: Parent, args: Table, ctx: GraphQLContext) =>
      simulatorPublicationService.table(args.query, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorPublicationsTable')),
    simulatorPublishReadiness: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorPublicationService.check(args.id, await requireSimulator(ctx, 'simulator.video.edit', 'simulatorPublishReadiness')),
    simulatorPublishTopics: async (_p: Parent, _a: unknown, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.video.edit', 'simulatorPublishTopics');
      return simulatorPublicationService.topics();
    },
  },

  Mutation: {
    startSimulatorRecording: async (_p: Parent, args: BySession & { input?: unknown }, ctx: GraphQLContext) =>
      simulatorRecordingService.start(args.session_id, args.input ?? {}, await requireSimulator(ctx, 'simulator.recordings.create', 'startSimulatorRecording')),
    pauseSimulatorRecording: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorRecordingService.pause(args.session_id, await requireSimulator(ctx, 'simulator.recordings.create', 'pauseSimulatorRecording')),
    resumeSimulatorRecording: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorRecordingService.resume(args.session_id, await requireSimulator(ctx, 'simulator.recordings.create', 'resumeSimulatorRecording')),
    addSimulatorRecordingMarker: async (_p: Parent, args: BySession & { label: string }, ctx: GraphQLContext) =>
      simulatorRecordingService.marker(args.session_id, { label: args.label }, await requireSimulator(ctx, 'simulator.recordings.create', 'addSimulatorRecordingMarker')),
    stopSimulatorRecording: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorRecordingService.stop(args.session_id, await requireSimulator(ctx, 'simulator.recordings.create', 'stopSimulatorRecording')),
    restartSimulatorRecording: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorRecordingService.restart(args.session_id, await requireSimulator(ctx, 'simulator.recordings.create', 'restartSimulatorRecording')),
    updateSimulatorRecording: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorRecordingService.update(args.id, args.input, await requireSimulator(ctx, 'simulator.recordings.create', 'updateSimulatorRecording')),
    reviewSimulatorRecording: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorRecordingService.review(args.id, args.input, await requireSimulator(ctx, 'simulator.recordings.view', 'reviewSimulatorRecording')),
    addSimulatorVoiceNote: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorRecordingService.addVoiceNote(args.id, args.input, await requireSimulator(ctx, 'simulator.recordings.create', 'addSimulatorVoiceNote')),
    downloadSimulatorRecording: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorRecordingService.download(args.id, await requireSimulator(ctx, 'simulator.recordings.download', 'downloadSimulatorRecording')),
    deleteSimulatorRecording: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorRecordingService.remove(args.id, await requireSimulator(ctx, 'simulator.recordings.delete', 'deleteSimulatorRecording')),

    createSimulatorVideoProject: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorProjectService.create(args.input, await requireSimulator(ctx, 'simulator.video.edit', 'createSimulatorVideoProject')),
    updateSimulatorVideoProject: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorProjectService.update(args.id, args.input, await requireSimulator(ctx, 'simulator.video.edit', 'updateSimulatorVideoProject')),
    saveSimulatorTimeline: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorProjectService.saveTimeline(args.id, args.input, await requireSimulator(ctx, 'simulator.video.edit', 'saveSimulatorTimeline')),
    updateSimulatorTimeline: async (_p: Parent, args: ById & { parts_json: string; note?: string | null }, ctx: GraphQLContext) =>
      simulatorProjectService.patchTimeline(args.id, args.parts_json, args.note ?? '', await requireSimulator(ctx, 'simulator.video.edit', 'updateSimulatorTimeline')),
    autoEditSimulatorVideo: async (_p: Parent, args: ById & { input: AutoEditOptions }, ctx: GraphQLContext) =>
      simulatorProjectService.autoEdit(args.id, args.input, await requireSimulator(ctx, 'simulator.video.edit', 'autoEditSimulatorVideo')),
    addSimulatorVideoRecording: async (_p: Parent, args: ById & { recording_id: string }, ctx: GraphQLContext) =>
      simulatorProjectService.addRecording(args.id, args.recording_id, await requireSimulator(ctx, 'simulator.video.edit', 'addSimulatorVideoRecording')),
    addSimulatorVideoAsset: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorProjectService.addAsset(args.id, args.input, await requireSimulator(ctx, 'simulator.video.edit', 'addSimulatorVideoAsset')),
    restoreSimulatorVideo: async (_p: Parent, args: ById & { revision: number }, ctx: GraphQLContext) =>
      simulatorProjectService.restore(args.id, args.revision, await requireSimulator(ctx, 'simulator.video.edit', 'restoreSimulatorVideo')),
    generateSimulatorVideoScript: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorNarrationService.writeScript(args.id, args.input, await requireSimulator(ctx, 'simulator.video.generate', 'generateSimulatorVideoScript')),
    saveSimulatorVideoScript: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorNarrationService.saveScript(args.id, args.input, await requireSimulator(ctx, 'simulator.video.edit', 'saveSimulatorVideoScript')),
    generateSimulatorNarration: async (_p: Parent, args: ById & { voice?: string | null }, ctx: GraphQLContext) =>
      simulatorNarrationService.narrate(args.id, { voice: args.voice ?? '' }, await requireSimulator(ctx, 'simulator.video.generate', 'generateSimulatorNarration')),
    translateSimulatorSubtitles: async (_p: Parent, args: ById & { language: string }, ctx: GraphQLContext) => {
      const actor = await requireSimulator(ctx, 'simulator.video.generate', 'translateSimulatorSubtitles');
      return simulatorNarrationService.translateCaptions(args.id, languageOf(args.language), actor);
    },
    renderSimulatorVideo: async (_p: Parent, args: ById & { input?: unknown }, ctx: GraphQLContext) =>
      simulatorRenderService.request(args.id, args.input ?? {}, await requireSimulator(ctx, 'simulator.video.render', 'renderSimulatorVideo')),
    cancelSimulatorRender: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorRenderService.cancel(args.id, await requireSimulator(ctx, 'simulator.video.render', 'cancelSimulatorRender')),
    retrySimulatorRender: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorRenderService.retry(args.id, await requireSimulator(ctx, 'simulator.video.render', 'retrySimulatorRender')),

    createSimulatorPublication: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorPublicationService.create(args.input, await requireSimulator(ctx, 'simulator.video.edit', 'createSimulatorPublication')),
    submitSimulatorPublication: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorPublicationService.submit(args.id, await requireSimulator(ctx, 'simulator.video.edit', 'submitSimulatorPublication')),
    reviewSimulatorPublication: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorPublicationService.review(args.id, args.input, await requireSimulator(ctx, 'simulator.video.publish', 'reviewSimulatorPublication')),
    publishSimulatorVideo: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorPublicationService.publish(args.id, await requireSimulator(ctx, 'simulator.video.publish', 'publishSimulatorVideo')),
    unpublishSimulatorVideo: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorPublicationService.unpublish(args.id, await requireSimulator(ctx, 'simulator.video.publish', 'unpublishSimulatorVideo')),
  },
};
