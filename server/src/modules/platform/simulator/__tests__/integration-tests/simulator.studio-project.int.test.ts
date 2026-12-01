import fs from 'node:fs';
import path from 'node:path';
import { probeDuration } from '@modules/crm/marketing/social/social.media.frames';
import { privateFolder } from '@modules/platform/upload/uploadFolder';
import { MediaFileModel, type IMediaFile } from '@modules/platform/uploadedFile/uploadedFile.model';
import { mediaPath } from '../../recordings/simulatorMedia';
import { SimulatorRecordingModel } from '../../recordings/simulatorRecording.model';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { SimulatorProjectModel, SimulatorProjectVersionModel, type ProjectAsset } from '../../studio/simulatorProject.model';
import { simulatorProjectService } from '../../studio/simulatorProject.service';
import { projectsTable } from '../../studio/simulatorProject.store';
import type { Timeline } from '../../studio/simulatorTimeline';
import { actor, admin, asAi, events, newId, recording, refusal, settings, useMediaDirs } from '../support/simulator.studio-support';

jest.mock('@modules/platform/upload/diskStore', () => ({ ...jest.requireActual('@modules/platform/upload/diskStore'), hasRoomIn: jest.fn(async () => true) }));
jest.mock('@modules/crm/marketing/social/social.media.frames', () => ({ probeDuration: jest.fn() }));

const probe = probeDuration as jest.Mock;
const person = actor();
const dirs = useMediaDirs();
const ALL = { remove_idle: true, zoom_on_actions: true, chapters: true };

beforeEach(() => clearSimulatorSettings());

const timelineOf = (project: { timeline_json: string }): Timeline => JSON.parse(project.timeline_json) as Timeline;

const eventful = {
  idle: [{ start_ms: 2_000, end_ms: 6_000 }],
  interactions: [{ at_ms: 1_000, type: 'CLICK', actor: 'HUMAN' as const, x: 0.5, y: 0.5, label: 'Join' }],
  markers: [{ at_ms: 500, label: 'Open' }],
};

async function project(over: Record<string, unknown> = {}, recordingOver: Parameters<typeof recording>[1] = eventful) {
  const source = await recording(person, recordingOver);
  return { source, made: await simulatorProjectService.create({ name: 'How to join', recording_ids: [String(source._id)], ...over }, person) };
}

