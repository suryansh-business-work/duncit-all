import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { makeAiReply, makeConversation } from '../mocks';

const userCtx = vi.hoisted(() => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } }));
vi.mock('@duncit/user-context', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/user-context')>()), useUserData: () => userCtx }));

import AutoReplySwitch from '../../src/pages/direct-messages/auto-reply/AutoReplySwitch';
import type { SocialChatAiReply } from '../../src/pages/inbox-page/dm.queries';
import type { SocialReplyLanguage } from '../../src/pages/direct-messages/reply-options-form';

const renderSwitch = (aiReply: Partial<SocialChatAiReply> = {}, over: { detected?: SocialReplyLanguage | null; busy?: boolean; works?: boolean } = {}) => {
  const onToggle = vi.fn(async () => over.works ?? true);
  renderWithProviders(
    <AutoReplySwitch conversation={makeConversation({ ai_reply: makeAiReply(aiReply) })} detected={over.detected ?? null} busy={over.busy ?? false} onToggle={onToggle} />
  );
  return onToggle;
};
const toggle = () => screen.getByRole('switch', { name: /auto-reply/i });
const submit = () => fireEvent.click(screen.getByTestId('reply-options-submit'));

beforeEach(() => {
  userCtx.user.roles = ['MARKETING_MANAGER'];
});

describe('switching auto-reply on', () => {
  it('asks what it goes by and the language first, with the same choice a suggestion has', async () => {
    const onToggle = renderSwitch({}, { detected: 'HINGLISH' });
    fireEvent.click(toggle());
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: /Chat history/ })).toBeChecked();
    expect(screen.getByRole('combobox', { name: /Language/ })).toHaveTextContent('Auto-detect (Hinglish)');
    fireEvent.click(screen.getByRole('radio', { name: /My prompt/ }));
    fireEvent.change(screen.getByRole('textbox', { name: /Prompt/ }), { target: { value: 'Invite them to Sunday' } });
    submit();
    await waitFor(() => expect(onToggle).toHaveBeenCalledWith(true, { basis: 'PROMPT', prompt: 'Invite them to Sunday', language: 'AUTO' }));
    await waitFor(() => expect(screen.queryByTestId('reply-options-dialog')).not.toBeInTheDocument());
  });

  it('stays off when the question is left, and keeps it open when the server refuses', async () => {
    const onToggle = renderSwitch({}, { works: false });
    fireEvent.click(toggle());
    submit();
    await waitFor(() => expect(onToggle).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('reply-options-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('reply-options-dialog')).not.toBeInTheDocument());
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('is not for somebody who does not run the team', () => {
    userCtx.user.roles = ['MARKETING_EDITOR'];
    renderSwitch();
    expect(toggle()).toBeDisabled();
  });

  it('waits while a change is on its way', () => {
    renderSwitch({}, { busy: true });
    expect(toggle()).toBeDisabled();
  });
});

describe('a chat the AI answers', () => {
  const options = { basis: 'PROMPT', prompt: 'Invite them', language: 'HINDI' } as const;

  it('is switched off at once, by anyone who works the chat', async () => {
    userCtx.user.roles = ['MARKETING_EDITOR'];
    const onToggle = renderSwitch({ enabled: true });
    expect(toggle()).toBeChecked();
    fireEvent.click(toggle());
    await waitFor(() => expect(onToggle).toHaveBeenCalledWith(false));
    expect(screen.queryByTestId('reply-options-dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('chat-auto-reply-change')).not.toBeInTheDocument();
  });

  it('says what it goes by, and changes it from what was chosen', async () => {
    const onToggle = renderSwitch({ enabled: true, options });
    expect(screen.getByText('Goes by: My prompt · Language: Hindi (हिन्दी)')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-auto-reply-change'));
    expect(screen.getByRole('dialog', { name: 'What auto-reply goes by' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Prompt/ })).toHaveValue('Invite them');
    submit();
    await waitFor(() => expect(onToggle).toHaveBeenCalledWith(true, options));
  });

  it('goes by Automation when nobody chose for this chat', () => {
    renderSwitch({ enabled: true, options: null });
    expect(screen.getByText('Goes by what Direct Messages › Automation says.')).toBeInTheDocument();
  });

  it('says why it is paused and is asked again before it goes on', async () => {
    const onToggle = renderSwitch({ enabled: true, paused: true, pause_reason: 'HUMAN_ASKED', options });
    expect(screen.getByTestId('chat-auto-reply-paused')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-auto-reply-resume'));
    // Going on writes to the person again, so it warns like the first time.
    expect(screen.getByRole('dialog', { name: 'Let the AI answer this chat?' })).toBeInTheDocument();
    submit();
    await waitFor(() => expect(onToggle).toHaveBeenCalledWith(true, options));
  });

  it('says so when it is paused for a reason that was not kept', () => {
    renderSwitch({ enabled: true, paused: true, pause_reason: null });
    expect(screen.getByTestId('chat-auto-reply-paused')).not.toBeEmptyDOMElement();
  });

  it('is not shown going by anything while it is off', () => {
    renderSwitch({ enabled: false, options });
    expect(screen.queryByTestId('chat-auto-reply-options')).not.toBeInTheDocument();
  });
});
