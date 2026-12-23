/**
 * What a Support or Finance Slack alert says, and what it must never do: let a
 * member's own words ping a whole channel, or break Slack's block limits.
 */
import type { ReportCopy } from '@modules/platform/analytics/mail/analyticsMail.copy';
import { SLACK_ALERT_FALLBACK } from '@services/email/catalogue/catalogue.slackAlerts';
import {
  SLACK_ALERT_EVENTS,
  SLACK_ALERT_EVENT_KEYS,
  SLACK_ALERT_PORTALS,
  eventsOf,
  isSlackAlertEvent,
} from '../../slackAlert.events';
import { buildSlackAlertMessage, type SlackAlertMessageInput } from '../../slackAlert.message';

/** The shipped English, through the same `{var}` filling reportCopy does. */
const copy: ReportCopy = {
  locale: 'en',
  t: (key, vars = {}) =>
    (SLACK_ALERT_FALLBACK[key] ?? key).replaceAll(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)),
};

const input = (over: Partial<SlackAlertMessageInput> = {}): SlackAlertMessageInput => ({
  event: 'SUPPORT_TICKET',
  reference: 'ST-4F2A19',
  summary: 'App crashes on checkout',
  fields: [
    { label: 'email.slackAlert.field.user', value: 'Riya' },
    { label: 'email.slackAlert.field.phone', value: '+919000000001' },
  ],
  linkUrl: 'https://support.duncit.com/tickets/665f',
  when: '7 Dec 2026, 1:30 pm',
  ...over,
});

type Block = { type: string; [key: string]: any };

describe('slackAlert.events', () => {
  it('has six Support, thirteen Finance, two Onboarding and one Venues event, each owned by one console', () => {
    expect(eventsOf('SUPPORT')).toHaveLength(6);
    expect(eventsOf('FINANCE')).toHaveLength(13);
    expect(eventsOf('ONBOARDING')).toEqual(['ONBOARDING_EXTERNAL_SURVEY_RESPONSE', 'ONBOARDING_INTERNAL_SURVEY_RESPONSE']);
    expect(eventsOf('VENUES')).toEqual(['VENUES_PLAN_REQUEST']);
    expect(SLACK_ALERT_PORTALS).toEqual(['SUPPORT', 'FINANCE', 'ONBOARDING', 'VENUES']);
    expect(SLACK_ALERT_PORTALS.reduce((sum, portal) => sum + eventsOf(portal).length, 0)).toBe(SLACK_ALERT_EVENT_KEYS.length);
  });

  it('gives every event a title in the shipped copy and a sample page in its own console', () => {
    for (const key of SLACK_ALERT_EVENT_KEYS) {
      expect(SLACK_ALERT_FALLBACK[`email.slackAlert.event.${key}`]).toEqual(expect.any(String));
      expect(SLACK_ALERT_EVENTS[key].samplePath.startsWith('/')).toBe(true);
      expect(key.startsWith(SLACK_ALERT_EVENTS[key].portal)).toBe(true);
    }
  });

  it('recognises only real event keys', () => {
    expect(isSlackAlertEvent('SUPPORT_SOS')).toBe(true);
    expect(isSlackAlertEvent('FINANCE_EXPENSE_CLAIM')).toBe(true);
    expect(isSlackAlertEvent('toString')).toBe(false);
    expect(isSlackAlertEvent('SUPPORT_NOPE')).toBe(false);
  });
});

