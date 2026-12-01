import fs from 'node:fs';
import { AiFeatureSettingModel } from '@modules/ai/aiFeature/aiFeature.model';
import { clearAiFeatureCache } from '@modules/ai/aiFeature/aiFeature.guard';
import { AiPromptModel } from '@modules/ai/prompt/prompt.model';
import { openaiChat } from '@services/openai/openai.client';
import { servamService } from '@services/servam/servam.service';
import { mediaPath } from '../../recordings/simulatorMedia';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { simulatorNarrationService } from '../../studio/simulatorNarration';
import { SimulatorProjectModel, SimulatorProjectVersionModel, type ProjectAsset } from '../../studio/simulatorProject.model';
import { simulatorProjectService } from '../../studio/simulatorProject.service';
import type { Timeline } from '../../studio/simulatorTimeline';
import { actor, events, recording, refusal, settings, useMediaDirs } from '../support/simulator.studio-support';

jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('@services/servam/servam.service', () => ({ servamService: { tts: jest.fn() } }));
jest.mock('@modules/platform/upload/diskStore', () => ({ ...jest.requireActual('@modules/platform/upload/diskStore'), hasRoomIn: jest.fn(async () => true) }));

const chat = openaiChat as jest.Mock;
const tts = servamService.tts as jest.Mock;
const person = actor();
const dirs = useMediaDirs();

