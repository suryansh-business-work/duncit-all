import { ASK_RATE_LIMIT, ASK_RATE_WINDOW_MS, QUESTION_MAX, QUESTION_MIN } from '@modules/support/tutorial/ask/learningAsk.constants';
import type { FieldDocs } from '../field-docs';

/** Learning › Ask AI: a question answered from the subtitles of the videos the person may watch. */

const PORTAL = 'One of crm, finance, support, marketing, onboarding, admin or partners: only that portal’s videos. It must be a portal the signed-in person may watch. Ask the user; never guess.';
const VIDEO = 'A Learning video’s id, from staffLearnings: only that video. The person must be able to watch it. Wins over portal.';
const THREAD = 'The chat’s id, from an earlier answer or from learningAiThread. Only the person’s own chats exist for them.';

export const LEARNING_ASK_DOCS: FieldDocs = {
  'MUTATION:askLearningAi': {
    summary: `Asks the Learning videos a question and answers ONLY from the saved subtitles of videos the signed-in person may watch, the ones they have watched first. It says plainly when the videos do not cover the question, and returns the video seconds the answer came from. It spends the person’s AI allowance and is limited to ${ASK_RATE_LIMIT} questions every ${ASK_RATE_WINDOW_MS / 60_000} minutes. The question is added to the person’s chat.`,
    args: {
      input: 'The question and, optionally, where to look for the answer and which chat it belongs to.',
      'input.question': {
        text: `The user’s own question, in Hindi, Hinglish or English, ${QUESTION_MIN} to ${QUESTION_MAX} characters. Use their words; never write a question for them. The answer is in the language it is asked in.`,
        minLength: QUESTION_MIN,
        maxLength: QUESTION_MAX,
      },
      'input.portal': PORTAL,
      'input.tutorial_id': VIDEO,
      'input.language': 'en or hi: the language to answer in when the question does not make it clear. Leave it out when unsure.',
      'input.thread_id': `${THREAD} Left out, the question goes to the person’s chat for the portal or video asked about.`,
    },
  },
  'QUERY:learningAiThread': {
    summary: 'Reads the signed-in person’s own Ask AI chat: the one named, else the chat for the portal or video named, else the one for all their videos. Empty when they have none yet. Answers that cite videos the person can no longer watch are left out.',
    args: {
      thread_id: THREAD,
      portal: PORTAL,
      tutorial_id: VIDEO,
    },
  },
  'MUTATION:clearLearningAiThread': {
    summary: 'Deletes one of the signed-in person’s own Ask AI chats, questions and answers, to start over. It cannot be undone. False when there was no such chat of theirs.',
    args: { thread_id: THREAD },
  },
};
