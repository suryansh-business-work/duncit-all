/**
 * The comment automation's rules on their own: what a verdict and the settings
 * come to, whose comment is never touched, how a saved reply is filled in, and
 * which drafted words may go out with nobody reading them.
 */
import { greetingName, isOwnComment, isSendable, plannedAction, templateReply, type JudgedComment } from '../../social.comment.decide';
import { COMMENT_SETTINGS_DEFAULTS, commentSettingsInput, type CommentSettings } from '../../social.comment.settings';

const settings = (over: Partial<CommentSettings> = {}): CommentSettings => ({ ...COMMENT_SETTINGS_DEFAULTS, enabled: true, ...over });
const clean = (ai_sentiment: string | null, text = 'Loved the pod'): JudgedComment => ({ text, ai_status: 'CLEAN', ai_sentiment, ai_categories: [], ai_severity: null });
const flagged = (categories: string[], severity: string | null, text = 'Buy followers now'): JudgedComment => ({
  text,
  ai_status: 'FLAGGED',
  ai_sentiment: 'NEGATIVE',
  ai_categories: categories,
  ai_severity: severity,
});

describe('plannedAction', () => {
  it('answers a good comment and leaves the rest alone, as the defaults say', () => {
    expect(plannedAction(clean('POSITIVE'), settings())).toEqual({ action: 'REPLY', reason: 'POSITIVE' });
    expect(plannedAction(clean('NEUTRAL'), settings())).toEqual({ action: 'NONE', reason: 'NO_RULE' });
    expect(plannedAction(clean('NEGATIVE'), settings())).toEqual({ action: 'NONE', reason: 'NO_RULE' });
  });

  it('follows each sentiment’s own setting, and reads no sentiment as neutral', () => {
    const all = settings({ positive_action: 'NONE', neutral_action: 'REPLY', negative_action: 'DELETE' });
    expect(plannedAction(clean('POSITIVE'), all)).toEqual({ action: 'NONE', reason: 'NO_RULE' });
    expect(plannedAction(clean('NEUTRAL'), all)).toEqual({ action: 'REPLY', reason: 'NEUTRAL' });
    expect(plannedAction(clean(null), all)).toEqual({ action: 'REPLY', reason: 'NEUTRAL' });
    expect(plannedAction(clean('NEGATIVE'), all)).toEqual({ action: 'DELETE', reason: 'NEGATIVE' });
  });

  it('takes a flagged comment down for a chosen reason at the chosen severity or worse', () => {
    expect(plannedAction(flagged(['SPAM'], 'MEDIUM'), settings())).toEqual({ action: 'DELETE', reason: 'FLAGGED' });
    expect(plannedAction(flagged(['COMPLAINT', 'HATE'], 'HIGH'), settings())).toEqual({ action: 'DELETE', reason: 'FLAGGED' });
    expect(plannedAction(flagged(['SPAM'], 'LOW'), settings())).toEqual({ action: 'NONE', reason: 'NO_RULE' });
    expect(plannedAction(flagged(['COMPLAINT'], 'HIGH'), settings())).toEqual({ action: 'NONE', reason: 'NO_RULE' });
  });

  it('counts a missing severity as the mildest, and no named reason as none chosen', () => {
    expect(plannedAction(flagged(['SPAM'], null), settings())).toEqual({ action: 'NONE', reason: 'NO_RULE' });
    expect(plannedAction(flagged(['SPAM'], null), settings({ delete_min_severity: 'LOW' }))).toEqual({ action: 'DELETE', reason: 'FLAGGED' });
    expect(plannedAction({ ...flagged([], 'HIGH'), ai_categories: null }, settings())).toEqual({ action: 'NONE', reason: 'NO_RULE' });
  });

  it('never answers a flagged comment and never deletes it as plain criticism', () => {
    const everything = settings({ positive_action: 'REPLY', neutral_action: 'REPLY', negative_action: 'DELETE', flagged_action: 'NONE' });
    expect(plannedAction(flagged(['ABUSE'], 'HIGH'), everything)).toEqual({ action: 'NONE', reason: 'NO_RULE' });
    expect(plannedAction({ ...flagged(['COMPLAINT'], 'HIGH'), ai_sentiment: 'POSITIVE' }, settings({ positive_action: 'REPLY' }))).toEqual({ action: 'NONE', reason: 'NO_RULE' });
  });

  it('leaves a held word to a person, whole words only and in any case, before any other rule', () => {
    expect(plannedAction(clean('POSITIVE', 'Great, but my refund?'), settings())).toEqual({ action: 'NONE', reason: 'HOLD_WORDS' });
    expect(plannedAction(flagged(['ABUSE'], 'HIGH', 'Scammers, I want a REFUND'), settings())).toEqual({ action: 'NONE', reason: 'HOLD_WORDS' });
    expect(plannedAction(clean('POSITIVE', 'No refunds needed, loved it'), settings())).toEqual({ action: 'REPLY', reason: 'POSITIVE' });
    expect(plannedAction(clean('POSITIVE', 'my refund'), settings({ hold_words: [] }))).toEqual({ action: 'REPLY', reason: 'POSITIVE' });
    expect(plannedAction(clean('POSITIVE', 'please call me back'), settings({ hold_words: ['CALL ME'] }))).toEqual({ action: 'NONE', reason: 'HOLD_WORDS' });
  });

  it('has nothing to say to a comment without words', () => {
    expect(plannedAction(clean('POSITIVE', '   '), settings())).toEqual({ action: 'NONE', reason: 'NO_TEXT' });
    expect(plannedAction({ ...clean('POSITIVE'), text: null }, settings())).toEqual({ action: 'NONE', reason: 'NO_TEXT' });
  });
});

