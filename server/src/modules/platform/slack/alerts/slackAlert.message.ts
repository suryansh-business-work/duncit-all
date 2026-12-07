import { clip, escapeMrkdwn } from '@utils/slack-blocks';
import type { ReportCopy } from '@modules/platform/analytics/mail/analyticsMail.copy';
import { SLACK_ALERT_EVENTS, type SlackAlertEventKey } from './slackAlert.events';

/** One labelled fact on the post. `label` is a copy key; `value` is the record's own data. */
export interface SlackAlertField {
  label: string;
  value: string | number | null | undefined;
}

export interface SlackAlertMessageInput {
  event: SlackAlertEventKey;
  reference: string;
  summary: string;
  fields: readonly SlackAlertField[];
  linkUrl: string;
  /** When it happened, already formatted in the admin's timezone. */
  when: string;
}

export interface SlackAlertMessage {
  title: string;
  text: string;
  blocks: unknown[];
}

/** Slack refuses a section field over 2000 characters and a section over 10 fields. */
const FIELD_MAX = 1900;
const MAX_FIELDS = 10;
const SUMMARY_MAX = 2800;

const hasValue = (field: SlackAlertField): boolean => String(field.value ?? '').trim() !== '';

/**
 * The post for one event, in the reader's words.
 *
 * Shape, top to bottom: what happened and its reference, the person's own words
 * (escaped, so a `<!channel>` typed into a ticket can never ping everybody), the
 * facts as a two-column grid, one button into the portal, and the full URL
 * written out — staff asked for the link itself, not an id they must search for.
 */
export function buildSlackAlertMessage(input: SlackAlertMessageInput, copy: ReportCopy): SlackAlertMessage {
  const def = SLACK_ALERT_EVENTS[input.event];
  const title = copy.t(`email.slackAlert.event.${input.event}`);
  const portal = copy.t(`email.slackAlert.portal.${def.portal}`);
  const reference = escapeMrkdwn(input.reference);
  const heading = clip(`${def.emoji} ${title} · ${input.reference}`, 150);
  const facts = input.fields
    .filter(hasValue)
    .slice(0, MAX_FIELDS)
    .map((field) => ({
      type: 'mrkdwn',
      text: clip(`*${escapeMrkdwn(copy.t(field.label))}*\n${escapeMrkdwn(String(field.value))}`, FIELD_MAX),
    }));
  const summary = input.summary.trim();

  const blocks: unknown[] = [
    { type: 'header', text: { type: 'plain_text', text: heading, emoji: true } },
    ...(summary ? [{ type: 'section', text: { type: 'mrkdwn', text: clip(escapeMrkdwn(summary), SUMMARY_MAX) } }] : []),
    ...(facts.length > 0 ? [{ type: 'section', fields: facts }] : []),
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          style: 'primary',
          text: { type: 'plain_text', text: copy.t('email.slackAlert.open', { portal }), emoji: true },
          url: input.linkUrl,
          action_id: `open_${input.event.toLowerCase()}`,
        },
      ],
    },
    {
      type: 'context',
      elements: [
        { type: 'mrkdwn', text: `<${input.linkUrl}|${escapeMrkdwn(input.linkUrl)}>` },
        { type: 'mrkdwn', text: `${portal} · ${reference} · ${escapeMrkdwn(input.when)}` },
      ],
    },
  ];

  return {
    title,
    // The notification line and what screen readers announce: everything a
    // person needs even when the blocks do not render. Slack parses this as
    // mrkdwn too, so the person's words are escaped here as well.
    text: `${def.emoji} ${title} · ${reference}: ${escapeMrkdwn(clip(summary, 200))} ${input.linkUrl}`
      .replaceAll(/\s+/g, ' ')
      .trim(),
    blocks,
  };
}
