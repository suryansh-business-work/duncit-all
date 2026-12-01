import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { z } from 'zod';
import { auditActorName } from '@utils/audit-actor';
import { validate } from '@utils/validate';
import { effectiveVisibility } from '@modules/platform/upload/mediaStore';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { probeDuration } from '@modules/crm/marketing/social/social.media.frames';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { keepBytes, mediaPath } from '../recordings/simulatorMedia';
import type { ISimulatorRecording } from '../recordings/simulatorRecording.model';
import { visibleRecording } from '../recordings/simulatorRecording.store';
import { VIDEO_ASPECTS, VIDEO_PRESETS, videoSize } from '../recordings/simulatorShape';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import { OBJECT_ID } from '../simulator.constants';
import { badInput, conflict, notFound } from '../simulator.errors';
import { autoEdit, type AutoEditOptions } from './simulatorAutoEdit';
import { SimulatorProjectModel, SimulatorProjectVersionModel, type ISimulatorProject, type ProjectAsset } from './simulatorProject.model';
import { knownMedia, logProject, projectRecordings, readTimeline, saveProject, toProjectPub, visibleProject, type ProjectPub } from './simulatorProject.store';
import { cleanTimeline, type Timeline } from './simulatorTimeline';

const createInput = z.object({
  name: z.string().trim().min(2).max(120),
  recording_ids: z.array(z.string().regex(OBJECT_ID)).min(1).max(10),
  preset: z.enum(VIDEO_PRESETS).default('1080P'),
  aspect: z.enum(VIDEO_ASPECTS).default('9:16'),
  width: z.number().int().nullish(),
  height: z.number().int().nullish(),
  auto_edit: z.boolean().default(true),
});

const saveInput = z.object({ revision: z.number().int().min(1), timeline_json: z.string().min(2).max(600_000), note: z.string().trim().max(120).default('') });
const editInput = z.object({ name: z.string().trim().min(2).max(120), shared: z.boolean() });
const assetInput = z.object({ media_id: z.string().regex(OBJECT_ID), kind: z.enum(['VOICE', 'MUSIC', 'IMAGE']) });

export const DEFAULT_EDIT: AutoEditOptions = { remove_idle: true, zoom_on_actions: true, chapters: true };
const NO_EDIT: AutoEditOptions = { remove_idle: false, zoom_on_actions: false, chapters: false };
const MAX_ASSETS = 80;
const MAX_ASSET_BYTES = 50 * 1024 * 1024;

function parseTimeline(json: string): unknown {
  try {
    return JSON.parse(json) as unknown;
  } catch {
    throw badInput('The timeline could not be read.', 'timeline_json');
  }
}

/** Writes a new timeline over the current one, cleaned against what the project has. */
export async function writeTimeline(doc: ISimulatorProject, timeline: unknown, actor: SimulatorActor, note: string, extra: Record<string, unknown> = {}): Promise<ISimulatorProject> {
  const assets = (extra.assets as ProjectAsset[] | undefined) ?? doc.assets;
  const clean = cleanTimeline(timeline, knownMedia(await projectRecordings(doc), assets));
  return saveProject(doc, { ...extra, timeline: clean }, actor, note);
}

