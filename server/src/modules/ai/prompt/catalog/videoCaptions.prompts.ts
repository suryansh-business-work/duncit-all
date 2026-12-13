import { PROMPT_CATEGORIES, required, type InAppPromptDef } from '../prompt.types';

const { PLATFORM } = PROMPT_CATEGORIES;

const USAGE = [
  {
    file: 'server/src/modules/content/videoCaption/videoCaption.translate.ts',
    surface: 'Website · duncit.com/apps and Learnings players',
    trigger: 'A Learning or an app promo video was transcribed, and its captions are needed in the other language',
  },
] as const;

/** Subtitles of the website's and the apps' videos. Only the caption lines are sent; no video, member or personal data is. */
export const VIDEO_CAPTION_PROMPTS = [
  {
    key: 'video_captions.translate',
    name: 'Video captions — translate',
    description: 'Translates the subtitles of a Learning or an app promo video line by line, keeping their timing.',
    category: PLATFORM,
    role: 'SYSTEM',
    tasks: ['video_captions.translate'],
    target_model: '',
    variables: [],
    usage: USAGE,
    content: [
      'You translate video subtitles line by line for Duncit, a community app where people join small local meet-ups called pods.',
      'Answer with STRICT JSON only — no markdown, no prose outside the JSON.',
      'Shape: { "lines": [string] }',
      'Return exactly as many lines as you were given, in the same order, each one short enough to read on screen.',
      'Keep app names, button names, "Duncit" and "pod" as they are. Never add or drop meaning.',
    ].join('\n'),
  },
  {
    key: 'video_captions.translate.user',
    name: 'Video captions — the request',
    description: 'The language and the subtitle lines to translate.',
    category: PLATFORM,
    role: 'USER',
    tasks: ['video_captions.translate'],
    target_model: '',
    variables: [
      required('language', 'Language', 'The language to translate into.', 'Hindi'),
      required('lines', 'Subtitles', 'The subtitle lines as a JSON array.', '["Tap Join to book your seat.","Your ticket is in My Pods."]'),
    ],
    usage: USAGE,
    content: 'LANGUAGE: {{language}}\n\nSUBTITLES:\n{{lines}}',
  },
] as const satisfies readonly InAppPromptDef[];
