/** The social steps: which Duncit tool each one runs, with what, and what a person's trust covers. */
import { actionArgs, ACTION_KINDS, actionProblems, actionTool, spendingOf, trustedToolOf } from '../../graph/actions';
import { defaultConfig, nodeKind } from '../../graph/nodeKinds';

const args = (kind: string, config: Record<string, unknown>) => actionArgs(kind, config, 'wf-r1-abc', 'w1');
const inputOf = (kind: string, config: Record<string, unknown>) => (args(kind, config) as { input: Record<string, unknown> }).input;
const fields = (kind: string, config: Record<string, unknown>) => actionProblems(kind, config).map((problem) => problem.field);

describe('which tool a step runs', () => {
  it.each([
    ['whatsapp_send', { content: 'TEXT' }, 'openwa_message_send_text'],
    ['whatsapp_send', { content: 'TEXT', reply_to: '{{event.id}}' }, 'openwa_message_reply'],
    ['whatsapp_send', { content: 'VIDEO', reply_to: 'm1' }, 'openwa_message_send_video'],
    ['whatsapp_send', { content: 'POLL' }, 'openwa_message_send_poll'],
    ['whatsapp_send', { content: 'HOLOGRAM' }, ''],
    ['social_post', {}, 'marketing_create_scheduled_social_post'],
    ['social_reply', { reply_on: 'COMMENT' }, 'marketing_reply_to_social_comment'],
    ['social_reply', { reply_on: 'DIRECT_MESSAGE' }, 'marketing_send_social_message'],
    ['boost_create', {}, 'marketing_create_social_boost'],
    ['boost_switch', { action: 'START' }, 'marketing_start_social_boost'],
    ['boost_switch', { action: 'PAUSE' }, 'marketing_pause_social_boost'],
    ['condition', {}, ''],
  ])('%s with %j runs %p', (kind, config, tool) => {
    expect(actionTool(kind, config)).toBe(tool);
  });

  it('a new step is safe as it is drawn: a post is a draft, and a boost is not started', () => {
    expect(defaultConfig(nodeKind('social_post')!)).toMatchObject({ publish: 'DRAFT' });
    expect(defaultConfig(nodeKind('boost_switch')!)).toMatchObject({ action: 'PAUSE' });
    expect(ACTION_KINDS.every((kind) => kind.group === 'SOCIAL' && kind.executes)).toBe(true);
  });

  it('trust is for that tool, a Duncit action’s own, a web request, or nothing', () => {
    expect(trustedToolOf(undefined)).toBe('');
    expect(trustedToolOf({ kind: 'http_request', config: {} })).toBe('http_request');
    expect(trustedToolOf({ kind: 'tool', config: { tool: 'crm_send' } })).toBe('crm_send');
    expect(trustedToolOf({ kind: 'social_reply', config: {} })).toBe('marketing_reply_to_social_comment');
    expect(trustedToolOf({ kind: 'merge', config: {} })).toBe('');
  });
});

