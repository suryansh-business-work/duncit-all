/**
 * The composer inside its page: speech joins the draft, a change of model or
 * effort is saved to the open conversation and said when it was not, and the
 * page stands before the bootstrap arrives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { notifyError } from '@duncit/dialogs';
import { liveStore } from '../../src/components/ChatStream';
import { INTEL_COUNTS, INTEL_THREAD, INTEL_UPDATE_CONVERSATION } from '../../src/graphql/chat';
import ChatPage from '../../src/pages/chat';
import Composer from '../../src/pages/chat/composer/Composer';
import { bootstrap, modelView, renderWithProviders } from '../testkit';

const boot = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../src/components/IntelBootstrap', () => ({ useBootstrap: () => ({ data: boot.value, loading: false, error: null, refetch: vi.fn() }) }));
vi.mock('../../src/pages/chat/composer/MicButton', () => ({
  default: ({ onText }: { onText: (text: string) => void }) => (
    <button type="button" onClick={() => onText('and this week')}>
      speak
    </button>
  ),
}));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifyError: vi.fn() }));

const now = new Date().toISOString();
const conversation = { __typename: 'IntelConversation', id: 'c1', title: 'Pod revenue', pinned: false, archived: false, model: 'gpt-4o', effort: '', environment: 'STAGING', sources: [], message_count: 2, last_message_at: now, created_at: now, updated_at: now };
const question = { __typename: 'IntelMessage', id: 'u1', conversation_id: 'c1', role: 'USER', content: 'Q', status: 'COMPLETE', model: 'gpt-4o', error_code: null, error_message: null, edited: false, approval_ids: [], attachments: [], created_at: now, citations: [], tool_calls: [] };
const counts = { request: { query: INTEL_COUNTS }, result: { data: { intelConversationCounts: { __typename: 'IntelConversationCounts', recent: 1, pinned: 0, archived: 0, all: 1 } } }, maxUsageCount: 5 };
const thread = { request: { query: INTEL_THREAD, variables: { id: 'c1' } }, result: { data: { intelConversation: conversation, intelMessages: [question] } }, maxUsageCount: 5 };
const routes = (
  <>
    <Route path="/" element={<ChatPage />} />
    <Route path="/c/:conversationId" element={<ChatPage />} />
  </>
);
const models = [
  { __typename: 'IntelModelOption' as const, id: 'gpt-4o', label: 'GPT-4o', enabled: true, is_default: true, details: null },
  { __typename: 'IntelModelOption' as const, id: 'sol', label: 'Sol', enabled: true, is_default: false, details: modelView({ id: 'sol', reasoning: true, efforts: ['low', 'high'] }) },
];
const patched = (model: string, effort: string) => ({ request: { query: INTEL_UPDATE_CONVERSATION, variables: { id: 'c1', patch: { model, effort, environment: 'STAGING', sources: [] } } } });

beforeEach(() => {
  boot.value = bootstrap({ models, deep_think_model: 'sol' } as never);
  liveStore.reset();
  vi.mocked(notifyError).mockClear();
});

describe('speech', () => {
  const draw = (draft: string) => {
    const onDraft = vi.fn();
    renderWithProviders(
      <Composer settings={{ model: 'gpt-4o', effort: '', environment: 'STAGING', sources: [] }} onSettings={vi.fn()} models={models} defaultModel="gpt-4o" deepThinkModel="sol" environments={['STAGING']} allowedSources={[]} busy={false} streaming={false} draft={draft} onDraft={onDraft} onSend={vi.fn()} onStop={vi.fn()} uploadMaxMb={5} uploadTypes={[]} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'speak' }));
    return onDraft;
  };

  it('is the draft when there is none, and follows what was typed', () => {
    expect(draw('')).toHaveBeenCalledWith('and this week');
  });

  it('is added after what was typed', () => {
    expect(draw('Pods today')).toHaveBeenCalledWith('Pods today and this week');
  });
});

describe('the model of an open conversation', () => {
  it('is saved to it with Deep think and the effort', async () => {
    const saved = vi.fn(() => ({ data: { intelUpdateConversation: { ...conversation, model: 'sol' } } }));
    const savedEffort = vi.fn(() => ({ data: { intelUpdateConversation: { ...conversation, model: 'sol', effort: 'high' } } }));
    renderWithProviders(<></>, { mocks: [thread, counts, { ...patched('sol', ''), result: saved }, { ...patched('sol', 'high'), result: savedEffort }], initialEntries: ['/c/c1'], routes });
    await screen.findByRole('heading', { name: 'Pod revenue' });
    fireEvent.click(screen.getByRole('button', { name: /intel.composer.deepThink$/ }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'intel.composer.effort' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'shell.aiModels.effort.high' }));
    await waitFor(() => expect(savedEffort).toHaveBeenCalledTimes(1));
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('says when it could not be saved', async () => {
    renderWithProviders(<></>, { mocks: [thread, counts, { ...patched('sol', ''), error: new Error('offline') }], initialEntries: ['/c/c1'], routes });
    await screen.findByRole('heading', { name: 'Pod revenue' });
    fireEvent.click(screen.getByRole('button', { name: /intel.composer.deepThink$/ }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('intel.chat.settingsSaveFailed'));
  });
});

describe('before the bootstrap arrives', () => {
  it('draws the composer with nothing to pick and no Deep think', () => {
    boot.value = null;
    renderWithProviders(<></>, { mocks: [counts], routes });
    expect(screen.getByRole('combobox', { name: 'intel.composer.model' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /deepThink/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'intel.composer.effort' })).not.toBeInTheDocument();
  });
});
