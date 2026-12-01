import { randomUUID } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { inSequence } from '@utils/in-sequence';
import { validate } from '@utils/validate';
import { wavDurationMs } from '@modules/ai/reel/reel.voice';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import type { OpenAiTaskKey } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { openaiChat } from '@services/openai/openai.client';
import { servamService } from '@services/servam/servam.service';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { keepBytes, removeMedia, storeTogether } from '../recordings/simulatorMedia';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import { conflict, forbidden } from '../simulator.errors';
import type { ISimulatorProject, ProjectAsset } from './simulatorProject.model';
import { assertRoom, writeTimeline } from './simulatorProject.service';
import { logProject, projectRecordings, readTimeline, saveProject, toProjectPub, visibleProject, type ProjectPub } from './simulatorProject.store';
import { MAX_CUE_CHARS, contentLength, toContentTimes, type Timeline } from './simulatorTimeline';

/**
 * The words of a video: a script, the voice that speaks it, and its captions.
 *
 * Only words ever leave: chapter names and the accessible names of what was
 * pressed, both already redacted when they were recorded. No frame, recording
 * or sound is sent to a provider.
 */

export const NARRATION_LANGUAGES = { en: 'en-IN', hi: 'hi-IN' } as const;
export type NarrationLanguage = keyof typeof NARRATION_LANGUAGES;

const scriptInput = z.object({ brief: z.string().trim().max(1000).default(''), language: z.enum(['en', 'hi']).default('en') });
const linesInput = z.object({
  title: z.string().trim().max(120).default(''),
  description: z.string().trim().max(1000).default(''),
  caption: z.string().trim().max(2000).default(''),
  language: z.enum(['en', 'hi']).default('en'),
  lines: z.array(z.object({ at_ms: z.number().int().min(0), text: z.string().trim().min(1).max(600) })).max(60),
});
const voiceInput = z.object({ voice: z.string().trim().max(40).default('') });

const SAMPLE_RATE = 22_050;
const GAP_MS = 200;

const unavailable = (message: string) => new GraphQLError(message, { extensions: { code: 'SERVICE_UNAVAILABLE' } });

