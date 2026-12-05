import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { AUTOMATION_FLOWS } from '@duncit/automation-builder';
import BotsOnNumberDialog from '../../../src/pages/whatsapp-bots/numbers/BotsOnNumberDialog';
import { withNumber } from '../../../src/pages/whatsapp-bots/numbers/useToggleBotNumber';
import { AGENTS_FLOW_NUMBERS, AGENTS_SET_BOT_NUMBERS, type NumberRow } from '../../../src/pages/whatsapp-bots/queries';
import { botOnNumber, flowRow, numberRow, renderWith } from './harness';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifySuccess: notify.success, notifyError: notify.error }));

const FLOWS: MockedResponse = {
  request: { query: AUTOMATION_FLOWS, variables: { channel: 'WHATSAPP', provider: 'OPENWA' } },
  result: { data: { automationFlows: [flowRow('f1', 'Welcome bot'), flowRow('f2', 'Order bot', 'PAUSED'), flowRow('f3', 'Draft bot', 'DRAFT')] } },
};
const flowNumbers = (id: string, numbers: string[] | null): MockedResponse => ({
  request: { query: AGENTS_FLOW_NUMBERS, variables: { id } },
  result: { data: { automationFlow: numbers ? { __typename: 'AutomationFlow', id, numbers } : null } },
});
const setNumbers = (flowId: string, numbers: string[], status: string): MockedResponse => ({
  request: { query: AGENTS_SET_BOT_NUMBERS, variables: { flow_id: flowId, numbers } },
  result: { data: { setWhatsappBotNumbers: { __typename: 'AutomationFlow', id: flowId, numbers, status } } },
});

const NUMBER = numberRow({ bots: [botOnNumber('f1', 'Welcome bot'), botOnNumber('f3', 'Draft bot', 'DRAFT', true)] });

const show = (mocks: MockedResponse[], number: NumberRow | null = NUMBER) => {
  const onClose = vi.fn();
  const onChanged = vi.fn();
  renderWith(<BotsOnNumberDialog provider="OPENWA" number={number} onClose={onClose} onChanged={onChanged} />, mocks);
  return { onClose, onChanged };
};

beforeEach(() => {
  notify.success.mockClear();
  notify.error.mockClear();
});

describe('withNumber', () => {
  it('adds a number once and keeps the others', () => {
    expect(withNumber(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(withNumber(['b', 'a'], 'b', true)).toEqual(['a', 'b']);
  });

  it('takes a number out, and leaves a list without it as it was', () => {
    expect(withNumber(['a', 'b'], 'b', false)).toEqual(['a']);
    expect(withNumber(['a'], 'b', false)).toEqual(['a']);
  });
});

describe('BotsOnNumberDialog', () => {
  it('stays closed without a number', () => {
    show([], null);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists every bot with whether it answers on this number, and its state', async () => {
    show([FLOWS]);
    expect(screen.getByRole('dialog', { name: 'Bots on Support line' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Welcome bot')).toBeChecked();
    expect(screen.getByLabelText('Order bot')).not.toBeChecked();
    expect(screen.getByLabelText('Draft bot')).toBeChecked();
    expect(screen.getByText('Switch a bot on to let it answer people who write to this number.')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });

  it('switches a bot on, keeping the numbers it already has', async () => {
    const { onChanged } = show([FLOWS, flowNumbers('f2', ['other']), setNumbers('f2', ['other', 'n1'], 'PAUSED')]);
    fireEvent.click(await screen.findByLabelText('Order bot'));
    // One change at a time.
    expect(screen.getByLabelText('Welcome bot')).toBeDisabled();
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Bot switched on for this number.'));
    expect(onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByLabelText('Welcome bot')).toBeEnabled());
  });

  it('says the bot was paused when its last number is switched off', async () => {
    const { onChanged } = show([FLOWS, flowNumbers('f1', ['n1']), setNumbers('f1', [], 'PAUSED')]);
    fireEvent.click(await screen.findByLabelText('Welcome bot'));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('The bot was paused because it has no number left.'));
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('says a bot was switched off while it keeps other numbers, or stays as it was', async () => {
    show([FLOWS, flowNumbers('f3', ['n1', 'x']), setNumbers('f3', ['x'], 'DRAFT'), flowNumbers('f1', ['n1']), setNumbers('f1', [], 'DRAFT')]);
    fireEvent.click(await screen.findByLabelText('Draft bot'));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Bot switched off for this number.'));
    await waitFor(() => expect(screen.getByLabelText('Welcome bot')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('Welcome bot'));
    await waitFor(() => expect(notify.success).toHaveBeenCalledTimes(2));
    expect(notify.success).toHaveBeenLastCalledWith('Bot switched off for this number.');
  });

  it('says a bot is gone instead of changing it', async () => {
    const { onChanged } = show([FLOWS, flowNumbers('f2', null)]);
    fireEvent.click(await screen.findByLabelText('Order bot'));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('That bot no longer exists.'));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('says why a switch failed', async () => {
    const { onChanged } = show([FLOWS, { request: { query: AGENTS_FLOW_NUMBERS, variables: { id: 'f2' } }, result: { errors: [new GraphQLError('No access')] } }]);
    fireEvent.click(await screen.findByLabelText('Order bot'));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('No access'));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('says when the provider has no bot yet', async () => {
    show([{ ...FLOWS, result: { data: { automationFlows: [] } } }]);
    expect(await screen.findByText('No bot yet. Build one in the Bots tab.')).toBeInTheDocument();
  });

  it('says why the bots could not be read', async () => {
    show([{ request: FLOWS.request, result: { errors: [new GraphQLError('Nope')] } }]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Nope');
  });

  it('closes on Close', () => {
    const { onClose } = show([FLOWS]);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