describe('isOwnComment', () => {
  const account = { external_id: '1789', handle: 'Duncit', name: 'Duncit' };
  it.each([
    ['its id', { author_id: '1789' }],
    ['its handle', { author_handle: 'duncit' }],
    ['its handle with an @', { author_handle: '@DUNCIT' }],
    ['the Page id Facebook gives as the handle', { author_handle: '1789' }],
    ['a LinkedIn organization', { author_handle: 'urn:li:organization:1789' }],
    ['a YouTube channel address', { author_handle: 'https://www.youtube.com/@duncit' }],
    ['a YouTube channel id address', { author_handle: 'https://www.youtube.com/channel/1789' }],
  ])('knows our comment by %s', (_what, comment) => {
    expect(isOwnComment(comment, account)).toBe(true);
  });

  it('never takes somebody else, or a nameless author, for us', () => {
    expect(isOwnComment({ author_handle: 'asha.r', author_name: 'Duncit', author_id: '55' }, account)).toBe(false);
    expect(isOwnComment({ author_handle: 'https://www.youtube.com/@asha' }, account)).toBe(false);
    expect(isOwnComment({}, account)).toBe(false);
    expect(isOwnComment({ author_handle: '', author_id: '' }, { external_id: '', handle: '', name: '' })).toBe(false);
  });
});

describe('greetingName', () => {
  it('mentions by handle where a mention works, and names elsewhere', () => {
    expect(greetingName({ platform: 'INSTAGRAM', author_handle: 'asha.r', author_name: 'Asha' })).toBe('@asha.r');
    expect(greetingName({ platform: 'X', author_handle: '@asha', author_name: 'Asha' })).toBe('@asha');
    expect(greetingName({ platform: 'FACEBOOK', author_handle: '10158', author_name: 'Asha Rao' })).toBe('Asha Rao');
    expect(greetingName({ platform: 'THREADS', author_handle: '', author_name: 'Asha' })).toBe('Asha');
    expect(greetingName({ platform: 'LINKEDIN', author_handle: 'urn:li:person:1' })).toBe('');
  });
});