describe('buildSlackAlertMessage', () => {
  it('leads with the event, its reference, then the words, the facts, a button and the full link', () => {
    const message = buildSlackAlertMessage(input(), copy);
    const blocks = message.blocks as Block[];

    expect(message.title).toBe('New support ticket');
    expect(blocks.map((b) => b.type)).toEqual(['header', 'section', 'section', 'actions', 'context']);
    expect(blocks[0].text.text).toBe(':ticket: New support ticket · ST-4F2A19');
    expect(blocks[1].text.text).toBe('App crashes on checkout');
    expect(blocks[2].fields.map((f: Block) => f.text)).toEqual(['*Member*\nRiya', '*Phone*\n+919000000001']);

    const button = blocks[3].elements[0];
    expect(button).toMatchObject({
      type: 'button',
      style: 'primary',
      url: 'https://support.duncit.com/tickets/665f',
      action_id: 'open_support_ticket',
    });
    expect(button.text.text).toBe('Open in Support Portal');
    // The URL itself is written out, not only behind the button.
    expect(blocks[4].elements[0].text).toBe(
      '<https://support.duncit.com/tickets/665f|https://support.duncit.com/tickets/665f>'
    );
    expect(blocks[4].elements[1].text).toBe('Support Portal · ST-4F2A19 · 7 Dec 2026, 1:30 pm');
  });

  it('names the Finance console on a Finance event', () => {
    const message = buildSlackAlertMessage(
      input({ event: 'FINANCE_REFUND_REFUSED', linkUrl: 'https://finance.duncit.com/payment-logs/1' }),
      copy
    );
    const blocks = message.blocks as Block[];
    expect(blocks[3].elements[0].text.text).toBe('Open in Finance Portal');
    expect(message.text).toContain('https://finance.duncit.com/payment-logs/1');
  });

  it("escapes a member's words so they cannot ping a channel or fake a link", () => {
    const message = buildSlackAlertMessage(
      input({ summary: '<!channel> click <https://evil.example|here> & pay', reference: 'ST<1>' }),
      copy
    );
    const blocks = message.blocks as Block[];

    expect(blocks[1].text.text).not.toContain('<!channel>');
    expect(blocks[1].text.text).toContain('&lt;!channel&gt;');
    expect(message.text).not.toContain('<!channel>');
    expect(message.text).not.toContain('<https://evil.example');
    expect(blocks[4].elements[1].text).toContain('ST&lt;1&gt;');
  });

  it('leaves out empty facts and keeps to ten', () => {
    const fields = [
      { label: 'email.slackAlert.field.user', value: '' },
      { label: 'email.slackAlert.field.phone', value: null },
      { label: 'email.slackAlert.field.email', value: undefined },
      { label: 'email.slackAlert.field.pod', value: '   ' },
      ...Array.from({ length: 12 }, (_, i) => ({ label: 'email.slackAlert.field.amount', value: i })),
    ];
    const blocks = buildSlackAlertMessage(input({ fields }), copy).blocks as Block[];
    const facts = blocks.find((b) => b.fields)?.fields as Block[];

    expect(facts).toHaveLength(10);
    // A zero is a real value, not an empty one.
    expect(facts[0].text).toBe('*Amount*\n0');
  });

  it('drops the summary and facts sections when there is nothing to put in them', () => {
    const message = buildSlackAlertMessage(input({ summary: '   ', fields: [] }), copy);
    expect((message.blocks as Block[]).map((b) => b.type)).toEqual(['header', 'actions', 'context']);
    expect(message.text).toBe(':ticket: New support ticket · ST-4F2A19: https://support.duncit.com/tickets/665f');
  });

  it("clips what would breach Slack's limits instead of letting the post bounce", () => {
    const long = 'x'.repeat(5000);
    const message = buildSlackAlertMessage(
      input({ summary: long, reference: long, fields: [{ label: 'email.slackAlert.field.reason', value: long }] }),
      copy
    );
    const blocks = message.blocks as Block[];

    expect(blocks[0].text.text.length).toBeLessThanOrEqual(150);
    expect(blocks[1].text.text.length).toBeLessThanOrEqual(2800);
    expect(blocks[2].fields[0].text.length).toBeLessThanOrEqual(1900);
  });

  it('collapses line breaks in the notification line', () => {
    const message = buildSlackAlertMessage(input({ summary: 'line one\n\nline   two' }), copy);
    expect(message.text).toBe(
      ':ticket: New support ticket · ST-4F2A19: line one line two https://support.duncit.com/tickets/665f'
    );
  });
});