/** A real WAV of silence. */
function wav(ms: number): Buffer {
  const byteRate = 44_100;
  const data = Buffer.alloc(Math.round((byteRate * ms) / 1000));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(22_050, 24);
  head.writeUInt32LE(byteRate, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const says = (content: unknown) => chat.mockResolvedValue({ ok: true, content: typeof content === 'string' ? content : JSON.stringify(content) });
const timelineOf = (project: { timeline_json: string }): Timeline => JSON.parse(project.timeline_json) as Timeline;

beforeEach(() => {
  clearSimulatorSettings();
  clearAiFeatureCache();
  chat.mockReset();
  tts.mockReset();
});

async function video(over: Parameters<typeof recording>[1] = {}): Promise<string> {
  const source = await recording(person, over);
  return (await simulatorProjectService.create({ name: 'How to join', recording_ids: [String(source._id)], auto_edit: false }, person)).id;
}

const press = (at_ms: number, label: string) => ({ at_ms, type: 'CLICK', actor: 'HUMAN' as const, x: 0.5, y: 0.5, label });
const script = (lines: { at_ms: number; text: string }[], language = 'en') => ({ title: 'T', language, lines });

describe('writing the script', () => {
  it('sends the words of what was recorded and nothing else, and keeps the answer', async () => {
    const id = await video({ markers: [{ at_ms: 4_000, label: 'Pay' }], interactions: [press(1_500, 'Join'), press(2_000, '')] });
    says({ title: ' Join a pod ', description: 'How.', social_caption: 'Go!', lines: [{ at_s: 4, text: 'Then pay.' }, { at_s: 0.5, text: ' Tap Join. ' }, { at_s: 11, text: 'Too late' }, { at_s: 'x', text: 'No time' }, { at_s: -1, text: 'Before' }, { at_s: 1 }, null, 'words'] });
    const made = await simulatorNarrationService.writeScript(id, { brief: 'For new members', language: 'hi' }, person);
    expect(made.script).toEqual({ title: 'Join a pod', description: 'How.', caption: 'Go!', language: 'hi', lines: [{ at_ms: 500, text: 'Tap Join.' }, { at_ms: 4_000, text: 'Then pay.' }] });
    expect(made.revision).toBe(2);
    const [request] = chat.mock.calls[0];
    // No model is pinned: the one chosen for the task's kind in Tech is used.
    expect(request.model).toBeUndefined();
    expect(request).toMatchObject({ task: 'simulator.script', detail: `simulator:${id}`, json: true, user_id: person.id });
    expect(request.messages[1].content).toBe('VIDEO: How to join\nFOR: For new members\nLANGUAGE: Hindi\nLENGTH: 10 seconds\n\nWHAT HAPPENED:\n1.5s CLICK: Join\n4.0s Chapter: Pay');
    expect((await events({ type: 'SCRIPT_WRITTEN' }))[0]).toMatchObject({ data: { lines: 2, language: 'hi' }, project_id: id });
  });

  it('tells at most 120 moments, and calls the video by its name when the answer has no title', async () => {
    const id = await video({ interactions: Array.from({ length: 130 }, (_, n) => press(n * 10, `B${n}`)) });
    says({ lines: [{ at_s: 0, text: 'a'.repeat(700) }] });
    const made = await simulatorNarrationService.writeScript(id, {}, person);
    expect(made.script).toMatchObject({ title: 'How to join', description: '', caption: '', language: 'en' });
    expect(made.script.lines[0].text).toHaveLength(600);
    const story = String(chat.mock.calls[0][0].messages[1].content);
    expect(story).toContain('FOR: How to join\nLANGUAGE: English');
    expect(story.match(/CLICK/g)).toHaveLength(120);
  });

  it('uses the prompt and the model the AI Library names', async () => {
    const id = await video();
    says({ lines: [{ at_s: 0, text: 'Hi' }] });
    await AiPromptModel.create({ key: 'simulator.script', name: 'Script', content: 'Write it.', category: 'PLATFORM', target_model: 'gemini-3-pro', is_active: true });
    await simulatorNarrationService.writeScript(id, {}, person);
    expect(chat.mock.calls[0][0]).toMatchObject({ model: 'gemini-3-pro', messages: [{ content: 'Write it.' }, {}] });
  });

  it.each([
    ['no lines', { lines: [] }],
    ['lines that are not a list', { lines: 'one' }],
    ['something that is not JSON', 'Sure! Here it is'],
    ['nothing', 'null'],
    ['a bare number', '7'],
  ])('refuses an answer with %s and changes nothing', async (_name, content) => {
    const id = await video();
    says(content);
    expect(await refusal(simulatorNarrationService.writeScript(id, {}, person))).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect((await simulatorProjectService.get(id, person)).revision).toBe(1);
  });

  it('passes on why the provider refused', async () => {
    const id = await video();
    chat.mockResolvedValue({ ok: false, message: 'OpenAI is not configured.' });
    expect(await refusal(simulatorNarrationService.writeScript(id, {}, person))).toMatchObject({ code: 'SERVICE_UNAVAILABLE', message: 'OpenAI is not configured.' });
  });

  it('asks nobody when generation is off, the feature is off, the video is empty, or it is somebody else’s', async () => {
    const id = await video();
    expect(await refusal(simulatorNarrationService.writeScript(id, {}, actor()))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorNarrationService.writeScript(id, { language: 'fr' }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
    await settings({ video: { generation_enabled: false } });
    expect(await refusal(simulatorNarrationService.writeScript(id, {}, person))).toMatchObject({ code: 'FORBIDDEN', reason: 'GENERATION_DISABLED' });
    await settings({ video: { generation_enabled: true } });
    await AiFeatureSettingModel.create({ key: 'simulator.script', enabled: false });
    clearAiFeatureCache();
    expect(await refusal(simulatorNarrationService.writeScript(id, {}, person))).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    await simulatorProjectService.patchTimeline(id, '{"clips":[]}', '', person);
    expect(await refusal(simulatorNarrationService.writeScript(id, {}, person))).toMatchObject({ reason: 'EMPTY_TIMELINE' });
    expect(chat).not.toHaveBeenCalled();
  });

  it('is written by hand as well', async () => {
    const id = await video();
    const saved = await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'Hello' }]), person);
    expect(saved.script).toMatchObject({ title: 'T', lines: [{ at_ms: 0, text: 'Hello' }] });
    expect(await refusal(simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'a'.repeat(601) }]), person))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(simulatorNarrationService.saveScript(id, script([]), actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('narrating', () => {
  const speakAll = (ms = 1_000) => tts.mockImplementation(async () => ({ ok: true, message: '', audio: wav(ms) }));

  it('speaks each line, places it on its own track and puts its words in the captions', async () => {
    const id = await video();
    const long = 'b'.repeat(600);
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'Open the app.' }, { at_ms: 500, text: long }], 'hi'), person);
    speakAll();
    const made = await simulatorNarrationService.narrate(id, { voice: 'anushka' }, person);
    expect(tts.mock.calls.map(([call]) => call)).toEqual([
      { text: 'Open the app.', voice: 'anushka', language: 'hi-IN', sample_rate: 22_050 },
      { text: long, voice: 'anushka', language: 'hi-IN', sample_rate: 22_050 },
    ]);
    expect(made.assets).toMatchObject([{ kind: 'VOICE', source: 'NARRATION', name: 'Open the app.', duration_ms: 1_000, text: 'Open the app.', language: 'hi' }, { text: long }]);
    expect(made.assets[1].name).toHaveLength(60);
    const { audio, captions } = timelineOf(made);
    expect(audio).toMatchObject([
      { asset_id: made.assets[0].id, kind: 'VOICE', start_ms: 0, duration_ms: 1_000 },
      { asset_id: made.assets[1].id, start_ms: 1_200, duration_ms: 1_000 },
    ]);
    expect(captions).toMatchObject({ enabled: true, language: 'hi', cues: [{ start_ms: 0, end_ms: 1_000, text: 'Open the app.' }, { start_ms: 1_200, end_ms: 2_200, text: long }] });
    const doc = await SimulatorProjectModel.findById(id).lean();
    expect(fs.existsSync(String(mediaPath(String(doc?.assets[0].file_id))))).toBe(true);
    expect((await events({ type: 'NARRATED' }))[0]).toMatchObject({ data: { lines: 2, language: 'hi', characters: 613 } });
  });

  it('takes the place of the voice before it, and leaves music alone', async () => {
    const id = await video();
    const music: ProjectAsset = { id: 'song', kind: 'MUSIC', source: 'UPLOAD', name: 'song', file_id: '', duration_ms: 5_000, text: '', language: '', created_at: new Date() };
    await SimulatorProjectModel.updateOne({ _id: id }, { assets: [music] });
    await simulatorProjectService.patchTimeline(id, JSON.stringify({ audio: [{ id: 'm', asset_id: 'song', kind: 'MUSIC', start_ms: 0, duration_ms: 5_000 }] }), '', person);
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'Hello' }]), person);
    speakAll();
    const first = await simulatorNarrationService.narrate(id, {}, person);
    const second = await simulatorNarrationService.narrate(id, {}, person);
    expect(second.assets.map((asset) => asset.source)).toEqual(['UPLOAD', 'NARRATION']);
    expect(second.assets[1].id).not.toBe(first.assets[1].id);
    expect(timelineOf(second).audio.map((entry) => entry.asset_id)).toEqual(['song', second.assets[1].id]);
    expect(tts.mock.calls[0][0]).toMatchObject({ voice: null, language: 'en-IN' });
  });

  it.each([
    ['a refusal', { ok: false, message: 'Servam AI is not configured.' }],
    ['an answer without sound', { ok: true, message: 'No audio' }],
  ])('changes nothing on %s', async (_name, answer) => {
    const id = await video();
    const { revision } = await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'Hello' }]), person);
    tts.mockResolvedValue(answer);
    expect(await refusal(simulatorNarrationService.narrate(id, {}, person))).toMatchObject({ code: 'SERVICE_UNAVAILABLE', message: answer.message });
    expect(await simulatorProjectService.get(id, person)).toMatchObject({ revision, assets: [] });
  });

  const sounds = () => fs.readdirSync(dirs.privateDir).filter((name) => name.endsWith('narration.wav'));

  it('leaves no sound behind when a later line fails', async () => {
    const id = await video();
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'One' }, { at_ms: 1, text: 'Two' }]), person);
    const before = sounds();
    tts.mockResolvedValueOnce({ ok: true, message: '', audio: wav(100) }).mockResolvedValueOnce({ ok: false, message: 'Quota used up' });
    expect(await refusal(simulatorNarrationService.narrate(id, {}, person))).toMatchObject({ message: 'Quota used up' });
    expect(sounds()).toEqual(before);
  });

  it('leaves no sound behind when somebody changed the video meanwhile', async () => {
    const id = await video();
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'One' }]), person);
    const before = sounds();
    tts.mockImplementation(async () => {
      await simulatorProjectService.update(id, { name: 'Renamed', shared: false }, person);
      return { ok: true, message: '', audio: wav(100) };
    });
    expect(await refusal(simulatorNarrationService.narrate(id, {}, person))).toMatchObject({ reason: 'STALE_REVISION' });
    expect(sounds()).toEqual(before);
  });

  it('keeps the sounds when the save may have happened', async () => {
    const id = await video();
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'One' }]), person);
    const before = sounds();
    speakAll();
    const version = jest.spyOn(SimulatorProjectVersionModel, 'create').mockRejectedValueOnce(new Error('no database') as never);
    await expect(simulatorNarrationService.narrate(id, {}, person)).rejects.toThrow('no database');
    version.mockRestore();
    expect(sounds()).toHaveLength(before.length + 1);
  });

  it('removes the sounds it takes the place of, once the new ones are saved', async () => {
    const id = await video();
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'One' }]), person);
    speakAll();
    const before = sounds();
    await simulatorNarrationService.narrate(id, {}, person);
    const [first] = sounds().filter((name) => !before.includes(name));
    await simulatorNarrationService.narrate(id, {}, person);
    expect(sounds()).not.toContain(first);
    expect(sounds()).toHaveLength(before.length + 1);
  });

  it('needs a script, room for its lines, and generation to be on', async () => {
    const id = await video();
    expect(await refusal(simulatorNarrationService.narrate(id, {}, person))).toMatchObject({ reason: 'NO_SCRIPT' });
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'Hello' }]), person);
    expect(await refusal(simulatorNarrationService.narrate(id, {}, actor()))).toMatchObject({ code: 'NOT_FOUND' });
    await settings({ video: { generation_enabled: false } });
    expect(await refusal(simulatorNarrationService.narrate(id, {}, person))).toMatchObject({ reason: 'GENERATION_DISABLED' });
    const full = Array.from({ length: 80 }, (_, n) => ({ id: `a${n}`, kind: 'MUSIC', source: 'UPLOAD', name: 'x', file_id: '', duration_ms: 1, text: '', language: '', created_at: new Date() }));
    await SimulatorProjectModel.updateOne({ _id: id }, { assets: full });
    expect(await refusal(simulatorNarrationService.narrate(id, {}, person))).toMatchObject({ reason: 'ASSET_LIMIT' });
    expect(tts).not.toHaveBeenCalled();
  });
});

