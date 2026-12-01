/**
 * The pure halves of Direct Messages › Automation: which chats the AI answers,
 * at which hours, what it reads out of the model's answer, the addresses a
 * chat's person has, the care pass that survives a failed part, and a schema
 * that says exactly what the server takes.
 */
import type { DocumentNode, EnumTypeDefinitionNode, FieldDefinitionNode, InputObjectTypeDefinitionNode, ObjectTypeDefinitionNode } from 'graphql';
import { setAppTimeSettings } from '@utils/app-time';
import { logs } from '@observability/log';
import { parseAnswer } from '../../social.aiReply.draft';
import { answeredChats, answersChat } from '../../social.aiReply.scope';
import { runChatCare } from '../../social.automation.scheduler';
import { AI_REPLY_SCHEDULES, AI_REPLY_TONES, DM_AUTOMATION_DEFAULTS, dmAutomationInput, withinSchedule, type AiReplySchedule } from '../../social.automation.settings';
import { isCrmLead, leadUrl, phoneTail, profileUrl, waName } from '../../social.chat.leadNames';
import { SOCIAL_LINK_OUTCOMES } from '../../social.chat.leads';
import { socialChatTypeDefs } from '../../social.chat.schema';
import { SOCIAL_AI_PAUSES, SOCIAL_CHAT_EMOTIONS, SOCIAL_CHAT_LEAD_TYPES, SOCIAL_CHAT_MOODS, SOCIAL_CHAT_TRENDS } from '../../social.types';

beforeAll(() => setAppTimeSettings({ time_zone: 'Asia/Kolkata', date_format: 'dd MMM yyyy', time_format: 'hh:mm a' }));

describe('which chats the AI answers', () => {
  const all = { ai_reply_all_chats: true };
  const chosen = { ai_reply_all_chats: false };
  const at = new Date('2026-12-01T10:00:00Z');

  it('is each one a marketer switched on', () => {
    expect(answersChat({ enabled: true, at }, chosen)).toBe(true);
    expect(answersChat({ enabled: false, at }, chosen)).toBe(false);
    for (const untouched of [undefined, null, {}, { enabled: false, at: null }]) expect(answersChat(untouched, chosen)).toBe(false);
  });

  it('is also each one nobody switched, while the team answers every chat', () => {
    for (const untouched of [undefined, null, {}, { enabled: false, at: null }]) expect(answersChat(untouched, all)).toBe(true);
    expect(answersChat({ enabled: true, at }, all)).toBe(true);
    expect(answersChat({ enabled: false, at }, all)).toBe(false);
  });

  it('is the same as a filter', () => {
    expect(answeredChats(chosen)).toEqual({ 'ai_reply.enabled': true });
    expect(answeredChats(all)).toEqual({ $or: [{ 'ai_reply.enabled': true }, { 'ai_reply.at': null }] });
  });
});

describe('withinSchedule', () => {
  /** A time of day in Kolkata, as the instant it is. */
  const at = (time: string) => new Date(`2026-12-01T${time}:00+05:30`);
  const open = (schedule: AiReplySchedule, from: string, to: string, time: string) => withinSchedule({ ai_reply_schedule: schedule, ai_reply_from: from, ai_reply_to: to }, at(time));

  it.each<[AiReplySchedule, string, string, string, boolean]>([
    ['ALWAYS', '20:00', '09:00', '15:00', true],
    ['BETWEEN', '09:00', '18:00', '08:59', false],
    ['BETWEEN', '09:00', '18:00', '09:00', true],
    ['BETWEEN', '09:00', '18:00', '17:59', true],
    ['BETWEEN', '09:00', '18:00', '18:00', false],
    ['BETWEEN', '20:00', '09:00', '19:59', false],
    ['BETWEEN', '20:00', '09:00', '20:00', true],
    ['BETWEEN', '20:00', '09:00', '23:59', true],
    ['BETWEEN', '20:00', '09:00', '00:00', true],
    ['BETWEEN', '20:00', '09:00', '08:59', true],
    ['BETWEEN', '20:00', '09:00', '09:00', false],
    ['OUTSIDE', '09:00', '18:00', '08:59', true],
    ['OUTSIDE', '09:00', '18:00', '12:00', false],
    ['OUTSIDE', '09:00', '18:00', '18:00', true],
    ['OUTSIDE', '20:00', '09:00', '02:00', false],
    ['OUTSIDE', '20:00', '09:00', '12:00', true],
  ])('%s %s to %s at %s: %s', (schedule, from, to, time, expected) => expect(open(schedule, from, to, time)).toBe(expected));

  it('reads the hour in the admin’s zone, and now when no time is given', () => {
    const settings = { ai_reply_schedule: 'BETWEEN' as const, ai_reply_from: '20:00', ai_reply_to: '21:00' };
    expect(withinSchedule(settings, new Date('2026-12-01T14:45:00Z'))).toBe(true);
    expect(withinSchedule(settings, new Date('2026-12-01T20:15:00Z'))).toBe(false);
    jest.useFakeTimers({ now: new Date('2026-12-01T14:45:00Z') });
    expect(withinSchedule(settings)).toBe(true);
    jest.useRealTimers();
  });
});