async function assertGeneration(task: OpenAiTaskKey): Promise<void> {
  const { video } = await simulatorSettings();
  if (!video.generation_enabled) throw forbidden('AI video generation is switched off in Simulator Settings.', 'GENERATION_DISABLED');
  if (!(await isAiFeatureEnabled(task))) throw unavailable('This AI feature is switched off in the AI portal.');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function askJson(task: OpenAiTaskKey, prompt: string, variables: Record<string, string>, projectId: string, actor: SimulatorActor): Promise<Record<string, unknown>> {
  await assertGeneration(task);
  const [system, user] = await Promise.all([resolvePrompt(prompt), resolvePrompt(`${prompt}.user`, variables)]);
  const answer = await openaiChat({
    task,
    detail: `simulator:${projectId}`,
    model: system.model || undefined,
    temperature: 0.4,
    max_tokens: 2500,
    json: true,
    messages: [
      { role: 'system', content: system.content },
      { role: 'user', content: user.content },
    ],
    user_id: actor.id,
  });
  if (!answer.ok) throw unavailable(answer.message);
  const parsed = parseJson(answer.content);
  if (typeof parsed !== 'object' || parsed === null) throw unavailable('The AI answer could not be read. Try again.');
  return parsed as Record<string, unknown>;
}

/** What happened and when, in words, for a prompt. */
async function storyOf(doc: ISimulatorProject, timeline: Timeline): Promise<string> {
  const recordings = await projectRecordings(doc);
  const moments = recordings.flatMap((recording) => {
    const id = String(recording._id);
    const place = (at: number, words: string) => toContentTimes(timeline.clips, id, at).map((at_ms) => ({ at_ms, words }));
    return [
      ...recording.markers.flatMap((marker) => place(marker.at_ms, `Chapter: ${marker.label}`)),
      ...recording.interactions.filter((entry) => entry.label).flatMap((entry) => place(entry.at_ms, `${entry.type}: ${entry.label}`)),
    ];
  });
  return moments
    .sort((a, b) => a.at_ms - b.at_ms)
    .slice(0, 120)
    .map((moment) => `${(moment.at_ms / 1000).toFixed(1)}s ${moment.words}`)
    .join('\n');
}

const words = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function linesFrom(raw: unknown, length: number): { at_ms: number; text: string }[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((entry) => entry as { at_s?: unknown; text?: unknown } | null)
    .map((entry) => ({ at_ms: Math.round(Number(entry?.at_s) * 1000), text: words(entry?.text, 600) }))
    .filter((entry) => entry.text !== '' && entry.at_ms >= 0 && entry.at_ms < length)
    .sort((a, b) => a.at_ms - b.at_ms)
    .slice(0, 60);
}

/** One line's sound. Long lines are refused rather than cut mid-sentence. */
async function speak(text: string, language: NarrationLanguage, voice: string): Promise<Buffer> {
  const result = await servamService.tts({ text, voice: voice || null, language: NARRATION_LANGUAGES[language], sample_rate: SAMPLE_RATE });
  if (!result.ok || !result.audio) throw unavailable(result.message);
  return result.audio;
}

interface SpokenLine {
  asset: ProjectAsset;
  at_ms: number;
}

/** Every line's sound, stored. When one line fails none of them is kept. */
function speakLines(lines: readonly { at_ms: number; text: string }[], language: NarrationLanguage, voice: string): Promise<SpokenLine[]> {
  return storeTogether((keep) =>
    inSequence([...lines], async (line) => {
      const bytes = await speak(line.text, language, voice);
      const stored = await keep(keepBytes(bytes, 'narration.wav'));
      const asset: ProjectAsset = {
        id: randomUUID().slice(0, 8),
        kind: 'VOICE',
        source: 'NARRATION',
        name: line.text.slice(0, 60),
        file_id: stored.file_id,
        duration_ms: wavDurationMs(bytes),
        text: line.text,
        language,
        created_at: new Date(),
      };
      return { asset, at_ms: line.at_ms };
    })
  );
}

const isStale = (error: unknown): boolean => error instanceof GraphQLError && error.extensions.reason === 'STALE_REVISION';

/** Each line as close to its moment as the line before it allows; never two voices at once. */
export function placeLines(lines: readonly { at_ms: number; duration_ms: number }[], length: number): { start_ms: number; duration_ms: number }[] {
  let free = 0;
  return lines.map((line) => {
    const start_ms = Math.max(line.at_ms, free);
    const duration_ms = Math.max(0, Math.min(line.duration_ms, length - start_ms));
    free = start_ms + duration_ms + GAP_MS;
    return { start_ms, duration_ms };
  });
}

export const simulatorNarrationService = {
  /** A first script for the video, from what was recorded. Nothing is spoken yet. */
  async writeScript(id: string, raw: unknown, actor: SimulatorActor): Promise<ProjectPub> {
    const input = await validate(scriptInput, raw);
    const doc = await visibleProject(id, actor);
    const timeline = await readTimeline(doc);
    const length = contentLength(timeline);
    if (length === 0) throw conflict('Put a recording on the timeline first.', 'EMPTY_TIMELINE');
    const answer = await askJson(
      'simulator.script',
      'simulator.script',
      { name: doc.name, brief: input.brief || doc.name, language: input.language === 'hi' ? 'Hindi' : 'English', seconds: String(Math.round(length / 1000)), story: await storyOf(doc, timeline) },
      id,
      actor
    );
    const script = {
      title: words(answer.title, 120) || doc.name,
      description: words(answer.description, 1000),
      caption: words(answer.social_caption, 2000),
      language: input.language,
      lines: linesFrom(answer.lines, length),
    };
    if (script.lines.length === 0) throw unavailable('The AI answer had no lines in it. Try again.');
    await logProject(doc, { type: 'SCRIPT_WRITTEN', result: 'OK', actor, data: { lines: script.lines.length, language: input.language } });
    return toProjectPub(await saveProject(doc, { script }, actor, ''));
  },

  async saveScript(id: string, raw: unknown, actor: SimulatorActor): Promise<ProjectPub> {
    const script = await validate(linesInput, raw);
    const doc = await visibleProject(id, actor);
    return toProjectPub(await saveProject(doc, { script }, actor, ''));
  },

  /** Speaks the script, puts the voice on its own track and the words in the captions. */
  async narrate(id: string, raw: unknown, actor: SimulatorActor): Promise<ProjectPub> {
    const { voice } = await validate(voiceInput, raw);
    const doc = await visibleProject(id, actor);
    const timeline = await readTimeline(doc);
    const length = contentLength(timeline);
    const language = (doc.script.language || 'en') as NarrationLanguage;
    if (doc.script.lines.length === 0) throw conflict('Write the script first.', 'NO_SCRIPT');
    const kept = doc.assets.filter((asset) => asset.source !== 'NARRATION');
    assertRoom({ ...doc.toObject(), assets: kept } as ISimulatorProject, doc.script.lines.length);
    await assertGeneration('simulator.script');
    const spoken = await speakLines(doc.script.lines, language, voice);
    const places = placeLines(spoken.map(({ asset, at_ms }) => ({ at_ms, duration_ms: asset.duration_ms })), length);
    const replaced = doc.assets.filter((asset) => asset.source === 'NARRATION');
    const voiceIds = new Set(replaced.map((asset) => asset.id));
    const voices = spoken.map(({ asset }, index) => ({ id: `v${index + 1}`, asset_id: asset.id, kind: 'VOICE' as const, offset_ms: 0, volume: 1, fade_in_ms: 0, fade_out_ms: 0, ...places[index] }));
    const cues = spoken.map(({ asset }, index) => ({ start_ms: places[index].start_ms, end_ms: places[index].start_ms + places[index].duration_ms, text: asset.text }));
    const next = { ...timeline, audio: [...timeline.audio.filter((entry) => !voiceIds.has(entry.asset_id)), ...voices], captions: { ...timeline.captions, enabled: true, language, cues } };
    const voiceFiles = spoken.map(({ asset }) => asset.file_id);
    const saved = await writeTimeline(doc, next, actor, 'NARRATION', { assets: [...kept, ...spoken.map(({ asset }) => asset)] }).catch(async (error: unknown) => {
      // Only a save that certainly did not happen: otherwise the project may hold these files already.
      if (isStale(error)) await inSequence(voiceFiles, removeMedia);
      throw error;
    });
    await inSequence(
      replaced.map((asset) => asset.file_id),
      removeMedia
    );
    await logProject(doc, { type: 'NARRATED', result: 'OK', actor, data: { lines: spoken.length, language, characters: doc.script.lines.reduce((total, line) => total + line.text.length, 0) } });
    return toProjectPub(saved);
  },

  /** The same captions in another language; the voice is not touched. */
  async translateCaptions(id: string, language: NarrationLanguage, actor: SimulatorActor): Promise<ProjectPub> {
    const doc = await visibleProject(id, actor);
    const timeline = await readTimeline(doc);
    const { cues } = timeline.captions;
    if (cues.length === 0) throw conflict('There are no captions to translate.', 'NO_CAPTIONS');
    const answer = await askJson(
      'simulator.translate',
      'simulator.translate',
      { language: language === 'hi' ? 'Hindi' : 'English', lines: JSON.stringify(cues.map((cue) => cue.text)) },
      id,
      actor
    );
    const lines = Array.isArray(answer.lines) ? answer.lines.map((line) => words(line, MAX_CUE_CHARS)) : [];
    if (lines.length !== cues.length || lines.includes('')) throw unavailable('The translation did not match the captions. Try again.');
    const translated = cues.map((cue, index) => ({ ...cue, text: lines[index] }));
    const saved = await writeTimeline(doc, { ...timeline, captions: { ...timeline.captions, language, cues: translated } }, actor, 'TRANSLATED');
    return toProjectPub(saved);
  },

  /** What generating and rendering this video would use, before anything is. */
  async estimate(id: string, actor: SimulatorActor) {
    const doc = await visibleProject(id, actor);
    const timeline = await readTimeline(doc);
    const characters = doc.script.lines.reduce((total, line) => total + line.text.length, 0);
    const seconds = Math.round(contentLength(timeline) / 1000);
    const pixels = (timeline.width * timeline.height) / (1080 * 1920);
    return {
      video_seconds: seconds,
      speech_characters: characters,
      speech_provider: 'Sarvam',
      script_provider: 'OpenAI',
      /** Ten finished 1080p frames a second: a working assumption, corrected by what each render really took. */
      render_minutes: Math.max(1, Math.round((seconds * timeline.fps * pixels) / 600)),
      output_mb: Math.max(1, Math.round(seconds * 0.35 * pixels)),
    };
  },
};