describe('a video', () => {
  it('begins as a first cut of its recording, under the brand’s settings', async () => {
    await settings({ video: { brand_color: '#123456', intro_title: 'Hello', outro_title: 'Bye' } });
    const { made, source } = await project();
    expect(made).toMatchObject({ name: 'How to join', revision: 1, owner_id: person.id, shared: false, duration_ms: 6_900, assets: [] });
    const timeline = timelineOf(made);
    expect(timeline).toMatchObject({ width: 1080, height: 1920, fps: 30, touches: { enabled: true, color: '#123456' }, brand: { color: '#123456', intro: { enabled: false, title: 'Hello' }, outro: { title: 'Bye' } } });
    expect(timeline.clips.map(({ id, start_ms, end_ms }) => [id, start_ms, end_ms])).toEqual([['c1', 0, 2_450], ['c2', 5_550, 10_000]]);
    expect(timeline.zooms).toHaveLength(1);
    expect(timeline.texts[0]).toMatchObject({ text: 'Open' });
    expect(made.recordings).toMatchObject([{ id: String(source._id), privacy_status: 'PENDING', interactions: [{ label: 'Join' }], markers: [{ label: 'Open' }] }]);
    expect(await SimulatorProjectVersionModel.findOne({ project_id: made.id }).lean()).toMatchObject({ revision: 1 });
    expect((await events({ type: 'PROJECT_CREATED' }))[0]).toMatchObject({ project_id: made.id, category: 'VIDEO', data: { recordings: 1 } });
  });

  it('is left uncut when asked, in the shape asked for, from several recordings in their order', async () => {
    const first = await recording(person);
    const second = await recording(person, { duration_ms: 4_000 });
    const made = await simulatorProjectService.create({ name: 'Two', recording_ids: [String(first._id), String(second._id)], auto_edit: false, aspect: 'CUSTOM', width: 640, height: 640 }, person);
    const timeline = timelineOf(made);
    expect(timeline).toMatchObject({ width: 640, height: 640, zooms: [], texts: [] });
    expect(timeline.clips.map(({ id, recording_id, end_ms }) => [id, recording_id, end_ms])).toEqual([['c1', String(first._id), 10_000], ['c2', String(second._id), 4_000]]);
  });

  it('is refused without a recording that is ready and that the person may see', async () => {
    const make = (id: string) => simulatorProjectService.create({ name: 'How to join', recording_ids: [id] }, person);
    expect(await refusal(make(String((await recording(person, { status: 'FINALIZING' }))._id)))).toMatchObject({ reason: 'NOT_READY' });
    expect(await refusal(make(String((await recording(actor()))._id)))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorProjectService.create({ name: 'How to join', recording_ids: [] }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(simulatorProjectService.create({ name: 'How to join', recording_ids: [String((await recording(person))._id)], aspect: 'CUSTOM' }, person))).toMatchObject({ field: 'width' });
  });

  it('is its owner’s until it is shared', async () => {
    const { made } = await project();
    const other = actor();
    expect(await refusal(simulatorProjectService.get(made.id, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect((await projectsTable(null, other)).total).toBe(0);
    expect(await simulatorProjectService.update(made.id, { name: 'Shared one', shared: true }, person)).toMatchObject({ name: 'Shared one', shared: true, revision: 2 });
    expect(await simulatorProjectService.get(made.id, other)).toMatchObject({ id: made.id });
    expect((await projectsTable({ search: 'shared' }, other)).rows).toMatchObject([{ id: made.id, recordings: 1, revision: 2 }]);
    expect((await projectsTable(null, admin())).total).toBe(1);
    expect(await refusal(simulatorProjectService.get('x', admin()))).toMatchObject({ code: 'NOT_FOUND' });
    // A change of its name is not a change of its timeline.
    expect(await SimulatorProjectVersionModel.countDocuments({ project_id: made.id })).toBe(1);
  });
});

describe('saving', () => {
  it('cleans what was sent, and keeps it under a new revision', async () => {
    const { made } = await project();
    const sent = { ...timelineOf(made), background: 'red', clips: [...timelineOf(made).clips, { recording_id: newId(), start_ms: 0, end_ms: 900 }] };
    const saved = await simulatorProjectService.saveTimeline(made.id, { revision: 1, timeline_json: JSON.stringify(sent), note: 'Mine' }, person);
    expect(saved.revision).toBe(2);
    expect(timelineOf(saved)).toMatchObject({ background: '#101014', clips: [{ id: 'c1' }, { id: 'c2' }] });
    expect(await simulatorProjectService.versions(made.id, person)).toMatchObject([{ revision: 2, note: 'Mine' }, { revision: 1, note: '' }]);
  });

  it('refuses a save made from an older revision', async () => {
    const { made } = await project();
    const save = (revision: number) => simulatorProjectService.saveTimeline(made.id, { revision, timeline_json: made.timeline_json }, person);
    await save(1);
    expect(await refusal(save(1))).toMatchObject({ code: 'CONFLICT', reason: 'STALE_REVISION' });
    expect((await simulatorProjectService.get(made.id, person)).revision).toBe(2);
  });

  it('lets one of two saves at the same moment win, and refuses the other', async () => {
    const { made } = await project();
    const save = (background: string) => simulatorProjectService.saveTimeline(made.id, { revision: 1, timeline_json: JSON.stringify({ ...timelineOf(made), background }) }, person);
    const results = await Promise.allSettled([save('#111111'), save('#222222')]);
    expect(results.map((entry) => entry.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await simulatorProjectService.get(made.id, person)).revision).toBe(2);
  });

  it('refuses what is not a timeline', async () => {
    const { made } = await project();
    expect(await refusal(simulatorProjectService.saveTimeline(made.id, { revision: 1, timeline_json: '{nope' }, person))).toMatchObject({ field: 'timeline_json' });
    expect(await refusal(simulatorProjectService.saveTimeline(made.id, { revision: 0, timeline_json: '{}' }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
    for (const parts of ['[]', '"text"', 'null']) expect(await refusal(simulatorProjectService.patchTimeline(made.id, parts, '', person))).toMatchObject({ field: 'parts_json' });
  });

  it('changes only the parts an AI sends', async () => {
    const { made } = await project();
    const patched = await simulatorProjectService.patchTimeline(made.id, JSON.stringify({ background: '#abcdef', zooms: [] }), 'n'.repeat(200), asAi(person));
    expect(timelineOf(patched)).toMatchObject({ background: '#abcdef', zooms: [], clips: timelineOf(made).clips, texts: timelineOf(made).texts });
    expect((await simulatorProjectService.versions(made.id, person))[0].note).toHaveLength(120);
  });

  it('puts an older revision back as a new one, and keeps the last sixty', async () => {
    const { made } = await project();
    await simulatorProjectService.patchTimeline(made.id, '{"background":"#abcdef"}', '', person);
    const back = await simulatorProjectService.restore(made.id, 1, person);
    expect(back.revision).toBe(3);
    expect(timelineOf(back).background).toBe('#101014');
    expect(await refusal(simulatorProjectService.restore(made.id, 50, person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorProjectService.restore(made.id, 1, actor()))).toMatchObject({ code: 'NOT_FOUND' });
    await SimulatorProjectModel.updateOne({ _id: made.id }, { revision: 61 });
    await simulatorProjectService.patchTimeline(made.id, '{}', '', person);
    expect((await simulatorProjectService.versions(made.id, person)).map((row) => row.revision)).toEqual([62, 3]);
  });
});

describe('the automatic edit', () => {
  it('cuts again from what was recorded, and keeps what was added by hand', async () => {
    const { made } = await project({ auto_edit: false });
    await simulatorProjectService.patchTimeline(made.id, JSON.stringify({ background: '#abcdef' }), '', person);
    const edited = await simulatorProjectService.autoEdit(made.id, ALL, person);
    expect(timelineOf(edited)).toMatchObject({ background: '#abcdef', clips: [{ end_ms: 2_450 }, { start_ms: 5_550 }] });
    expect((await simulatorProjectService.versions(made.id, person))[0].note).toBe('AUTO_EDIT');
  });

  it('cuts every recording, in the order of the video, without one that is gone', async () => {
    const later = await recording(person, { ...eventful, duration_ms: 4_000, idle: [] });
    const { made, source } = await project();
    const gone = await recording(person);
    for (const id of [String(gone._id), String(later._id)]) await simulatorProjectService.addRecording(made.id, id, person);
    await SimulatorRecordingModel.updateOne({ _id: gone._id }, { status: 'DELETED' });
    const timeline = timelineOf(await simulatorProjectService.autoEdit(made.id, ALL, person));
    expect(timeline.clips.map((clip) => clip.recording_id)).toEqual([String(source._id), String(source._id), String(later._id)]);
    expect(timeline.zooms.map((zoom) => zoom.start_ms)).toEqual([750, 7_650]);
    expect(timeline.texts.map((text) => text.start_ms)).toEqual([500, 7_400]);
    expect(timeline.markers.map((marker) => marker.at_ms)).toEqual([500, 7_400]);
  });

  it('is made with the zooms and chapters of every recording', async () => {
    const first = await recording(person, eventful);
    const second = await recording(person, { ...eventful, idle: [] });
    const made = await simulatorProjectService.create({ name: 'Both', recording_ids: [String(second._id), String(first._id)] }, person);
    expect(timelineOf(made).markers.map((marker) => marker.at_ms)).toEqual([500, 10_500]);
    expect(timelineOf(made).zooms).toHaveLength(2);
  });

  it('is refused once its recording is gone', async () => {
    const { made, source } = await project();
    await SimulatorRecordingModel.updateOne({ _id: source._id }, { status: 'DELETED' });
    expect(await refusal(simulatorProjectService.autoEdit(made.id, ALL, person))).toMatchObject({ reason: 'NOT_READY' });
    expect(await simulatorProjectService.get(made.id, person)).toMatchObject({ duration_ms: 0, recordings: [] });
  });
});

describe('adding to a video', () => {
  it('takes another recording that is ready, once', async () => {
    const { made } = await project();
    const more = String((await recording(person))._id);
    expect((await simulatorProjectService.addRecording(made.id, more, person)).recordings).toHaveLength(2);
    expect(await refusal(simulatorProjectService.addRecording(made.id, more, person))).toMatchObject({ reason: 'DUPLICATE' });
    const unready = String((await recording(person, { status: 'PAUSED' }))._id);
    expect(await refusal(simulatorProjectService.addRecording(made.id, unready, person))).toMatchObject({ reason: 'NOT_READY' });
    expect(await refusal(simulatorProjectService.addRecording(made.id, String((await recording(actor()))._id), person))).toMatchObject({ code: 'NOT_FOUND' });
  });

  const media = (over: Partial<IMediaFile> = {}) =>
    MediaFileModel.create({ store: 'IMAGEKIT', url: 'https://ik.imagekit.io/duncit/song.mp3', file_id: newId(), file_name: 'song.mp3', folder: '/production/uploads', mime_type: 'audio/mpeg', size_bytes: 10, uploaded_by_id: person.id, ...over });

  let remote: jest.SpyInstance;

  beforeEach(() => {
    remote = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('bytes'));
    probe.mockReset().mockResolvedValue(3.2);
  });

  afterEach(() => remote.mockRestore());

  const add = async (projectId: string, over: Partial<IMediaFile> = {}, kind = 'MUSIC') => simulatorProjectService.addAsset(projectId, { media_id: String((await media(over))._id), kind }, person);

  it('copies a sound into the video’s own private media, with its length', async () => {
    const { made } = await project();
    const { assets } = await add(made.id);
    expect(assets).toMatchObject([{ kind: 'MUSIC', source: 'UPLOAD', name: 'song.mp3', duration_ms: 3_200, url: expect.stringContaining('/simulator/media/') }]);
    const doc = await SimulatorProjectModel.findById(made.id).lean();
    const kept = String(mediaPath(String(doc?.assets[0].file_id)));
    expect(fs.readFileSync(kept, 'utf8')).toBe('bytes');
    expect(probe).toHaveBeenCalledWith(kept);
    probe.mockResolvedValue(null);
    expect((await add(made.id, {}, 'VOICE')).assets[1]).toMatchObject({ kind: 'VOICE', duration_ms: 0 });
  });

  it('copies a picture from this server’s disk without measuring it', async () => {
    const { made } = await project();
    fs.writeFileSync(path.join(dirs.publicDir, 'logo.png'), 'png');
    expect((await add(made.id, { store: 'VPS', file_id: 'vps:logo.png', mime_type: 'image/png' }, 'IMAGE')).assets[0]).toMatchObject({ kind: 'IMAGE', duration_ms: 0 });
    expect(probe).not.toHaveBeenCalled();
    expect(remote).not.toHaveBeenCalled();
  });

  it('refuses a picture as a sound, a sound as a picture, and a file that is too big', async () => {
    const { made } = await project();
    expect(await refusal(add(made.id, { mime_type: 'image/png' }))).toMatchObject({ field: 'media_id', message: 'Pick a sound.' });
    expect(await refusal(add(made.id, {}, 'IMAGE'))).toMatchObject({ field: 'media_id', message: 'Pick a picture.' });
    expect(await refusal(add(made.id, { size_bytes: 50 * 1024 * 1024 + 1 }))).toMatchObject({ field: 'media_id' });
    expect(await refusal(add(made.id, {}, 'VIDEO'))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('uses a private file only for the person who uploaded it', async () => {
    const { made } = await project();
    const theirs = newId();
    expect(await refusal(add(made.id, { visibility: 'PRIVATE', uploaded_by_id: theirs }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(add(made.id, { folder: privateFolder(theirs, 'bank_proof'), uploaded_by_id: theirs }))).toMatchObject({ code: 'NOT_FOUND' });
    expect((await add(made.id, { visibility: 'PRIVATE' })).assets).toHaveLength(1);
  });

  it('does not find a file that was deleted, is not on disk, or cannot be fetched', async () => {
    const { made } = await project();
    expect(await refusal(simulatorProjectService.addAsset(made.id, { media_id: newId(), kind: 'MUSIC' }, person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(add(made.id, { status: 'DELETED' }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(add(made.id, { store: 'VPS', file_id: 'vps:gone.mp3' }))).toMatchObject({ code: 'NOT_FOUND' });
    remote.mockResolvedValue(new Response('no', { status: 404 }));
    expect(await refusal(add(made.id))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('stops at eighty sounds and pictures', async () => {
    const { made } = await project();
    const asset = (n: number): ProjectAsset => ({ id: `a${n}`, kind: 'MUSIC', source: 'UPLOAD', name: 'x', file_id: '', duration_ms: 1, text: '', language: '', created_at: new Date() });
    await SimulatorProjectModel.updateOne({ _id: made.id }, { assets: Array.from({ length: 79 }, (_, n) => asset(n)) });
    expect((await add(made.id)).assets).toHaveLength(80);
    expect(await refusal(add(made.id))).toMatchObject({ reason: 'ASSET_LIMIT' });
  });
});
