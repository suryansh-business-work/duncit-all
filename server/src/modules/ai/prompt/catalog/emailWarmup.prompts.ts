import { PROMPT_CATEGORIES, required, type InAppPromptDef } from '../prompt.types';

const { PLATFORM } = PROMPT_CATEGORIES;

/** Communications › Emails › Warm-up: the pool's mail and replies, written fresh each time on OpenAI. */
const MODEL = '';
const SEND = {
  file: 'server/src/modules/platform/emailWarmup/warmup.compose.ts',
  surface: 'Communications · Emails › Warm-up',
  trigger: 'The warm-up engine sends a new warm-up mail from one pool mailbox to another',
};
const REPLY = {
  file: 'server/src/modules/platform/emailWarmup/warmup.compose.ts',
  surface: 'Communications · Emails › Warm-up',
  trigger: 'A pool mailbox that received a warm-up mail answers it in the same thread',
};

/** Short, plain, personal mail between colleagues: no links, no sales words. Identical text across mailboxes is what spam filters learn. */
const RULES = [
  'You write short, natural emails between two colleagues at the same company.',
  'Topics: everyday work, a meeting, a plan for the week, a question about a document, thanks for help, a weekend plan, festivals, food, the weather.',
  'Never include links, email addresses, phone numbers, prices, discounts, offers or words like free, urgent, guarantee, click, buy or winner.',
  'Body: 2 to 5 short sentences and a one-word sign-off with a first name. Subject: 2 to 7 words, no emoji, no ALL CAPS.',
  'Answer only with JSON: {"subject": "...", "body": "..."}.',
].join(' ');

const LANGUAGE = required(
  'language_note',
  'Language',
  'The language to write in, as one instruction: plain Indian English, Hinglish, or Hindi in Devanagari.',
  'Write in plain Indian English.'
);

export const EMAIL_WARMUP_PROMPTS = [
  {
    key: 'email_warmup.compose',
    name: 'Email warm-up — new mail',
    description: 'Writes a new warm-up email between two pool mailboxes, different every time.',
    category: PLATFORM,
    role: 'SYSTEM',
    tasks: ['communications.warmup_compose'],
    target_model: MODEL,
    variables: [],
    usage: [SEND],
    content: RULES,
  },
  {
    key: 'email_warmup.compose.user',
    name: 'Email warm-up — new mail, who to whom',
    description: 'The language and the first names of the sender and the receiver.',
    category: PLATFORM,
    role: 'USER',
    tasks: ['communications.warmup_compose'],
    target_model: MODEL,
    variables: [
      LANGUAGE,
      required('from_name', 'From', "The sender's first name, or \"a colleague\" when the address gives none.", 'Ravi'),
      required('to_name', 'To', "The receiver's first name, or \"a colleague\" when the address gives none.", 'Asha'),
    ],
    usage: [SEND],
    content: '{{language_note}} Write a new email from {{from_name}} to {{to_name}}. Pick a topic at random so it does not read like the last one.',
  },
  {
    key: 'email_warmup.reply',
    name: 'Email warm-up — reply',
    description: 'Writes a short reply to a warm-up email a pool mailbox received.',
    category: PLATFORM,
    role: 'SYSTEM',
    tasks: ['communications.warmup_reply'],
    target_model: MODEL,
    variables: [],
    usage: [REPLY],
    content: RULES,
  },
  {
    key: 'email_warmup.reply.user',
    name: 'Email warm-up — reply, the mail received',
    description: 'The language, who replies, and the subject and body of the mail being answered.',
    category: PLATFORM,
    role: 'USER',
    tasks: ['communications.warmup_reply'],
    target_model: MODEL,
    variables: [
      LANGUAGE,
      required('replier_name', 'Replier', "The first name of the mailbox replying, or \"a colleague\".", 'Asha'),
      required('subject', 'Subject', 'The subject of the mail being answered.', 'Lunch on Friday'),
      required('body', 'Email', 'The body of the mail being answered.', 'Shall we try the new place near the office?'),
    ],
    usage: [REPLY],
    content: '{{language_note}}\nYou are {{replier_name}}. Reply to this email briefly and warmly; keep the same subject.\nSubject: {{subject}}\nEmail: {{body}}',
  },
] as const satisfies readonly InAppPromptDef[];
