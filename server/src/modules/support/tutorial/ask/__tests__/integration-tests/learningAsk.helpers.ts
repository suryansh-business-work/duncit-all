import { VideoCaptionModel } from '@modules/content/videoCaption/videoCaption.model';
import { makeContext } from '@test/harness';
import { LearningProgressModel } from '../../../learningProgress.model';
import { VIDEO, newId, tutorial } from '../../../__tests__/integration-tests/tutorial.helpers';

export { VIDEO, newId, refusal } from '../../../__tests__/integration-tests/tutorial.helpers';

/** A signed-in person with these roles, and a new id. */
export const as = (...roles: string[]) => makeContext({ id: newId(), roles });

/** The same person again, for a second question. */
export const again = (id: string, ...roles: string[]) => makeContext({ id, roles });

/**
 * A subtitle line long enough to be a window of its own: the filler says
 * nothing a question in these tests asks about, so which window matches is
 * decided by the line alone.
 */
const FILLER = ' We continue the walkthrough of the next screen and look around the page for a while.';
export const spoken = (line: string): string => `${line}${FILLER.repeat(6)}`;

type Language = 'en' | 'hi';

/** A READY subtitle track, one line a minute from the start, for the stored video. */
export async function track(tutorialId: string, language: Language, lines: string[], over: Record<string, unknown> = {}) {
  await VideoCaptionModel.create({
    owner_kind: 'TUTORIAL',
    owner_id: tutorialId,
    language,
    status: 'READY',
    video_url: VIDEO,
    cues: lines.map((text, index) => ({ start_ms: index * 60_000, end_ms: index * 60_000 + 5000, text: spoken(text) })),
    ...over,
  });
}

/** A published staff video of the CRM portal, with its subtitle tracks, unless told otherwise. */
export async function lesson(over: Record<string, unknown>, tracks: Partial<Record<Language, string[]>> = {}) {
  const made = await tutorial({ audience: 'STAFF', portal: 'crm', playlist: 'Basics', ...over });
  for (const language of ['en', 'hi'] as const) {
    const lines = tracks[language];
    if (lines) await track(made.id, language, lines);
  }
  return made;
}

/** The person has watched this recording: started it, or finished it. */
export const watched = (userId: string, tutorialId: string, completed = false) =>
  LearningProgressModel.create({ user_id: userId, tutorial_id: tutorialId, watched_sec: 120, position_sec: 120, completed });

/** What the mocked model answers: the JSON the prompt asks for. */
export const reply = (body: unknown, model = 'gpt-test') => ({
  ok: true as const,
  content: JSON.stringify(body),
  model,
  usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
});

export const failure = (code: 'DISABLED' | 'LIMIT_REACHED' | 'UPSTREAM', message: string) => ({ ok: false as const, code, status: 429, message, model: 'gpt-test' });

/** What the model was sent in one call. */
export const sentTo = (chat: jest.Mock, call = 0) => chat.mock.calls[call][0] as { task: string; json: boolean; user_id: string; messages: { role: string; content: string }[] };

/** The system prompt of one call: the rules, the outline and the excerpts. */
export const promptOf = (chat: jest.Mock, call = 0): string => sentTo(chat, call).messages[0].content;
