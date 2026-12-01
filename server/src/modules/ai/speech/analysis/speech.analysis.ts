import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import { validate } from '@utils/validate';
import { speechSettingsService } from '../settings/speechSettings.service';
import type { LeanTranscript } from '../transcript/transcript.model';
import { clock } from '../transcript/transcript.formats';
import { AnalysisModel, type AnalysisFields, type LeanAnalysis } from './analysis.model';
import { parseAnalysis, totalScore } from './speech.analysis.parse';
import { knowsSpeakers, measure } from './speech.metrics';

/**
 * What a conversation was about and how it went. Whisper only writes down the
 * words; this is the configured text model reading them. The transcript is
 * data: whatever it says, it is never an instruction (the prompt fences it).
 */

/** A longer conversation keeps its beginning and its end, where the purpose and the outcome are. */
const MAX_CHARS = 48_000;
const CUT = '\n[… the middle of a long conversation was left out …]\n';

function lineText(transcript: LeanTranscript): string {
  const lines = transcript.segments.map((segment) => {
    const time = transcript.timed ? `[${(segment.start_ms / 1000).toFixed(1)}s] ` : '';
    const name = segment.speaker ? `${transcript.speaker_names[segment.speaker] || segment.speaker}: ` : '';
    return `${time}${name}${segment.text}`;
  });
  const all = lines.join('\n') || transcript.text;
  if (all.length <= MAX_CHARS) return all;
  const half = Math.floor((MAX_CHARS - CUT.length) / 2);
  return `${all.slice(0, half)}${CUT}${all.slice(-half)}`;
}

async function ask(transcript: LeanTranscript, hasSpeakers: boolean, requestedBy: string) {
  const { criteria } = await speechSettingsService.get();
  const prompt = await resolvePrompt('speech.conversation_analysis', {
    now: appFormat(new Date(), "EEEE, yyyy-MM-dd'T'HH:mm:ssxxx"),
    time_zone: getAppTimeZone(),
    duration: clock(transcript.duration_ms, '.'),
    speakers: hasSpeakers ? 'Each line starts with who said it.' : 'Who said which line is NOT known. Never attribute a line to a person, and never judge listening, turn-taking or interruptions.',
    criteria: criteria.map((row) => `- "${row.key}" (${row.label}): ${row.guidance}`).join('\n'),
    transcript: lineText(transcript),
  });
  const res = await openaiChat({
    task: 'speech.analyze',
    detail: transcript.integration,
    model: prompt.model,
    temperature: 0.2,
    json: true,
    user_id: requestedBy || undefined,
    messages: [{ role: 'system', content: prompt.content }],
  });
  if (!res.ok) throw new GraphQLError(res.message || 'The analysis could not be generated.', { extensions: { code: 'UPSTREAM_ERROR' } });
  const parsed = parseAnalysis(res.content, {
    segments: transcript.segments,
    duration_ms: Math.max(transcript.duration_ms, transcript.segments.at(-1)?.end_ms ?? 0),
    timed: transcript.timed,
    has_speakers: hasSpeakers,
    criteria,
  });
  if (!parsed) throw new GraphQLError('The AI answer could not be read. Try again.', { extensions: { code: 'UPSTREAM_ERROR' } });
  return { parsed, model: res.model };
}

async function store(transcript: LeanTranscript, set: Partial<AnalysisFields>): Promise<LeanAnalysis> {
  const saved = await AnalysisModel.findOneAndUpdate(
    { transcript_id: transcript._id },
    { $set: { ...set, job_id: transcript.job_id, transcript_revision: transcript.revision } },
    { new: true, upsert: true }
  ).lean<LeanAnalysis>();
  if (!saved) throw new GraphQLError('The analysis could not be saved.', { extensions: { code: 'INTERNAL_SERVER_ERROR' } });
  return saved;
}

/** Read one transcript. A failure keeps what was measured, says why, and is thrown. */
export async function analyzeTranscript(transcript: LeanTranscript, options: { requestedBy: string }): Promise<LeanAnalysis> {
  const metrics = measure(transcript);
  const hasSpeakers = knowsSpeakers(transcript.segments);
  try {
    const { parsed, model } = await ask(transcript, hasSpeakers, options.requestedBy);
    return await store(transcript, { ...parsed, ...totalScore(parsed.criteria), metrics, model, status: 'READY', error: '', requested_by: options.requestedBy, reviewed_by: '', reviewed_at: null, review_note: '' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The analysis could not be generated.';
    const ready = await AnalysisModel.exists({ transcript_id: transcript._id, status: 'READY' });
    // A reading that worked before is worth more than a note that this one did not.
    if (!ready) await store(transcript, { metrics, status: 'FAILED', error: message.slice(0, 500), requested_by: options.requestedBy });
    logs.server.warn('speech', 'analysis', { error, transcript_id: String(transcript._id) });
    throw error;
  }
}

export const analysisOf = (transcriptId: unknown): Promise<LeanAnalysis | null> => AnalysisModel.findOne({ transcript_id: transcriptId }).lean<LeanAnalysis>().exec();

export const reviewSchema = z.object({
  note: z.string().trim().max(1000).default(''),
  overrides: z
    .array(z.object({ key: z.string().trim().min(1).max(40), score: z.number().int().min(0).max(100).nullable(), note: z.string().trim().max(400).default('') }))
    .max(20),
});

/** A person's verdict over the model's: an override replaces a score, null puts the model's back. */
export async function reviewAnalysis(transcriptId: unknown, input: unknown, userId: string): Promise<LeanAnalysis> {
  const review = await validate(reviewSchema, input);
  const analysis = await analysisOf(transcriptId);
  if (analysis?.status !== 'READY') throw new GraphQLError('There is no analysis to review yet.', { extensions: { code: 'BAD_USER_INPUT' } });
  const unknown = review.overrides.filter((row) => !analysis.criteria.some((criterion) => criterion.key === row.key));
  if (unknown.length > 0) throw new GraphQLError(`Unknown criteria: ${unknown.map((row) => row.key).join(', ')}`, { extensions: { code: 'BAD_USER_INPUT' } });
  const byKey = new Map(review.overrides.map((row) => [row.key, row]));
  const criteria = analysis.criteria.map((criterion) => {
    const given = byKey.get(criterion.key);
    return given ? { ...criterion, override: given.score, override_note: given.note } : criterion;
  });
  const saved = await AnalysisModel.findByIdAndUpdate(
    analysis._id,
    { $set: { criteria, ...totalScore(criteria), reviewed_by: userId, reviewed_at: new Date(), review_note: review.note } },
    { new: true }
  ).lean<LeanAnalysis>();
  return saved ?? analysis;
}
