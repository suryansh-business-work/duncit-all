import { MAX_TAKEOVER_HOURS } from '../../automation.model';
import { BotChatStateModel, BotEventModel } from '../../bot/bot.model';
import { BOT_ECHO_MS, chatState, isQuiet, noteBotSent, noteHuman, pauseChat, releaseChat, type ChatRef } from '../../bot/bot.state';

const HOUR = 60 * 60_000;
const ref: ChatRef = { provider: 'OPENWA', account_key: 'acc1', contact_key: '919876543210' };
const now = new Date('2026-12-05T12:00:00.000Z');
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * HOUR);
const hoursAhead = (hours: number) => new Date(now.getTime() + hours * HOUR);

describe('chatState', () => {
  it('is null for a chat nothing has happened in, and the stored state once something has', async () => {
    expect(await chatState(ref)).toBeNull();

    await noteBotSent(ref, now);

    const state = await chatState(ref);
    expect(state).toEqual(expect.objectContaining({ ...ref, bot_at: now, human_at: null, paused_until: null, pause_reason: '' }));
  });

  it('keeps each chat apart: another number or contact has its own state', async () => {
    await noteBotSent(ref, now);
    expect(await chatState({ ...ref, account_key: 'acc2' })).toBeNull();
    expect(await chatState({ ...ref, contact_key: '447700900123' })).toBeNull();
    expect(await chatState({ ...ref, provider: 'AISENSY' })).toBeNull();
  });
});

describe('isQuiet', () => {
  it('is never quiet for a chat with no state', () => {
    expect(isQuiet(null, 4, now)).toBe(false);
  });

  it('is quiet while a pause lasts, even for a bot that ignores people', () => {
    expect(isQuiet({ human_at: null, paused_until: hoursAhead(1) }, 0, now)).toBe(true);
  });

  it('is not quiet once the pause has passed and nobody wrote', () => {
    expect(isQuiet({ human_at: null, paused_until: hoursAgo(1) }, 4, now)).toBe(false);
  });

  it('ignores a person writing when the bot takes over for 0 hours', () => {
    expect(isQuiet({ human_at: hoursAgo(0.1), paused_until: null }, 0, now)).toBe(false);
  });

  it('is quiet within the takeover window after a person wrote, and not after it', () => {
    expect(isQuiet({ human_at: hoursAgo(3.9), paused_until: null }, 4, now)).toBe(true);
    expect(isQuiet({ human_at: hoursAgo(4), paused_until: null }, 4, now)).toBe(false);
    expect(isQuiet({ human_at: hoursAgo(5), paused_until: null }, 4, now)).toBe(false);
  });

  it('defaults to the current time', () => {
    expect(isQuiet({ human_at: new Date(Date.now() - 60_000), paused_until: null }, 1)).toBe(true);
  });
});

describe('noteBotSent', () => {
  it('upserts the time of the last bot send without touching the rest', async () => {
    await BotChatStateModel.create({ ...ref, human_at: hoursAgo(1) });
    await noteBotSent(ref, now);
    const state = await chatState(ref);
    expect(state?.bot_at).toEqual(now);
    expect(state?.human_at).toEqual(hoursAgo(1));
    expect(await BotChatStateModel.countDocuments()).toBe(1);
  });

  it('gives an echo window of 30 seconds', () => {
    expect(BOT_ECHO_MS).toBe(30_000);
  });
});

describe('noteHuman', () => {
  it('records when a person wrote and logs the takeover', async () => {
    await noteHuman(ref, 'Typed on the phone', now);

    expect((await chatState(ref))?.human_at).toEqual(now);
    const events = await BotEventModel.find().lean();
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual(expect.objectContaining({ ...ref, type: 'TAKEOVER', reason: 'PERSON_WROTE', detail: 'Typed on the phone' }));
    expect(isQuiet(await chatState(ref), 4, hoursAhead(1))).toBe(true);
  });
});

describe('pauseChat', () => {
  it('pauses the chat for the hours asked and logs until when', async () => {
    const until = await pauseChat(ref, 3, 'Handover to sales', now);

    expect(until).toEqual(hoursAhead(3));
    const state = await chatState(ref);
    expect(state?.paused_until).toEqual(until);
    expect(state?.pause_reason).toBe('Handover to sales');
    const event = await BotEventModel.findOne().lean();
    expect(event).toEqual(expect.objectContaining({ type: 'TAKEOVER', reason: 'PAUSED', detail: `Handover to sales — until ${until.toISOString()}` }));
  });

  it('pauses for at least one hour and at most the takeover limit', async () => {
    expect(await pauseChat(ref, 0, 'too short', now)).toEqual(hoursAhead(1));
    expect(await pauseChat(ref, -5, 'negative', now)).toEqual(hoursAhead(1));
    expect(await pauseChat(ref, MAX_TAKEOVER_HOURS + 100, 'too long', now)).toEqual(hoursAhead(MAX_TAKEOVER_HOURS));
  });

  it('keeps at most 200 characters of the reason', async () => {
    await pauseChat(ref, 2, 'r'.repeat(250), now);
    expect((await chatState(ref))?.pause_reason).toBe('r'.repeat(200));
  });
});

describe('the clock', () => {
  it('stamps sends, person messages and pauses with the current time when none is given', async () => {
    const before = Date.now();
    await noteBotSent(ref);
    await noteHuman(ref, 'From the CRM');
    const until = await pauseChat(ref, 2, 'Handover');
    const after = Date.now();

    const state = await chatState(ref);
    for (const at of [state?.bot_at, state?.human_at]) {
      expect(at?.getTime()).toBeGreaterThanOrEqual(before);
      expect(at?.getTime()).toBeLessThanOrEqual(after);
    }
    expect(until.getTime()).toBeGreaterThanOrEqual(before + 2 * HOUR);
    expect(until.getTime()).toBeLessThanOrEqual(after + 2 * HOUR);
  });
});

describe('releaseChat', () => {
  it('is false and logs nothing for a chat with no state', async () => {
    expect(await releaseChat(ref, 'asha@duncit.com')).toBe(false);
    expect(await BotEventModel.countDocuments()).toBe(0);
  });

  it('clears the pause and the last person message, and logs who handed it back', async () => {
    await BotChatStateModel.create({ ...ref, human_at: hoursAgo(1), paused_until: hoursAhead(5), pause_reason: 'Handover', bot_at: hoursAgo(2) });

    expect(await releaseChat(ref, 'asha@duncit.com')).toBe(true);

    const state = await chatState(ref);
    expect(state).toEqual(expect.objectContaining({ human_at: null, paused_until: null, pause_reason: '', bot_at: hoursAgo(2) }));
    expect(isQuiet(state, 4, now)).toBe(false);
    const event = await BotEventModel.findOne().lean();
    expect(event).toEqual(expect.objectContaining({ ...ref, type: 'RELEASED', detail: 'Handed back to the bots by asha@duncit.com' }));
  });

  it('names "someone" when the caller is not known', async () => {
    await BotChatStateModel.create({ ...ref, paused_until: hoursAhead(1) });
    await releaseChat(ref, '');
    expect((await BotEventModel.findOne().lean())?.detail).toBe('Handed back to the bots by someone');
  });
});