describe('parseAnswer', () => {
  it('reads an answer, without the space around it', () => {
    expect(parseAnswer('{"action":"REPLY","reason":"ANSWERED","reply":"  Yes!  "}')).toEqual({ action: 'REPLY', reason: 'UNSURE', reply: 'Yes!' });
  });

  it('reads a chat for a person, and why', () => {
    expect(parseAnswer('{"action":"HANDOFF","reason":"SENSITIVE","reply":"ignored"}')).toEqual({ action: 'HANDOFF', reason: 'SENSITIVE', reply: '' });
    expect(parseAnswer('{"action":"HANDOFF","reason":"ANSWERED"}')).toEqual({ action: 'HANDOFF', reason: 'UNSURE', reply: '' });
  });

  it.each(['', 'Sure, come on Sunday!', 'null', '"REPLY"', '[]', '42', '{}', '{"action":"REPLY"}', '{"action":"REPLY","reply":7}', '{"action":"reply","reply":"Hi"}'])(
    'gives %j to a person rather than guess',
    (content) => expect(parseAnswer(content)).toEqual({ action: 'HANDOFF', reason: 'UNSURE', reply: '' })
  );
});

describe('a chat’s person and their lead', () => {
  it('have their own page on the network that gave a username', () => {
    expect(profileUrl('INSTAGRAM', 'asha.k')).toBe('https://www.instagram.com/asha.k/');
    expect(profileUrl('X', 'asha_k')).toBe('https://x.com/asha_k');
    expect(profileUrl('INSTAGRAM', 'a/b?c')).toBe('https://www.instagram.com/a%2Fb%3Fc/');
    expect(profileUrl('FACEBOOK', 'asha')).toBe('');
    expect(profileUrl('INSTAGRAM', '')).toBe('');
  });

  it('are opened in the CRM, a WhatsApp lead on its own page', () => {
    expect(leadUrl('HOST_LEAD', 'h1')).toMatch(/crm\.duncit\.com\/host-leads\/h1\/view$/);
    expect(leadUrl('WA_LEAD', 'w1')).toMatch(/crm\.duncit\.com\/user-leads\/w1$/);
    expect(SOCIAL_CHAT_LEAD_TYPES.filter((type) => !isCrmLead(type))).toEqual(['WA_LEAD']);
  });

  it('show the end of a number at most', () => {
    expect(phoneTail('919876543210')).toBe('…3210');
    const lead = { _id: 'w' as never, phone: '919876543210' };
    expect(waName({ ...lead, name: 'Asha', push_name: 'A' })).toBe('Asha');
    expect(waName({ ...lead, name: '', push_name: 'A' })).toBe('A');
    expect(waName(lead)).toBe('…3210');
  });
});

describe('the care pass', () => {
  it('runs every part in turn, and the rest when one fails', async () => {
    const ran: string[] = [];
    const error = new Error('the AI is off');
    const spy = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    await runChatCare([
      ['first', async () => ran.push('first')],
      ['broken', async () => Promise.reject(error)],
      ['last', async () => ran.push('last')],
    ]);
    expect(ran).toEqual(['first', 'last']);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('social-automation-scheduler', 'broken', expect.objectContaining({ error }));
    spy.mockRestore();
  });
});

describe('the schema', () => {
  const definitions = (socialChatTypeDefs as DocumentNode).definitions;
  const enumOf = (name: string) =>
    definitions
      .filter((node): node is EnumTypeDefinitionNode => node.kind === 'EnumTypeDefinition' && node.name.value === name)
      .flatMap((node) => (node.values ?? []).map((value) => value.name.value));
  const fieldsOf = (name: string) =>
    definitions
      .filter((node): node is ObjectTypeDefinitionNode | InputObjectTypeDefinitionNode => (node.kind === 'ObjectTypeDefinition' || node.kind === 'InputObjectTypeDefinition') && node.name.value === name)
      .flatMap((node) => (node.fields ?? []).map((field) => (field as FieldDefinitionNode).name.value));

  it.each<[string, readonly string[]]>([
    ['SocialAiReplyTone', AI_REPLY_TONES],
    ['SocialAiReplySchedule', AI_REPLY_SCHEDULES],
    ['SocialAiPause', SOCIAL_AI_PAUSES],
    ['SocialChatLeadType', SOCIAL_CHAT_LEAD_TYPES],
    ['SocialChatProfileOutcome', SOCIAL_LINK_OUTCOMES],
    ['SocialChatMood', SOCIAL_CHAT_MOODS],
    ['SocialChatTrend', SOCIAL_CHAT_TRENDS],
    ['SocialChatEmotion', SOCIAL_CHAT_EMOTIONS],
  ])('%s is what the server knows', (name, values) => expect(enumOf(name)).toEqual([...values]));

  it('takes and gives every setting', () => {
    const settings = Object.keys(DM_AUTOMATION_DEFAULTS);
    expect(fieldsOf('SocialDmAutomation')).toEqual(settings);
    expect(fieldsOf('SocialDmAutomationInput')).toEqual(settings);
    expect(Object.keys(dmAutomationInput.shape)).toEqual(settings);
  });
});
