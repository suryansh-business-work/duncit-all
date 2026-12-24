/** The send rules a console saves: every rule that is saved can be carried out, and says in plain words why it cannot when it is not. */
import { deliveryRuleInput, deliveryRulesInput, MAX_RULES, MAX_TARGETS, targetProblem, whatsappNumber } from '../../notetaker.delivery.rules';

const RULE = {
  id: 'ops-mail',
  label: 'Minutes to ops',
  enabled: true,
  channel: 'EMAIL',
  content: 'MOM',
  targets: ['ops@duncit.com'],
  include_owner: false,
  trigger: 'AFTER_REVIEW',
  schedule: 'NOW',
  delay_minutes: 30,
  at_time: '18:00',
  whatsapp_campaign: '',
} as const;

const problems = (rule: unknown) => {
  const res = deliveryRuleInput.safeParse(rule);
  return res.success ? [] : res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('recipients', () => {
  it('keeps only the digits of a WhatsApp number', () => {
    expect(whatsappNumber('+91 98765-43210')).toBe('919876543210');
  });

  it('accepts an email, a Slack channel (id or #name) and a WhatsApp number, and says what is wrong otherwise', () => {
    expect(targetProblem('EMAIL', 'a@b.co')).toBe('');
    expect(targetProblem('EMAIL', 'not-an-email')).toContain('not an email');
    expect(targetProblem('SLACK', '#sales-team')).toBe('');
    expect(targetProblem('SLACK', 'C0123ABCD')).toBe('');
    expect(targetProblem('SLACK', 'two words')).toContain('not a Slack channel');
    expect(targetProblem('WHATSAPP', '+91 98765 43210')).toBe('');
    expect(targetProblem('WHATSAPP', '12')).toContain('not a WhatsApp number');
  });
});

describe('one rule', () => {
  it('accepts a complete rule', () => {
    expect(problems(RULE)).toEqual([]);
  });

  it('refuses a malformed id, time, delay and unknown channel', () => {
    expect(problems({ ...RULE, id: 'Has Space' })[0]).toContain('lower-case');
    expect(problems({ ...RULE, at_time: '25:00' })[0]).toContain('HH:mm');
    expect(problems({ ...RULE, delay_minutes: 0 })).not.toEqual([]);
    expect(problems({ ...RULE, delay_minutes: 10_081 })).not.toEqual([]);
    expect(problems({ ...RULE, channel: 'SMS' })).not.toEqual([]);
  });

  it('refuses a blank, malformed or repeated recipient, and too many', () => {
    expect(problems({ ...RULE, targets: [''] })).toContain('targets.0: A recipient is blank.');
    expect(problems({ ...RULE, targets: ['nope'] })[0]).toContain('not an email');
    expect(problems({ ...RULE, targets: ['A@b.co', 'a@b.co'] })).toContain('targets.1: a@b.co is listed twice.');
    expect(problems({ ...RULE, channel: 'WHATSAPP', whatsapp_campaign: 'mom', targets: ['+91 98765 43210', '919876543210'] })[0]).toContain('listed twice');
    expect(problems({ ...RULE, targets: Array.from({ length: MAX_TARGETS + 1 }, (_, i) => `p${i}@b.co`) }).join()).toContain('At most');
  });

  it('needs somebody to send to unless the rule is off, an email rule may send to the owner alone', () => {
    expect(problems({ ...RULE, targets: [] })).toContain('targets: Add at least one recipient, or turn the rule off.');
    expect(problems({ ...RULE, targets: [], enabled: false })).toEqual([]);
    expect(problems({ ...RULE, targets: [], include_owner: true })).toEqual([]);
    expect(problems({ ...RULE, channel: 'SLACK', targets: [], include_owner: true })).toContain('targets: Add at least one recipient, or turn the rule off.');
  });

  it('needs the approved WhatsApp template when it is on', () => {
    const wa = { ...RULE, channel: 'WHATSAPP', targets: ['919876543210'], whatsapp_campaign: '' };
    expect(problems(wa)).toContain('whatsapp_campaign: Pick the approved WhatsApp template (campaign) to send with.');
    expect(problems({ ...wa, whatsapp_campaign: 'notetaker_mom' })).toEqual([]);
    expect(problems({ ...wa, enabled: false })).toEqual([]);
  });
});

describe('a console’s rules', () => {
  it('accepts a list, and refuses a repeated id or too many rules', () => {
    expect(deliveryRulesInput.safeParse([RULE, { ...RULE, id: 'second' }]).success).toBe(true);
    const twice = deliveryRulesInput.safeParse([RULE, RULE]);
    expect(twice.success).toBe(false);
    expect(!twice.success && twice.error.issues[0].message).toBe('Each rule needs an id of its own.');
    const many = deliveryRulesInput.safeParse(Array.from({ length: MAX_RULES + 1 }, (_, i) => ({ ...RULE, id: `r${i}` })));
    expect(many.success).toBe(false);
    expect(!many.success && many.error.issues[0].message).toContain('At most');
  });
});