describe('translating the captions', () => {
  async function captioned(): Promise<string> {
    const id = await video();
    const cues = [
      { start_ms: 0, end_ms: 500, text: 'Open' },
      { start_ms: 600, end_ms: 900, text: 'Join' },
    ];
    await simulatorProjectService.patchTimeline(id, JSON.stringify({ captions: { enabled: true, style: 'BOX', language: 'en', cues } }), '', person);
    return id;
  }

  it('keeps their times and changes their words', async () => {
    const id = await captioned();
    says({ lines: ['खोलें', ' जुड़ें '] });
    const made = await simulatorNarrationService.translateCaptions(id, 'hi', person);
    expect(timelineOf(made).captions).toMatchObject({ language: 'hi', cues: [{ start_ms: 0, end_ms: 500, text: 'खोलें' }, { start_ms: 600, end_ms: 900, text: 'जुड़ें' }] });
    expect(chat.mock.calls[0][0]).toMatchObject({ task: 'simulator.translate' });
    expect(chat.mock.calls[0][0].messages[1].content).toBe('LANGUAGE: Hindi\n\nCAPTIONS:\n["Open","Join"]');
    says({ lines: ['Open', 'Join'] });
    await simulatorNarrationService.translateCaptions(id, 'en', person);
    expect(chat.mock.calls[1][0].messages[1].content).toContain('LANGUAGE: English');
  });

  it.each([['one line too few', { lines: ['a'] }], ['an empty line', { lines: ['a', ' '] }], ['a line that is not words', { lines: ['a', 5] }], ['no list', {}]])('refuses %s and keeps the captions', async (_name, content) => {
    const id = await captioned();
    says(content);
    expect(await refusal(simulatorNarrationService.translateCaptions(id, 'hi', person))).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(timelineOf(await simulatorProjectService.get(id, person)).captions).toMatchObject({ language: 'en', cues: [{ text: 'Open' }, { text: 'Join' }] });
  });

  it('needs captions', async () => {
    expect(await refusal(simulatorNarrationService.translateCaptions(await video(), 'hi', person))).toMatchObject({ reason: 'NO_CAPTIONS' });
    expect(chat).not.toHaveBeenCalled();
  });
});

describe('the estimate', () => {
  it('measures what would be spoken and rendered, and is never nothing', async () => {
    const id = await video({ duration_ms: 120_000 });
    await simulatorNarrationService.saveScript(id, script([{ at_ms: 0, text: 'Hello' }, { at_ms: 1, text: 'Bye' }]), person);
    expect(await simulatorNarrationService.estimate(id, person)).toEqual({ video_seconds: 120, speech_characters: 8, speech_provider: 'Sarvam', script_provider: 'OpenAI', render_minutes: 6, output_mb: 42 });
    await simulatorProjectService.patchTimeline(id, '{"clips":[]}', '', person);
    expect(await simulatorNarrationService.estimate(id, person)).toMatchObject({ video_seconds: 0, render_minutes: 1, output_mb: 1 });
    expect(await refusal(simulatorNarrationService.estimate(id, actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});