describe('what the tool is given', () => {
  const chat = { account_id: 'a1', to: 9198 };

  it('sends words, a file with its caption, or a poll, and leaves out what is empty', () => {
    expect(args('whatsapp_send', { ...chat, content: 'TEXT', text: 'Hi', reply_to: '' })).toEqual({ account_id: 'a1', chatId: '9198', text: 'Hi' });
    expect(args('whatsapp_send', { ...chat, content: 'TEXT', text: 'Hi', reply_to: 'm1' })).toMatchObject({ quotedMessageId: 'm1' });
    expect(args('whatsapp_send', { ...chat, content: 'IMAGE', text: 'Turf', url: 'https://x/y.jpg' })).toEqual({ account_id: 'a1', chatId: '9198', url: 'https://x/y.jpg', caption: 'Turf' });
    // A list one reference answered comes as a list inside the list.
    expect(args('whatsapp_send', { ...chat, content: 'POLL', text: 'Coming?', choices: [['Yes', 'No'], ''], many_answers: true })).toEqual({
      account_id: 'a1',
      chatId: '9198',
      name: 'Coming?',
      options: ['Yes', 'No'],
      allowMultipleAnswers: true,
    });
    expect(args('whatsapp_send', { ...chat, content: 'POLL', text: 'Coming?', choices: 'Yes' })).toMatchObject({ options: ['Yes'] });
    expect(args('whatsapp_send', { ...chat, content: 'POLL', text: 'Coming?', choices: ['A', 'B'] })).toMatchObject({ allowMultipleAnswers: false });
  });

  it('posts with one key per step of a run, and a time only when it is scheduled', () => {
    const post = { account_ids: ['i1', 'f1'], text: 'Hello', url: 'https://server/media/a.mp4', media_type: 'VIDEO', post_type: 'REEL', scheduled_at: '2027-01-01T10:00:00Z' };
    expect(inputOf('social_post', { ...post, publish: 'SCHEDULE', first_comment: '#cricket' })).toEqual({
      account_ids: ['i1', 'f1'],
      text: 'Hello',
      media: [{ url: 'https://server/media/a.mp4', type: 'VIDEO' }],
      post_type: 'REEL',
      mode: 'SCHEDULE',
      scheduled_at: '2027-01-01T10:00:00Z',
      first_comment: '#cricket',
      idempotency_key: 'wf-r1-abc',
    });
    const now = inputOf('social_post', { ...post, publish: 'NOW', url: '' });
    expect(now).not.toHaveProperty('scheduled_at');
    expect(now).not.toHaveProperty('media');
  });

  it('answers a comment or a chat by its id', () => {
    expect(args('social_reply', { target_id: 'c1', text: 'Thanks' })).toEqual({ id: 'c1', text: 'Thanks' });
    expect(args('boost_switch', { boost_id: 'b1' })).toEqual({ id: 'b1' });
  });

  it('a boost keeps to its budget, and to the one its workflow shares', () => {
    const cities = [{ key: 1017, name: 'Ghaziabad', region: 'Uttar Pradesh', extra: true }, 'Ghaziabad'];
    expect(inputOf('boost_create', { account_id: 'i1', media_id: 'm1', goal: 'REACH', link_url: '', budget: 500.9, budget_limit: 1000, days: 3, cities, age_min: 18, age_max: 40 })).toEqual({
      request_id: 'wf-r1-abc',
      account_id: 'i1',
      media_id: 'm1',
      goal: 'REACH',
      daily_budget: 167,
      total_budget: 500,
      budget_key: 'workflow:w1',
      budget_limit: 1000,
      days: 3,
      cities: [{ key: '1017', name: 'Ghaziabad', region: 'Uttar Pradesh' }],
      age_min: 18,
      age_max: 40,
    });
  });
});

describe('what a step leaves out', () => {
  it('a file needs its link, and a poll 2 to 12 answers unless they come from an earlier step', () => {
    expect(fields('whatsapp_send', { content: 'TEXT' })).toEqual([]);
    expect(fields('whatsapp_send', { content: 'IMAGE' })).toEqual(['url']);
    expect(fields('whatsapp_send', { content: 'IMAGE', url: 'https://x' })).toEqual([]);
    expect(fields('whatsapp_send', { content: 'POLL', choices: ['One'] })).toEqual(['choices']);
    expect(fields('whatsapp_send', { content: 'POLL', choices: Array.from({ length: 13 }, (_one, i) => `A${i}`) })).toEqual(['choices']);
    expect(fields('whatsapp_send', { content: 'POLL', choices: ['Yes', 'No'] })).toEqual([]);
    expect(fields('whatsapp_send', { content: 'POLL', choices: ['{{steps.ask.answers}}'] })).toEqual([]);
  });

  it('a scheduled post needs a time, a reel a video, and a boost for visits a link', () => {
    expect(fields('social_post', { publish: 'SCHEDULE', post_type: 'REEL' })).toEqual(['scheduled_at', 'url']);
    expect(fields('social_post', { publish: 'NOW', post_type: 'FEED' })).toEqual([]);
    expect(fields('boost_create', { goal: 'TRAFFIC', budget: 600, budget_limit: 500, age_min: 40, age_max: 20 })).toEqual(['link_url', 'budget', 'age_max']);
    expect(fields('boost_create', { goal: 'REACH', budget: 500, budget_limit: 500, age_min: 18, age_max: 40 })).toEqual([]);
  });
});

describe('what is spent', () => {
  it('reads the same until a boost, its budget or the step that starts it changes', () => {
    const drawing = (budget: number) => [
      { id: 'ad', kind: 'boost_create', config: { budget } },
      { id: 'go', kind: 'tool', config: { tool: 'marketing_start_social_boost' } },
      { id: 'say', kind: 'whatsapp_send', config: { content: 'TEXT', text: String(budget) } },
    ];
    expect(spendingOf(drawing(500))).toBe(spendingOf(drawing(500)));
    expect(spendingOf(drawing(500))).not.toBe(spendingOf(drawing(900)));
    expect(spendingOf([drawing(1)[2]])).toBe('[]');
  });
});
