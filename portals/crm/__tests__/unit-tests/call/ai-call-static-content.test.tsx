import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { AiCallDialog, type AiCallLead } from '@/components/call';
import { CREATE_CRM_CALL_PROMPT, CRM_CALL_FROM_NUMBER, CRM_CALL_PROMPTS, CRM_CALL_SETUP } from '@/api/call.gql';
import { ACTIVE_CRM_CALL_WORKFLOW_NAMES } from '@/api/callWorkflow.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';

// No canvas or microphone under jsdom; the wave's own suite covers it.
vi.mock('@wavesurfer/react', () => ({ useWavesurfer: () => ({ wavesurfer: null }) }));
// The shared model picker has its own suite; here it only has to stay out of the way.
vi.mock('@duncit/shell', async (original) => ({ ...(await original<object>()), ModelSelect: () => null }));

const lead: AiCallLead = { to: '9812345678', entityType: 'VENUE_LEAD', entityId: 'venue-1', displayName: 'Grand Hall', contactName: 'Meera Shah' };

const setupMock: MockedResponse = {
  request: { query: CRM_CALL_SETUP },
  result: {
    data: {
      crmCallSetup: {
        configured: true,
        missing: [],
        from_number: '+14155550100',
        agent_number: null,
        agent_source: null,
        recording_enabled: true,
        live_transcription: true,
        can_configure: false,
        provider: null,
        providers: [],
      },
    },
  },
  maxUsageCount: 5,
};
const fromNumberMock: MockedResponse = { request: { query: CRM_CALL_FROM_NUMBER }, result: { data: { crmCallFromNumber: null } }, maxUsageCount: 5 };

const prompt = (overrides: Record<string, unknown> = {}) => ({
  id: 'p9',
  name: 'Host pitch',
  description: '',
  context: 'You are a Duncit agent. Pitch hosting a pod politely.',
  language: 'auto',
  is_active: true,
  created_by: null,
  created_at: null,
  updated_at: null,
  ...overrides,
});

const promptsMock = (prompts: Record<string, unknown>[]): MockedResponse => ({
  request: { query: CRM_CALL_PROMPTS, variables: { filter: { is_active: true } } },
  result: { data: { crmCallPrompts: prompts } },
});

const workflowsMock = (outcome: Omit<MockedResponse, 'request'>): MockedResponse => ({
  request: { query: ACTIVE_CRM_CALL_WORKFLOW_NAMES, variables: { filter: { is_active: true } } },
  maxUsageCount: 5,
  ...outcome,
});
const noWorkflows = workflowsMock({ result: { data: { crmCallWorkflows: [] } } });

const createInput = { name: 'Host pitch', description: '', context: 'You are a Duncit agent. Pitch hosting a pod politely.', language: 'auto', is_active: true };
const createMock = (outcome: Omit<MockedResponse, 'request'>, input = createInput): MockedResponse => ({ request: { query: CREATE_CRM_CALL_PROMPT, variables: { input } }, ...outcome });

const open = (mocks: MockedResponse[]) => renderWithApollo(<AiCallDialog open lead={lead} onClose={vi.fn()} />, [setupMock, fromNumberMock, ...mocks]);

const fillPrompt = () => {
  const form = screen.getByTestId('static-content-quick-add');
  fireEvent.change(within(form).getByLabelText(/name/i), { target: { value: createInput.name } });
  fireEvent.change(within(form).getByRole('textbox', { name: 'Static content' }), { target: { value: createInput.context } });
  return form;
};

describe('AI Call — Static Content added in place', () => {
  it('offers to add Static Content only when none is active', async () => {
    open([promptsMock([prompt({ id: 'p1', name: 'Venue pitch' })]), noWorkflows]);
    await waitFor(() => expect(screen.getByRole('combobox', { name: /Static Content prompt/ })).not.toHaveAttribute('aria-disabled', 'true'));
    expect(screen.queryByRole('button', { name: 'Add Static Content' })).toBeNull();
  });

  it('adds an active prompt and picks it for the call', async () => {
    open([promptsMock([]), noWorkflows, createMock({ result: { data: { createCrmCallPrompt: prompt() } } }), promptsMock([prompt()])]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Static Content' }));
    const form = fillPrompt();
    const add = within(form).getByRole('button', { name: 'Add' });
    await waitFor(() => expect(add).toBeEnabled());
    fireEvent.click(add);
    await waitFor(() => expect(screen.getByRole('combobox', { name: /Static Content prompt/ })).toHaveTextContent('Host pitch'));
    expect(screen.queryByTestId('static-content-quick-add')).toBeNull();
  });

  it('adds an inactive prompt without picking it', async () => {
    const inactive = prompt({ is_active: false });
    open([promptsMock([]), noWorkflows, createMock({ result: { data: { createCrmCallPrompt: inactive } } }, { ...createInput, is_active: false }), promptsMock([])]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Static Content' }));
    fireEvent.click(within(fillPrompt()).getByRole('switch'));
    // The create mock expects is_active false, so it answers only if the switch did its job.
    const add = within(screen.getByTestId('static-content-quick-add')).getByRole('button', { name: 'Add' });
    await waitFor(() => expect(add).toBeEnabled());
    fireEvent.click(add);
    await waitFor(() => expect(screen.queryByTestId('static-content-quick-add')).toBeNull());
    expect(screen.getByRole('combobox', { name: /Static Content prompt/ })).not.toHaveTextContent('Host pitch');
    expect(screen.getByRole('button', { name: 'Add Static Content' })).toBeInTheDocument();
  });

  it('keeps the form open with the reason when the save fails, and closes it on cancel', async () => {
    open([promptsMock([]), noWorkflows, createMock({ error: new Error('Name already used') })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Static Content' }));
    const form = fillPrompt();
    const add = within(form).getByRole('button', { name: 'Add' });
    await waitFor(() => expect(add).toBeEnabled());
    fireEvent.click(add);
    expect(await within(form).findByText(/Name already used/)).toBeInTheDocument();
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('static-content-quick-add')).toBeNull());
  });
});

describe('AI Call — the active Dynamic Content workflows', () => {
  it('lists the workflows the AI can use', async () => {
    open([promptsMock([]), workflowsMock({ result: { data: { crmCallWorkflows: [{ id: 'w1', name: 'Venue follow-up' }, { id: 'w2', name: 'Host pitch' }] } } })]);
    expect(await screen.findByTestId('ai-call-workflows')).toHaveTextContent('The AI can use these workflows: Venue follow-up, Host pitch');
  });

  it('shows nothing when there are none', async () => {
    open([promptsMock([]), noWorkflows]);
    await screen.findByRole('button', { name: 'Add Static Content' });
    expect(screen.queryByTestId('ai-call-workflows')).toBeNull();
  });

  it('says why the workflows could not be read', async () => {
    open([promptsMock([]), workflowsMock({ error: new Error('Workflows unavailable') })]);
    expect(await screen.findByText(/Workflows unavailable/)).toBeInTheDocument();
  });
});
