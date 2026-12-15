/**
 * Environment › Vobiz › Edit application: the name follows Vobiz's rule, each
 * URL is the computed one unless Override is on (then it must be https), the AI
 * fields show only for AI calls, Save creates a purpose not saved yet, and the
 * server's refusal is shown in the drawer.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { AI, BASE, CRM, CUSTOM, SUPPORT } from '../mocks/vobiz.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));

import AppFormDrawer from '../../src/pages/environment/vobiz/app-form';
import type { AppRow } from '../../src/pages/environment/vobiz/queries';

const onClose = vi.fn();
const draw = (app: AppRow | null) => renderWithProviders(<AppFormDrawer app={app} baseUrl={`${BASE}/`} onClose={onClose} />);
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));
const saved = () => mutation('SaveTelephonyApp');
const input = () => saved().mock.calls[0]?.[0].variables.input;
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  resetOps();
  onClose.mockReset();
});

describe('the edit drawer', () => {
  it('is closed without an application', () => {
    draw(null);
    expect(screen.queryByTestId('vobiz-app-form')).not.toBeInTheDocument();
  });

  it('shows the name, method, recording and each computed URL read-only, with no override', () => {
    draw(CRM);
    expect(screen.getByRole('heading', { name: 'Edit application' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toHaveValue('duncit-staging-crm_calls');
    expect(screen.getByRole('combobox', { name: /Method/ })).toHaveTextContent('POST');
    expect(screen.getByRole('switch', { name: 'Record calls' })).toBeChecked();
    const answer = within(screen.getByTestId('vobiz-hook-answer'));
    expect(answer.getByLabelText('Answer URL (computed)')).toHaveValue(`${BASE}/vobiz/inbound/crm_calls/answer`);
    expect(answer.getByLabelText('Answer URL (computed)')).toHaveAttribute('readonly');
    expect(answer.getByRole('button', { name: 'Copy the Answer URL of duncit-staging-crm_calls' })).toBeEnabled();
    expect(answer.getByRole('switch', { name: 'Override the Answer URL' })).not.toBeChecked();
    expect(screen.queryByLabelText(/Answer URL \(override\)/)).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Answer with the AI stream' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/AI Call Prompt id/)).not.toBeInTheDocument();
  });

  it('closes from its close button', () => {
    draw(CRM);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('validation', () => {
  it('refuses a name Vobiz would refuse', async () => {
    draw(CRM);
    type(/^Name/, 'crm calls!');
    save();
    expect(await screen.findByText('Use only letters, digits, - and _ (at most 64)')).toBeInTheDocument();
    expect(saved()).not.toHaveBeenCalled();
  });

  it('reveals an https URL input when Override is on, and refuses anything else', async () => {
    draw(CRM);
    fireEvent.click(screen.getByRole('switch', { name: 'Override the Hangup URL' }));
    type(/Hangup URL \(override\)/, 'http://plain.example.com/hangup');
    save();
    expect(await screen.findByText('Enter a full https URL, e.g. https://example.com/answer')).toBeInTheDocument();
    expect(saved()).not.toHaveBeenCalled();
    type(/Hangup URL \(override\)/, 'https://edge.example.com/hangup');
    save();
    await waitFor(() => expect(saved()).toHaveBeenCalledTimes(1));
    expect(input()).toEqual({
      id: 'app-crm_calls',
      purpose: 'crm_calls',
      name: 'duncit-staging-crm_calls',
      method: 'POST',
      recording_enabled: true,
      answer_override: '',
      hangup_override: 'https://edge.example.com/hangup',
      fallback_override: '',
    });
  });

  it('needs a typed URL for each hook a custom application has no route for', async () => {
    draw(CUSTOM);
    const hangup = within(screen.getByTestId('vobiz-hook-hangup'));
    expect(hangup.getByRole('switch', { name: 'Override the Hangup URL' })).toBeChecked();
    expect(hangup.getByRole('switch', { name: 'Override the Hangup URL' })).toBeDisabled();
    expect(hangup.getByText('No server route serves this URL, so it has to be typed.')).toBeInTheDocument();
    expect(hangup.getByRole('button', { name: 'Copy the Hangup URL of legacy-app' })).toBeDisabled();
    expect(screen.getByLabelText(/Answer URL \(override\)/)).toHaveValue('https://old.example.com/answer');
    expect(screen.getByRole('combobox', { name: /Method/ })).toHaveTextContent('GET');
    save();
    expect(await screen.findAllByText('Enter a full https URL, e.g. https://example.com/answer')).toHaveLength(2);
    expect(saved()).not.toHaveBeenCalled();
  });
});

describe('save', () => {
  it('creates a purpose not saved yet, then closes', async () => {
    draw(SUPPORT);
    save();
    await waitFor(() => expect(saved()).toHaveBeenCalled());
    expect(input()).not.toHaveProperty('id');
    expect(input()).toMatchObject({ purpose: 'inbound_support', name: 'duncit-staging-inbound_support' });
    expect(ops.notifySuccess).toHaveBeenCalledWith('duncit-staging-inbound_support saved. Push it to change Vobiz.');
    expect(onClose).toHaveBeenCalled();
  });

  it('sends the AI stream and prompt for AI calls, and the method picked', async () => {
    draw(AI);
    fireEvent.click(screen.getByRole('switch', { name: 'Answer with the AI stream' }));
    type(/AI Call Prompt id/, ' p-2 ');
    fireEvent.click(screen.getByRole('switch', { name: 'Record calls' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Method/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'GET' }));
    save();
    await waitFor(() => expect(saved()).toHaveBeenCalled());
    expect(input()).toMatchObject({ purpose: 'ai_calls', method: 'GET', recording_enabled: false, stream_enabled: false, ai_prompt_id: 'p-2' });
  });

  it('switching an Override off sends it empty, so the computed URL is used again', async () => {
    draw({ ...CRM, answer: { ...CRM.answer, override_url: 'https://edge.example.com/a', url: 'https://edge.example.com/a' } });
    const answer = within(screen.getByTestId('vobiz-hook-answer'));
    expect(answer.getByLabelText('Answer URL (computed)')).toHaveValue(`${BASE}/vobiz/inbound/crm_calls/answer`);
    expect(screen.getByLabelText(/Answer URL \(override\)/)).toHaveValue('https://edge.example.com/a');
    fireEvent.click(answer.getByRole('switch', { name: 'Override the Answer URL' }));
    expect(screen.queryByLabelText(/Answer URL \(override\)/)).not.toBeInTheDocument();
    save();
    await waitFor(() => expect(saved()).toHaveBeenCalled());
    expect(input()).toMatchObject({ answer_override: '' });
  });

  it('shows why the server refused the save, inside the drawer', async () => {
    saved().mockRejectedValueOnce(new Error('The answer URL points at another host'));
    draw(CRM);
    save();
    expect(await screen.findByText('The answer URL points at another host')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(ops.notifySuccess).not.toHaveBeenCalled();
  });
});