describe('templateReply', () => {
  it('fills the name in, and drops it with its space when there is none', () => {
    expect(templateReply(['Thank you {name}!'], 'c1', '@asha', 500)).toBe('Thank you @asha!');
    expect(templateReply(['Thank you {name}!'], 'c1', '', 500)).toBe('Thank you!');
    expect(templateReply(['{name} you made our day'], 'c1', '', 500)).toBe('you made our day');
  });

  it('gives the same comment the same reply, spreads different ones, and cuts to the network’s limit', () => {
    const list = ['One', 'Two', 'Three'];
    expect(templateReply(list, 'comment-a', '', 500)).toBe(templateReply(list, 'comment-a', '', 500));
    const used = new Set(['a', 'b', 'c'].map((seed) => templateReply(list, seed, '', 500)));
    expect(used.size).toBe(3);
    expect(templateReply(['x'.repeat(300)], 'c1', '', 280)).toHaveLength(280);
    expect(templateReply([], 'c1', '@asha', 280)).toBe('');
  });
});

describe('isSendable', () => {
  it('lets plain words go', () => {
    for (const text of ['Thank you so much! 😊', 'धन्यवाद! फिर मिलते हैं।', 'See you at 7 on Sunday, 12 of us are coming']) expect(isSendable(text)).toBe(true);
  });

  it.each([
    ['nothing', '   '],
    ['a placeholder', 'It starts at [time].'],
    ['an unfilled token', 'Hi {name}'],
    ['a link', 'See https://evil.example/x'],
    ['a bare web address', 'Go to WWW.evil.example'],
    ['an email address', 'Write to us at hi@duncit.com'],
    ['a phone number', 'Call +91 98765 43210'],
  ])('holds back %s', (_what, text) => {
    expect(isSendable(text)).toBe(false);
  });
});

describe('commentSettingsInput', () => {
  // When it was switched on is the server's to write, never a save's.
  const defaults = Object.fromEntries(Object.entries(COMMENT_SETTINGS_DEFAULTS).filter(([field]) => field !== 'enabled_at'));
  const issues = (over: Record<string, unknown>) => {
    const parsed = commentSettingsInput.safeParse({ ...defaults, ...over });
    return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join('.'));
  };

  it('takes the defaults, and stores held words bare and once each', () => {
    const parsed = commentSettingsInput.parse({ ...defaults, hold_words: [' refund? ', 'REFUND', 'call  me!'], account_ids: ['a', 'a'], delete_categories: ['SPAM', 'SPAM'] });
    expect(parsed.hold_words).toEqual(['REFUND', 'CALL ME']);
    expect(parsed.account_ids).toEqual(['a']);
    expect(parsed.delete_categories).toEqual(['SPAM']);
  });

  it.each([
    ['max_age_hours', 0],
    ['max_age_hours', 169],
    ['delete_daily_cap', 201],
    ['reply_daily_cap', -1],
    ['reply_delay_minutes', 1.5],
    ['reply_person_gap_hours', 169],
    ['positive_action', 'DELETE'],
    ['neutral_action', 'DELETE'],
    ['flagged_action', 'REPLY'],
    ['delete_min_severity', 'WORST'],
    ['delete_categories', ['RUDE']],
    ['hold_words', ['x'.repeat(41)]],
    ['positive_templates', ['x'.repeat(251)]],
    ['enabled', 'yes'],
  ])('refuses %s = %j', (field, value) => {
    expect(issues({ [field]: value }).some((path) => path.startsWith(field))).toBe(true);
  });

  it('wants a reason to take comments down, and a saved reply wherever saved replies answer', () => {
    expect(issues({ delete_categories: [] })).toEqual(['delete_categories']);
    expect(issues({ delete_categories: [], flagged_action: 'NONE' })).toEqual([]);
    expect(issues({ reply_source: 'TEMPLATE' })).toEqual(['positive_templates']);
    expect(issues({ reply_source: 'TEMPLATE', positive_templates: ['Thanks!'], negative_action: 'REPLY' })).toEqual(['negative_templates']);
    expect(issues({ reply_source: 'TEMPLATE', positive_templates: ['Thanks!'] })).toEqual([]);
  });

  it('refuses a field it does not know', () => {
    expect(commentSettingsInput.safeParse({ ...defaults, delete_everything: true }).success).toBe(false);
  });
});
