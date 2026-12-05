import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import LinkAccountDialog from '../../../src/pages/whatsapp-bots/numbers/openwa/LinkAccountDialog';
import { AGENTS_WA_PAIRING_CODE, AGENTS_WA_QR, AGENTS_WA_STATUS } from '../../../src/pages/whatsapp-bots/queries';
import { renderWith } from './harness';

const QR = 'data:image/png;base64,iVBORw0KGgo=';

const account = (status: string, over: Record<string, unknown> = {}) => ({
  __typename: 'WaConnection',
  id: 'a9',
  status,
  phone: null,
  name: null,
  is_linked: false,
  engine: 'whatsapp-web.js',
  last_error: null,
  ...over,
});
const statusMock = (status: string, over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: AGENTS_WA_STATUS, variables: { account_id: 'a9' } },
  result: { data: { waStatus: account(status, over) } },
  maxUsageCount: 5,
});
const qrMock = (qr: string | null): MockedResponse => ({
  request: { query: AGENTS_WA_QR, variables: { account_id: 'a9' } },
  result: { data: { waQr: { __typename: 'WaQr', qr_code: qr, status: 'CONNECTING' } } },
  maxUsageCount: 5,
});

const show = (mocks: MockedResponse[], accountId: string | null = 'a9', busy = false) => {
  const props = {
    onStart: vi.fn().mockResolvedValue(true),
    onCancelLinking: vi.fn().mockResolvedValue(true),
    onLinked: vi.fn(),
    onClose: vi.fn(),
  };
  renderWith(<LinkAccountDialog accountId={accountId} busy={busy} {...props} />, mocks);
  return props;
};

describe('LinkAccountDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stays closed without an account', () => {
    show([], null);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the QR to scan, the steps, and restarts a stalled session', async () => {
    const props = show([statusMock('CONNECTING'), qrMock(QR)]);
    const dialog = within(screen.getByRole('dialog', { name: 'Link a WhatsApp number' }));
    expect(await dialog.findByRole('img', { name: 'QR code to link WhatsApp' })).toHaveAttribute('src', QR);
    expect(dialog.getByText('Connecting')).toBeInTheDocument();
    expect(dialog.getByText('Open WhatsApp on the phone.')).toBeInTheDocument();
    expect(dialog.getByText('Go to Settings › Linked devices › Link a device.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Start again' }));
    expect(props.onStart).toHaveBeenCalledWith('a9', true);
    expect(props.onLinked).not.toHaveBeenCalled();
  });

  it('waits with a spinner until the gateway hands over a QR', async () => {
    show([statusMock('CONNECTING'), qrMock(null)]);
    expect(await screen.findByText('Getting the number ready…')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'QR code to link WhatsApp' })).toBeNull();
  });

  it('says linking stopped and why, and offers to start again', async () => {
    const props = show([statusMock('ERROR', { last_error: 'The session was closed on the phone.' })]);
    expect(await screen.findByText('The session was closed on the phone.')).toBeInTheDocument();
    expect(screen.getByText('Linking stopped. Start again to get a new code.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(props.onStart).toHaveBeenCalledWith('a9', true);
  });

  it('starts a session that is not running', async () => {
    const props = show([statusMock('DISCONNECTED')]);
    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(props.onStart).toHaveBeenCalledWith('a9', false);
  });

  it('says it is linked once the number connects', async () => {
    const props = show([statusMock('CONNECTED', { phone: '919800000009', is_linked: true })]);
    await waitFor(() => expect(props.onLinked).toHaveBeenCalledTimes(1));
  });

  it('gives up linking and closes, and stays open when that fails', async () => {
    const props = show([statusMock('CONNECTING'), qrMock(QR)]);
    props.onCancelLinking.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel linking' }));
    await waitFor(() => expect(props.onCancelLinking).toHaveBeenCalledWith('a9'));
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel linking' }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
  });

  it('holds its buttons while a change runs, and closes on Close', async () => {
    const props = show([statusMock('CONNECTING'), qrMock(QR)], 'a9', true);
    expect(await screen.findByRole('button', { name: 'Start again' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel linking' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('says why the account could not be read', async () => {
    show([{ request: { query: AGENTS_WA_STATUS, variables: { account_id: 'a9' } }, result: { errors: [new GraphQLError('Gateway down')] } }]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Gateway down');
  });

  it('links with a code typed on the phone instead, and back to the QR', async () => {
    show([
      statusMock('CONNECTING'),
      qrMock(QR),
      { request: { query: AGENTS_WA_PAIRING_CODE, variables: { phone: '919800000009', account_id: 'a9' } }, result: { errors: [new GraphQLError('Too many codes')] } },
      { request: { query: AGENTS_WA_PAIRING_CODE, variables: { phone: '919800000009', account_id: 'a9' } }, result: { data: { waPairingCode: 'ABCD-1234' } } },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Link with a phone number instead' }));
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByText('Enter the phone number')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Phone number with country code/), { target: { value: '+91 98000 00009' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByText('Too many codes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByTestId('agents-wa-pairing-code')).toHaveTextContent('ABCD-1234');
    expect(screen.queryByText('Too many codes')).toBeNull();
    expect(screen.getByText(/enter this code:/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Get a new code' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Scan the QR code instead' }));
    expect(screen.queryByTestId('agents-wa-pairing-form')).toBeNull();
  });
});
