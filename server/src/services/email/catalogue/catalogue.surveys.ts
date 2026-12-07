import { CALM, LIVE, callout, closing, codeBlock, cta, htmlBlock, intro, shell } from './mjml';
import { v, type EmailDef } from './catalogue.types';

/**
 * External survey emails (duncit.com/survey/...): the code that proves a
 * respondent's email in an AUTH survey, the thank-you, and the copy of their
 * answers. Seeded on boot and edited in the Communications portal's Email
 * Templates — never a local .mjml. All three go to a visitor, who may have no
 * account, so the audience is PUBLIC.
 */
const K = {
  otp: 'email.surveyOtp',
  thanks: 'email.surveyThankYou',
  results: 'email.surveyResults',
} as const;

const NAME = v('name', 'The respondent’s name, or a friendly fallback.', 'Aarav');
const TITLE = v('survey_title', 'The survey’s title.', 'Venue partner feedback 2026');

export const SURVEY_EMAILS: readonly EmailDef[] = [
  {
    slug: 'survey-email-otp',
    name: 'Survey: Email Verification Code',
    description: 'The code a respondent types at the end of an AUTH external survey on duncit.com to prove their email.',
    audience: 'PUBLIC',
    category: 'authentication',
    fires: 'A respondent submits an AUTH survey or asks for a new code',
    subject: 'Your Duncit survey verification code',
    footerNote: '',
    vars: [
      NAME,
      v('otp', 'The one-time code.', '482913'),
      v('expiresMinutes', 'How many minutes the code stays valid.', '10'),
    ],
    mjml: shell(
      `${K.otp}.title`,
      [
        intro(`${K.otp}.title`, `${K.otp}.body`, 'name'),
        codeBlock('otp', '{{t:email.otp.expires}}'),
        closing(`${K.otp}.ignore`),
      ].join('\n'),
      `${K.otp}.body`
    ),
  },
  {
    slug: 'survey-thank-you',
    name: 'Survey: Thank You',
    description: 'The thank-you a respondent gets once the email on an AUTH external survey is verified.',
    audience: 'PUBLIC',
    category: 'transactional',
    fires: 'A respondent verifies their email on an AUTH survey',
    subject: 'Thank you for taking “{{survey_title}}”',
    footerNote: `{{t:${K.thanks}.footer}}`,
    vars: [NAME, TITLE, v('message_html', 'The thank-you message set on the survey, drawn by the server.', '<p>Our team will be in touch soon.</p>')],
    mjml: shell(
      `${K.thanks}.title`,
      [intro(`${K.thanks}.title`, `${K.thanks}.body`, 'name'), callout(LIVE, `${K.thanks}.survey`, 'survey_title'), htmlBlock('message_html')].join(
        '\n'
      ),
      `${K.thanks}.body`
    ),
  },
  {
    slug: 'survey-results',
    name: 'Survey: Your Answers',
    description: 'A copy of every answer a respondent gave on an AUTH external survey, sent after their email is verified.',
    audience: 'PUBLIC',
    category: 'transactional',
    fires: 'A respondent verifies their email on an AUTH survey',
    subject: 'Your answers to “{{survey_title}}”',
    footerNote: `{{t:${K.results}.footer}}`,
    vars: [
      NAME,
      TITLE,
      v('answers_html', 'Every question and the answer given, drawn by the server.', '<p><b>Your city</b><br>Lucknow</p>'),
      v('completed_at', 'When the survey was completed.', '07 Dec 2026, 4:30 PM'),
      v('survey_url', 'The survey’s public link.', 'https://duncit.com/survey/for-venue/Ab3dE5gH7j'),
    ],
    mjml: shell(
      `${K.results}.title`,
      [
        intro(`${K.results}.title`, `${K.results}.body`, 'name'),
        callout(CALM, `${K.results}.completedAt`, 'completed_at'),
        htmlBlock('answers_html'),
        cta(`${K.results}.cta`, 'survey_url'),
      ].join('\n'),
      `${K.results}.body`
    ),
  },
];

export const SURVEY_EMAIL_FALLBACK: Record<string, string> = {
  'email.surveyOtp.title': 'Verify your email for your Duncit survey',
  'email.surveyOtp.body': 'Thanks for taking our survey. Enter this code on the survey page to confirm this email address. We send a copy of your answers here.',
  'email.surveyOtp.ignore': 'If you did not take a Duncit survey, ignore this email. Your email is not saved as verified without the code.',
  'email.surveyThankYou.title': 'Thank you for your answers',
  'email.surveyThankYou.body': 'We have your answers and your email is verified. A copy of your answers is in a separate email.',
  'email.surveyThankYou.survey': 'Survey',
  'email.surveyThankYou.footer': 'You are receiving this because you took a Duncit survey with this email address.',
  'email.surveyResults.title': 'Here are your answers',
  'email.surveyResults.body': 'This is a copy of every answer you gave, for your records.',
  'email.surveyResults.completedAt': 'Completed on',
  'email.surveyResults.cta': 'Open the survey',
  'email.surveyResults.footer': 'You are receiving this because you took a Duncit survey with this email address.',
  'email.surveyResults.noAnswer': 'Not answered',
};