/** The bytes of a file in the Uploads store the actor may use. */
async function mediaBytes(mediaId: string, actor: SimulatorActor): Promise<{ bytes: Buffer; name: string; mime: string }> {
  const media = await MediaFileModel.findOne({ _id: mediaId, status: 'ACTIVE' }).lean();
  const hidden = !media || (effectiveVisibility(media.folder, media.visibility) === 'PRIVATE' && media.uploaded_by_id !== actor.id);
  if (hidden) throw notFound('file');
  if (media.size_bytes > MAX_ASSET_BYTES) throw badInput('A sound or picture may be at most 50 MB.', 'media_id');
  if (media.store === 'VPS') {
    const local = mediaPath(media.file_id);
    if (!local) throw notFound('file');
    return { bytes: await fs.readFile(local), name: media.file_name, mime: media.mime_type };
  }
  const response = await fetch(media.url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw notFound('file');
  return { bytes: Buffer.from(await response.arrayBuffer()), name: media.file_name, mime: media.mime_type };
}

export function assertRoom(doc: ISimulatorProject, adding: number): void {
  if (doc.assets.length + adding > MAX_ASSETS) throw conflict('This video already has every sound and picture it may have.', 'ASSET_LIMIT');
}

export const simulatorProjectService = {
  async create(raw: unknown, actor: SimulatorActor): Promise<ProjectPub> {
    const input = await validate(createInput, raw);
    const recordings = await Promise.all(input.recording_ids.map((id) => visibleRecording(id, actor)));
    const unready = recordings.find((entry) => entry.status !== 'READY');
    if (unready) throw conflict('Every recording must be ready first.', 'NOT_READY');
    const { video } = await simulatorSettings();
    const size = videoSize(input.preset, input.aspect, recordings[0], { width: input.width ?? 0, height: input.height ?? 0 });
    const brand = {
      color: video.brand_color,
      watermark: false,
      intro: { enabled: false, title: video.intro_title, subtitle: '', duration_ms: 2000 },
      outro: { enabled: false, title: video.outro_title, subtitle: '', duration_ms: 2000 },
    };
    const media = knownMedia(recordings, []);
    const base = cleanTimeline({ ...size, fps: recordings[0].fps, brand, touches: { enabled: true, color: video.brand_color } }, media);
    const first = autoEdit(base, recordings.map(factsOf), input.auto_edit ? DEFAULT_EDIT : NO_EDIT);
    const doc = await SimulatorProjectModel.create({
      name: input.name,
      owner_id: actor.id,
      recording_ids: input.recording_ids,
      timeline: cleanTimeline(first, media),
      updated_by_id: actor.id,
    });
    await SimulatorProjectVersionModel.create({ project_id: String(doc._id), revision: 1, timeline: doc.timeline, note: '', saved_by_id: actor.id });
    await logProject(doc, { type: 'PROJECT_CREATED', result: 'OK', actor, data: { recordings: recordings.length } });
    return toProjectPub(doc);
  },

  get: async (id: string, actor: SimulatorActor) => toProjectPub(await visibleProject(id, actor)),

  async update(id: string, raw: unknown, actor: SimulatorActor): Promise<ProjectPub> {
    const input = await validate(editInput, raw);
    const doc = await visibleProject(id, actor);
    return toProjectPub(await saveProject(doc, input, actor, ''));
  },

  async saveTimeline(id: string, raw: unknown, actor: SimulatorActor): Promise<ProjectPub> {
    const input = await validate(saveInput, raw);
    const doc = await visibleProject(id, actor);
    if (doc.revision !== input.revision) throw conflict('This video was changed somewhere else. Reload it first.', 'STALE_REVISION');
    return toProjectPub(await writeTimeline(doc, parseTimeline(input.timeline_json), actor, input.note));
  },

  /** Changes a few parts of the timeline (an AI's usual edit) and keeps the rest. */
  async patchTimeline(id: string, partsJson: string, note: string, actor: SimulatorActor): Promise<ProjectPub> {
    const doc = await visibleProject(id, actor);
    const parts = parseTimeline(partsJson);
    if (typeof parts !== 'object' || parts === null || Array.isArray(parts)) throw badInput('Send the parts to change as an object.', 'parts_json');
    const current = await readTimeline(doc);
    return toProjectPub(await writeTimeline(doc, { ...current, ...parts }, actor, note.slice(0, 120)));
  },

  async autoEdit(id: string, options: AutoEditOptions, actor: SimulatorActor): Promise<ProjectPub> {
    const doc = await visibleProject(id, actor);
    const recordings = await projectRecordings(doc);
    if (recordings.length === 0) throw conflict('The recording of this video is gone.', 'NOT_READY');
    // In the video's own order, which is not the database's.
    const place = (entry: ISimulatorRecording): number => doc.recording_ids.indexOf(String(entry._id));
    const ordered = [...recordings].sort((a, b) => place(a) - place(b));
    const next: Timeline = autoEdit(await readTimeline(doc), ordered.map(factsOf), options);
    return toProjectPub(await writeTimeline(doc, next, actor, 'AUTO_EDIT'));
  },

  async addRecording(id: string, recordingId: string, actor: SimulatorActor): Promise<ProjectPub> {
    const doc = await visibleProject(id, actor);
    const recording = await visibleRecording(recordingId, actor);
    if (recording.status !== 'READY') throw conflict('The recording is not ready.', 'NOT_READY');
    if (doc.recording_ids.includes(recordingId)) throw conflict('The recording is already in this video.', 'DUPLICATE');
    return toProjectPub(await saveProject(doc, { recording_ids: [...doc.recording_ids, recordingId] }, actor, ''));
  },

  /** A sound or picture from the Uploads store, copied into this video's own private media. */
  async addAsset(id: string, raw: unknown, actor: SimulatorActor): Promise<ProjectPub> {
    const input = await validate(assetInput, raw);
    const doc = await visibleProject(id, actor);
    assertRoom(doc, 1);
    const { bytes, name, mime } = await mediaBytes(input.media_id, actor);
    const expected = input.kind === 'IMAGE' ? 'image/' : 'audio/';
    if (!mime.startsWith(expected)) throw badInput(input.kind === 'IMAGE' ? 'Pick a picture.' : 'Pick a sound.', 'media_id');
    const stored = await keepBytes(bytes, name);
    const seconds = input.kind === 'IMAGE' ? 0 : ((await probeDuration(stored.path)) ?? 0);
    const asset: ProjectAsset = {
      id: randomUUID().slice(0, 8),
      kind: input.kind,
      source: 'UPLOAD',
      name: name.slice(0, 120),
      file_id: stored.file_id,
      duration_ms: Math.round(seconds * 1000),
      text: '',
      language: '',
      created_at: new Date(),
    };
    return toProjectPub(await saveProject(doc, { assets: [...doc.assets, asset] }, actor, ''));
  },

  async versions(id: string, actor: SimulatorActor) {
    const doc = await visibleProject(id, actor);
    const rows = await SimulatorProjectVersionModel.find({ project_id: String(doc._id) }).sort({ revision: -1 }).limit(60).lean();
    return Promise.all(rows.map(async (row) => ({ revision: row.revision, note: row.note, saved_by_name: await auditActorName(row.saved_by_id), created_at: row.created_at.toISOString() })));
  },

  async restore(id: string, revision: number, actor: SimulatorActor): Promise<ProjectPub> {
    const doc = await visibleProject(id, actor);
    const row = await SimulatorProjectVersionModel.findOne({ project_id: String(doc._id), revision }).lean();
    if (!row) throw notFound('version');
    return toProjectPub(await writeTimeline(doc, row.timeline, actor, 'RESTORED'));
  },
};

function factsOf(recording: { _id: unknown; duration_ms: number; width: number; height: number; idle: { start_ms: number; end_ms: number }[]; interactions: { at_ms: number; type: string; x: number; y: number }[]; markers: { at_ms: number; label: string }[] }) {
  return { recording_id: String(recording._id), duration_ms: recording.duration_ms, width: recording.width, height: recording.height, idle: recording.idle, interactions: recording.interactions, markers: recording.markers };
}
