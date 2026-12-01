import { COMMENT_SETTINGS_LIMITS } from '@modules/crm/marketing/social/social.comment.settings';
import type { FieldDocs } from '../field-docs';

/** Marketing › Direct Messages › Comments: deleting a comment and the automation's settings, with the form's own bounds. */
const L = COMMENT_SETTINGS_LIMITS;
const range = (limit: { min: number; max: number }, text: string) => ({ text, minimum: limit.min, maximum: limit.max });
const savedReply = (sentiment: string) => ({
  text: `A saved reply to a ${sentiment} comment; {name} is the person. Needed when reply_source is TEMPLATE and that sentiment is answered; at most ${L.templates.max}.`,
  minLength: 1,
  maxLength: L.templates.length,
});

export const SOCIAL_COMMENT_DOCS: FieldDocs = {
  'MUTATION:deleteSocialComment': {
    summary:
      'Marketing: take a comment down on its network. Deleted on Instagram, Facebook and LinkedIn, hidden on Threads and X, rejected on YouTube. It cannot be undone, so show the user the comment and its author first.',
    args: { id: 'The comment, from marketing_social_inbox_table or marketing_social_inbox_items_table (kind COMMENT or THREADS_REPLY, never DM).' },
  },
  'QUERY:socialCommentSettings': {
    summary: 'Marketing: what the comment automation does with each sentiment, its limits, and what it did in the last 7 days.',
  },
  'MUTATION:updateSocialCommentSettings': {
    summary:
      'Marketing: change what the comment automation does. It replaces every setting, so read marketing_social_comment_settings first and change only what the user asked for. Switching it on, or an approval off, lets it write in public or delete comments with nobody pressing a button.',
    args: {
      'input.enabled': 'The master switch. Only comments left after it is switched on are touched.',
      'input.account_ids': 'The connected accounts it works for, from marketing_social_accounts; empty for every one.',
      'input.account_ids[]': 'A connected account’s id.',
      'input.max_age_hours': range(L.max_age_hours, 'A comment older than this many hours is left alone.'),
      'input.positive_action': 'NONE or REPLY.',
      'input.neutral_action': 'NONE or REPLY.',
      'input.negative_action': 'Plain criticism that is not flagged: NONE, REPLY or DELETE.',
      'input.flagged_action': 'What the AI flagged for one of delete_categories: NONE or DELETE. A flagged comment is never answered.',
      'input.delete_categories': 'The reasons a flagged comment is taken down for; at least one while flagged_action is DELETE. COMPLAINT takes down real complaints, so ask before adding it.',
      'input.delete_categories[]': 'A reason the AI flags for.',
      'input.delete_min_severity': 'The mildest severity taken down.',
      'input.delete_requires_approval': 'A delete waits in Approvals for a person’s yes.',
      'input.delete_daily_cap': range(L.delete_daily_cap, 'The most comments one account has taken down in 24 hours.'),
      'input.reply_requires_approval': 'A reply waits in Approvals for a person’s yes.',
      'input.reply_source': 'AI writes each reply, or TEMPLATE uses a saved one.',
      'input.positive_templates': 'Saved replies to positive comments.',
      'input.positive_templates[]': savedReply('positive'),
      'input.neutral_templates': 'Saved replies to neutral comments.',
      'input.neutral_templates[]': savedReply('neutral'),
      'input.negative_templates': 'Saved replies to negative comments.',
      'input.negative_templates[]': savedReply('negative'),
      'input.reply_delay_minutes': range(L.reply_delay_minutes, 'Minutes a reply nobody approves waits before it goes out.'),
      'input.reply_daily_cap': range(L.reply_daily_cap, 'The most replies one account sends in 24 hours.'),
      'input.reply_person_gap_hours': range(L.reply_person_gap_hours, 'One automated reply per person in this many hours; 0 answers every comment.'),
      'input.hold_words': `Words and phrases that leave a comment to a person; at most ${L.hold_words.max}.`,
      'input.hold_words[]': { text: 'A word or phrase.', minLength: 1, maxLength: L.hold_words.length },
    },
  },
};
