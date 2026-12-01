import { PROMPT_CATEGORIES, required, type InAppPromptDef } from '../prompt.types';

const { PLATFORM } = PROMPT_CATEGORIES;

const USAGE = [
  {
    file: 'server/src/modules/platform/simulator/studio/simulatorNarration.ts',
    surface: 'Tech · App Web Simulator',
    trigger: 'An operator asks for a script or translated captions for a video',
  },
] as const;

const STRICT_JSON = 'Answer with STRICT JSON only — no markdown, no prose outside the JSON.';

/** The words of a simulator video. Only chapter names and element names are ever sent; no frame, recording or personal data is. */
export const SIMULATOR_PROMPTS = [
  {
    key: 'simulator.script',
    name: 'App tutorial script',
    description: 'Writes the narration of a screen recording from what was pressed in it and when.',
    category: PLATFORM,
    role: 'SYSTEM',
    tasks: ['simulator.script'],
    target_model: '',
    variables: [],
    usage: USAGE,
    content: [
      'You write short spoken scripts for Duncit app tutorials. Duncit is a community app where people join small local meet-ups called pods, run by hosts at venues.',
      'You are given what the video is for, its length, the language and a timed list of what happened on screen.',
      STRICT_JSON,
      'Shape: { "title": string, "description": string, "social_caption": string, "lines": [ { "at_s": number, "text": string } ] }',
      'Rules:',
      '- Describe only what the list shows. Never describe a screen, button or result that is not in it.',
      '- Each line starts when its action starts, in order, and can be spoken before the next line begins: about 2.5 words a second.',
      '- Plain, friendly sentences in the language asked for. Keep names of buttons as they are written in the list.',
      '- Never include names, phone numbers, email addresses, prices or dates of real people.',
      '- "title" is at most 8 words, "description" one or two sentences, "social_caption" at most 40 words.',
    ].join('\n'),
  },
  {
    key: 'simulator.script.user',
    name: 'App tutorial script — the request',
    description: 'The video, its length and language, and the timed list of what happened on screen.',
    category: PLATFORM,
    role: 'USER',
    tasks: ['simulator.script'],
    target_model: '',
    variables: [
      required('name', 'Video', 'The name of the video.', 'How to create a paid pod'),
      required('brief', 'Brief', 'What the video is for.', 'Show a new host how to create their first paid pod'),
      required('language', 'Language', 'The language to write in.', 'English'),
      required('seconds', 'Length', 'How long the video is, in seconds.', '75'),
      required('story', 'What happened', 'Each chapter and press with its second.', '0.4s Chapter: Open Host Studio\n2.1s CLICK: button Create pod'),
    ],
    usage: USAGE,
    content: 'VIDEO: {{name}}\nFOR: {{brief}}\nLANGUAGE: {{language}}\nLENGTH: {{seconds}} seconds\n\nWHAT HAPPENED:\n{{story}}',
  },
  {
    key: 'simulator.translate',
    name: 'App tutorial captions — translate',
    description: 'Translates the captions of a tutorial line by line.',
    category: PLATFORM,
    role: 'SYSTEM',
    tasks: ['simulator.translate'],
    target_model: '',
    variables: [],
    usage: USAGE,
    content: [
      'You translate tutorial captions line by line.',
      STRICT_JSON,
      'Shape: { "lines": [string] }',
      'Return exactly as many lines as you were given, in the same order. Keep button names, "Duncit" and "pod" as they are.',
    ].join('\n'),
  },
  {
    key: 'simulator.translate.user',
    name: 'App tutorial captions — the request',
    description: 'The language and the captions to translate.',
    category: PLATFORM,
    role: 'USER',
    tasks: ['simulator.translate'],
    target_model: '',
    variables: [
      required('language', 'Language', 'The language to translate into.', 'Hindi'),
      required('lines', 'Captions', 'The captions as a JSON array.', '["Tap Create pod.","Choose a date."]'),
    ],
    usage: USAGE,
    content: 'LANGUAGE: {{language}}\n\nCAPTIONS:\n{{lines}}',
  },
] as const satisfies readonly InAppPromptDef[];
