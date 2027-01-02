import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { dmAutomationErrorMock, dmAutomationMock, makeDmAutomation, updateDmAutomationErrorMock, updateDmAutomationMock } from '../mocks';

const notify = vi.hoisted(() => vi.fn());
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify }));
const userCtx = vi.hoisted(() => ({ user: null as { user_id: string; roles: string[] } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => userCtx,
}));

import DmAutomationPage from '../../src/pages/direct-messages/automation';
import { networkOf } from '../../src/pages/direct-messages/copy';
import { buildNav } from '../../src/config/nav';
import { DM_AUTOMATION_PATH, dmPath } from '../../src/lib/routes';

const renderPage = (mocks: MockedResponse[]) => renderWithProviders(<DmAutomationPage />, { mocks });
const toggle = (name: string) => screen.getByRole('switch', { name });
/** Saving waits for something to save. */
const save = async () => {
  const button = screen.getByTestId('dm-automation-save');
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
};

beforeEach(() => {
  vi.clearAllMocks();
  userCtx.user = { user_id: 'u1', roles: ['MARKETING_MANAGER'] };
});

describe('Direct Messages › Automation', () => {
  it('says it is loading, then shows what is kept', async () => {
    renderPage([dmAutomationMock(makeDmAutomation({ ai_reply_enabled: true, ai_reply_chat_cap: 7 }))]);
    expect(screen.getByRole('heading', { level: 1, name: 'DM automation' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByTestId('dm-automation-form')).not.toBeInTheDocument();

    expect(await screen.findByTestId('dm-automation-form')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading' })).not.toBeInTheDocument();
    expect(toggle('AI auto-reply allowed')).toBeChecked();
    expect(screen.getByRole('spinbutton', { name: /Answers per chat/ })).toHaveValue(7);
    expect(screen.getByTestId('dm-automation-save')).toBeDisabled();
  });

  it('says what the schedule and the tone decide', async () => {
    renderPage([dmAutomationMock()]);
    await screen.findByTestId('dm-automation-form');
    expect(screen.getByText('Choose whether the AI answers at any hour, only inside the times below, or only outside them.')).toBeInTheDocument();
    expect(screen.getByText('The manner the AI writes its answers in.')).toBeInTheDocument();
  });

  it('says why it cannot be read, with no form to save over it', async () => {
    renderPage([dmAutomationErrorMock('Only marketing can read this.')]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Only marketing can read this.');
    expect(screen.queryByTestId('dm-automation-form')).not.toBeInTheDocument();
  });

  it('saves exactly the settings, says so, and starts again from what the server then keeps', async () => {
    const changed = makeDmAutomation({ ai_reply_enabled: true, follow_up_hours: 6 });
    // Somebody else changed the tone meanwhile: the form shows what is kept, not what it sent.
    renderPage([dmAutomationMock(), updateDmAutomationMock(changed), dmAutomationMock({ ...changed, ai_reply_tone: 'PLAYFUL' })]);
    await screen.findByTestId('dm-automation-form');
    fireEvent.click(toggle('AI auto-reply allowed'));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Hours of quiet/ }), { target: { value: '6' } });
    await save();
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Automation saved.', 'success'));
    expect(notify).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Tone' })).toHaveTextContent('Playful'));
    expect(toggle('AI auto-reply allowed')).toBeChecked();
    expect(screen.getByTestId('dm-automation-save')).toBeDisabled();
  });

  it('says why the server refused, and keeps what was typed', async () => {
    const refused = makeDmAutomation({ ai_reply_handoff_keywords: ['STOP'] });
    const why = 'ai_reply_handoff_keywords: STOP is a stop or start keyword in Social Settings';
    renderPage([dmAutomationMock(), updateDmAutomationErrorMock(refused, why)]);
    await screen.findByTestId('dm-automation-form');
    const words = screen.getByRole('textbox', { name: 'Words that ask for a person' });
    fireEvent.change(words, { target: { value: 'stop' } });
    await save();
    await waitFor(() => expect(notify).toHaveBeenCalledWith(why, 'error'));
    expect(notify).toHaveBeenCalledTimes(1);
    expect(words).toHaveValue('stop');
    await waitFor(() => expect(screen.getByTestId('dm-automation-save')).toBeEnabled());
  });

  it.each([
    ['MARKETING_EDITOR', false],
    ['CITY_ADMIN', false],
    ['MARKETING_MANAGER', true],
    ['SUPER_ADMIN', true],
  ])('lets %s change it: %s', async (role, may) => {
    userCtx.user = { user_id: 'u2', roles: [role] };
    renderPage([dmAutomationMock()]);
    await screen.findByTestId('dm-automation-form');
    expect(screen.queryAllByTestId('dm-automation-save')).toHaveLength(may ? 1 : 0);
    expect(screen.queryAllByTestId('dm-automation-read-only')).toHaveLength(may ? 0 : 1);
    if (may) expect(toggle('AI auto-reply allowed')).toBeEnabled();
    else expect(toggle('AI auto-reply allowed')).toBeDisabled();
  });

  it('lets nobody change it until it knows who they are', async () => {
    userCtx.user = null;
    renderPage([dmAutomationMock()]);
    expect(await screen.findByTestId('dm-automation-read-only')).toBeInTheDocument();
    expect(screen.queryByTestId('dm-automation-save')).not.toBeInTheDocument();
  });

  it('is laid out in named parts', async () => {
    renderPage([dmAutomationMock()]);
    const form = within(await screen.findByTestId('dm-automation-form'));
    for (const part of ['AI auto-reply', 'Hours', 'Voice and knowledge', 'Handing over to a person', 'Follow-up', 'Chat care']) expect(form.getByText(part)).toBeInTheDocument();
  });
});

describe('the way to it', () => {
  const directMessages = (roles: string[]) =>
    buildNav(roles, [{ platform: 'INSTAGRAM', enabled: true, unread: 0 }]).find((item) => item.labelKey === 'shell.nav.directMessages')?.children ?? [];

  it.each([['MARKETING_MANAGER'], ['MARKETING_EDITOR'], ['MARKETING_READER']])('is the last of Direct Messages in the sidebar of a %s, who may read it', (role) => {
    expect(directMessages([role]).at(-1)).toMatchObject({ labelKey: 'shell.nav.dmAutomation', to: '/dms/automation' });
  });

  it('is an address of its own, never a network’s', () => {
    expect(DM_AUTOMATION_PATH).toBe('/dms/automation');
    expect(networkOf('automation')).toBeNull();
    const networks = (['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'] as const).map((platform) => dmPath(platform));
    expect(networks).not.toContain(DM_AUTOMATION_PATH);
  });
});
