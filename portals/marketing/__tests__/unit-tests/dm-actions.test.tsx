import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentNode } from 'graphql';
import { renderHook } from '@testing-library/react';
import { mutationOf, resetApollo, setMutationBusy } from '../mocks/reel-apollo-mock';
import { makeThread } from '../mocks';

const notify = vi.hoisted(() => vi.fn());
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify }));
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../mocks/reel-apollo-mock')).hooks,
}));

import { useConversationActions } from '../../src/pages/inbox-page/dms/useConversationActions';
import {
  ANALYSE_SOCIAL_CONVERSATION,
  MAP_SOCIAL_CONVERSATION,
  REFRESH_SOCIAL_PARTICIPANT,
  SCORE_SOCIAL_CONVERSATION,
  SET_SOCIAL_AUTO_REPLY,
  UNMAP_SOCIAL_CONVERSATION,
  type SocialChatProfileOutcome,
} from '../../src/pages/inbox-page/dm.queries';

const THREAD = makeThread({}, { id: 'dm1' });

const renderActions = () => {
  const onChanged = vi.fn();
  const { result } = renderHook(() => useConversationActions('dm1', onChanged));
  return { actions: result.current, onChanged };
};

beforeEach(() => {
  resetApollo();
  notify.mockReset();
});

describe('mapping a chat to a lead', () => {
  const input = { type: 'VENUE_LEAD', lead_id: 'v1', update_social: true } as const;

  it.each([
    ['ADDED', 'Chat mapped. Their profile was added to the lead.'],
    ['ALREADY_THERE', 'Chat mapped. Their profile was already on the lead.'],
    ['NO_PROFILE', 'Chat mapped. The network gave no username, so no profile was added to the lead.'],
    ['NOT_KEPT', 'Chat mapped. A WhatsApp lead keeps no social profile.'],
    ['FULL', 'Chat mapped. The lead already has the most social links it can keep, so their profile was not added.'],
    [null, 'Chat mapped.'],
  ] as const satisfies readonly (readonly [SocialChatProfileOutcome | null, string])[])('says what became of the profile: %s', async (social, words) => {
    mutationOf(MAP_SOCIAL_CONVERSATION).mockResolvedValue({ data: { mapSocialConversation: { social, thread: THREAD } } });
    const { actions, onChanged } = renderActions();
    await expect(actions.map(input)).resolves.toBe(true);
    expect(mutationOf(MAP_SOCIAL_CONVERSATION)).toHaveBeenCalledWith({ variables: { input: { ...input, conversation_id: 'dm1' } } });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(words, 'success');
    // The pane is handed the thread, not what came round it.
    expect(onChanged).toHaveBeenCalledWith(THREAD);
  });

  it('says why it was refused, and changes nothing', async () => {
    mutationOf(MAP_SOCIAL_CONVERSATION).mockRejectedValue(new Error('This lead does not exist.'));
    const { actions, onChanged } = renderActions();
    await expect(actions.map(input)).resolves.toBe(false);
    expect(notify).toHaveBeenCalledWith('This lead does not exist.', 'error');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('says nothing when nothing came back', async () => {
    mutationOf(MAP_SOCIAL_CONVERSATION).mockResolvedValue({ data: null });
    const { actions, onChanged } = renderActions();
    await expect(actions.map(input)).resolves.toBe(false);
    expect(notify).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });
});

type Actions = ReturnType<typeof useConversationActions>;

describe.each([
  ['unmapping it', UNMAP_SOCIAL_CONVERSATION, 'unmapSocialConversation', (actions: Actions) => actions.unmap(), 'Mapping removed.'],
  ['refreshing the person', REFRESH_SOCIAL_PARTICIPANT, 'refreshSocialParticipant', (actions: Actions) => actions.refreshPerson(), 'Photo and name refreshed.'],
  ['reading how they feel', ANALYSE_SOCIAL_CONVERSATION, 'analyseSocialConversation', (actions: Actions) => actions.analyse(), 'Sentiment read.'],
  ['scoring it', SCORE_SOCIAL_CONVERSATION, 'scoreSocialConversation', (actions: Actions) => actions.score(), 'Chat scored.'],
] as const satisfies readonly (readonly [string, DocumentNode, string, (actions: Actions) => Promise<boolean>, string])[])('%s', (_name, document, field, run, words) => {
  it('asks for this chat, says so and hands the thread on', async () => {
    mutationOf(document).mockResolvedValue({ data: { [field]: THREAD } });
    const { actions, onChanged } = renderActions();
    await expect(run(actions)).resolves.toBe(true);
    expect(mutationOf(document)).toHaveBeenCalledWith({ variables: { id: 'dm1' } });
    expect(notify).toHaveBeenCalledWith(words, 'success');
    expect(onChanged).toHaveBeenCalledWith(THREAD);
  });

  it('says why it was refused, and hands nothing on', async () => {
    mutationOf(document).mockRejectedValue(new Error('Instagram did not answer.'));
    const { actions, onChanged } = renderActions();
    await expect(run(actions)).resolves.toBe(false);
    expect(notify).toHaveBeenCalledWith('Instagram did not answer.', 'error');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('is quiet when nothing came back', async () => {
    mutationOf(document).mockResolvedValue({ data: null });
    const { actions, onChanged } = renderActions();
    await expect(run(actions)).resolves.toBe(false);
    expect(notify).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('letting the AI answer it', () => {
  const options = { basis: 'PROMPT', prompt: 'Invite them.', language: 'HINGLISH' } as const;

  it('switches it on with what it goes by', async () => {
    mutationOf(SET_SOCIAL_AUTO_REPLY).mockResolvedValue({ data: { setSocialAutoReply: THREAD } });
    const { actions, onChanged } = renderActions();
    await expect(actions.setAutoReply(true, options)).resolves.toBe(true);
    expect(mutationOf(SET_SOCIAL_AUTO_REPLY)).toHaveBeenCalledWith({ variables: { id: 'dm1', enabled: true, options } });
    expect(notify).toHaveBeenCalledWith('AI auto-reply is on for this chat.', 'success');
    expect(onChanged).toHaveBeenCalledWith(THREAD);
  });

  it('switches it off without touching what was chosen', async () => {
    mutationOf(SET_SOCIAL_AUTO_REPLY).mockResolvedValue({ data: { setSocialAutoReply: THREAD } });
    await renderActions().actions.setAutoReply(false);
    expect(mutationOf(SET_SOCIAL_AUTO_REPLY)).toHaveBeenCalledWith({ variables: { id: 'dm1', enabled: false } });
    expect(notify).toHaveBeenCalledWith('AI auto-reply is off for this chat.', 'success');
  });

  it('says why it may not', async () => {
    mutationOf(SET_SOCIAL_AUTO_REPLY).mockRejectedValue(new Error('Only a marketing manager can switch this on.'));
    const { actions, onChanged } = renderActions();
    await expect(actions.setAutoReply(true, options)).resolves.toBe(false);
    expect(notify).toHaveBeenCalledWith('Only a marketing manager can switch this on.', 'error');
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('what is under way', () => {
  it.each([
    ['analysing', ANALYSE_SOCIAL_CONVERSATION],
    ['refreshing', REFRESH_SOCIAL_PARTICIPANT],
    ['switching', SET_SOCIAL_AUTO_REPLY],
    ['mapping', MAP_SOCIAL_CONVERSATION],
    ['mapping', UNMAP_SOCIAL_CONVERSATION],
    ['scoring', SCORE_SOCIAL_CONVERSATION],
  ] as const)('is told apart: %s holds only its own buttons', (flag, document) => {
    setMutationBusy(document, true);
    const { actions } = renderActions();
    const flags = ['busy', 'scoring', 'suggesting', 'analysing', 'refreshing', 'switching', 'mapping'] as const;
    expect(flags.filter((name) => actions[name])).toEqual([flag]);
  });
});
