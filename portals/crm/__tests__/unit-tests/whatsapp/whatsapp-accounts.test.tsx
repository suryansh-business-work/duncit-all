import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { WA_MAX_ERROR_RESTARTS, WA_POLL_MS, WA_STUCK_RESTART_MS } from '@duncit/utils';
import { advance, renderAccounts } from './accountsServer';
import { connectedAccount, twoAccounts, waAccount } from './fixtures';

/** The WhatsApp accounts panel: the QR is there by itself, accounts are listed, logged out and added. */
const QR = 'data:image/png;base64,UVI=';
const qrImage = () => screen.findByRole('img', { name: 'WhatsApp QR' });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('with nothing connected', () => {
  it('starts the first account by itself and shows its QR with the steps to scan it', async () => {
    const { called } = renderAccounts([waAccount()], { qr: QR });
    expect(await qrImage()).toHaveAttribute('src', QR);
    expect(called('waConnect')).toEqual([{ restart: false, account_id: 'default' }]);
    expect(called('waQr')[0]).toEqual({ account_id: 'default' });
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Open WhatsApp on the phone you want to use.',
      'Open Settings, or the three dots, and tap Linked devices.',
      'Tap Link a device and scan this code.',
    ]);
    expect(screen.getByText('0 accounts connected')).toBeInTheDocument();
    // No gateway address or key is asked for, and there is nothing to add an account beside.
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Connect another account' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stop linking' })).toBeNull();
  });

  it('restarts one whose last try failed', async () => {
    const { called } = renderAccounts([waAccount({ status: 'ERROR' })], { qr: QR });
    await qrImage();
    expect(called('waConnect')).toEqual([{ restart: true, account_id: 'default' }]);
  });

  it('says what is happening until the gateway has a QR', async () => {
    renderAccounts([waAccount({ status: 'CONNECTING' })]);
    expect(await screen.findByText('Getting the QR code. This can take up to two minutes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Link with a phone number instead' })).toBeDisabled();
  });

  it('connects an account linked before again, and can log it out instead', async () => {
    const { called } = renderAccounts([waAccount({ is_linked: true, phone: '919812345678', name: 'Duncit' })]);
    expect(await screen.findByText('Connecting Duncit (+919812345678). A QR code shows here if it has to be linked again.')).toBeInTheDocument();
    expect(called('waConnect')).toHaveLength(1);
    fireEvent.click(await screen.findByRole('button', { name: 'Log out Duncit (+919812345678)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Log out Duncit (+919812345678)?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(called('waLogout')).toEqual([{ account_id: 'default' }]));
  });

  it('shows why the gateway could not be reached, and tries again on the button', async () => {
    vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    const { server, called } = renderAccounts([waAccount()], { refuse: { waConnect: 'The WhatsApp gateway could not be reached.' } });
    expect(await screen.findByText('The WhatsApp gateway could not be reached.')).toBeInTheDocument();
    expect(await screen.findByText('Linking is off. Start it to get a new QR code.')).toBeInTheDocument();
    server.refuse = {};
    server.qr = QR;
    const button = screen.getByRole('button', { name: 'Show the QR code' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await qrImage();
    expect(called('waConnect')).toHaveLength(2);
    expect(screen.queryByText('The WhatsApp gateway could not be reached.')).toBeNull();
  });

  it('explains a failed session the gateway gives no reason for', async () => {
    renderAccounts([waAccount({ status: 'ERROR' })], { startsAs: { status: 'ERROR' } });
    expect(await screen.findByText(/WhatsApp stopped after an earlier error/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Restart connection' })).toBeEnabled());
  });

  it('shows the reason the session gives', async () => {
    renderAccounts([waAccount({ status: 'ERROR' })], { startsAs: { status: 'ERROR', last_error: 'auth timeout' } });
    expect(await screen.findByText('auth timeout')).toBeInTheDocument();
  });

  it('lists the account as connected once the phone scanned the QR', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { server } = renderAccounts([waAccount({ status: 'CONNECTING' })], { qr: QR });
    await advance(WA_POLL_MS);
    expect(await qrImage()).toBeInTheDocument();
    server.accounts = [connectedAccount({ name: 'Duncit' })];
    await advance(WA_POLL_MS * 2);
    expect(await screen.findByText('Duncit (+919812345678)')).toBeInTheDocument();
    expect(screen.getByText('1 account connected')).toBeInTheDocument();
    expect(screen.queryByTestId('wa-link-panel')).toBeNull();
  });
});

describe('a start that fails or stalls', () => {
  it(`is tried again ${WA_MAX_ERROR_RESTARTS} times, then left to the person`, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { server, called } = renderAccounts([waAccount({ status: 'CONNECTING' })]);
    await advance(WA_POLL_MS);
    for (let round = 0; round < WA_MAX_ERROR_RESTARTS + 2; round += 1) {
      server.accounts = [waAccount({ status: 'ERROR', last_error: 'auth timeout' })];
      await advance(WA_POLL_MS * 2);
    }
    expect(called('waConnect')).toEqual(Array.from({ length: WA_MAX_ERROR_RESTARTS }, () => ({ restart: true, account_id: 'default' })));
    expect(screen.getByText('auth timeout')).toBeInTheDocument();
  });

  it('that fails the moment it starts is tried again too', async () => {
    const { called } = renderAccounts([waAccount({ status: 'ERROR' })], { startsAs: { status: 'ERROR', last_error: 'auth timeout' } });
    await waitFor(() => expect(called('waConnect')).toHaveLength(1 + WA_MAX_ERROR_RESTARTS));
    expect(await screen.findByText('auth timeout')).toBeInTheDocument();
  });

  it('is restarted once by itself when no QR arrives in time', async () => {
    vi.useFakeTimers();
    const { called } = renderAccounts([waAccount({ status: 'CONNECTING' })]);
    await advance(WA_STUCK_RESTART_MS - WA_POLL_MS);
    expect(called('waConnect')).toEqual([]);
    await advance(WA_POLL_MS * 3);
    expect(called('waConnect')).toEqual([{ restart: true, account_id: 'default' }]);
    await advance(WA_STUCK_RESTART_MS + WA_POLL_MS);
    expect(called('waConnect')).toHaveLength(1);
  }, 20_000);

  it('is restarted by hand', async () => {
    const { called } = renderAccounts([waAccount({ status: 'CONNECTING' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Restart connection' }));
    await waitFor(() => expect(called('waConnect')).toEqual([{ restart: true, account_id: 'default' }]));
  });
});

describe('linking with a phone number', () => {
  const open = async () => {
    const fake = renderAccounts([waAccount({ status: 'CONNECTING' })], { qr: QR });
    await qrImage();
    fireEvent.click(screen.getByRole('button', { name: 'Link with a phone number instead' }));
    return fake;
  };

  it('shows the code to type on the phone', async () => {
    const { called } = await open();
    fireEvent.change(screen.getByRole('textbox', { name: /Phone number with country code/ }), { target: { value: '+91 98111 12222' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByTestId('wa-pairing-code')).toHaveTextContent('ABCD1234');
    expect(called('waPairingCode')).toEqual([{ phone: '919811112222', account_id: 'default' }]);
    expect(screen.getByRole('button', { name: 'Get a new code' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Scan the QR code instead' }));
    expect(screen.queryByTestId('wa-pairing-form')).toBeNull();
  });

  it('asks for a number that can exist before asking WhatsApp', async () => {
    const { called } = await open();
    fireEvent.change(screen.getByRole('textbox', { name: /Phone number with country code/ }), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByText('Enter the number with its country code, such as +91 98111 12222')).toBeInTheDocument();
    expect(called('waPairingCode')).toEqual([]);
  });

  it('shows why WhatsApp gave none', async () => {
    const { server } = await open();
    server.refuse = { waPairingCode: 'This WhatsApp number is already linked.' };
    fireEvent.change(screen.getByRole('textbox', { name: /Phone number with country code/ }), { target: { value: '919811112222' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByText('This WhatsApp number is already linked.')).toBeInTheDocument();
    expect(screen.queryByTestId('wa-pairing-code')).toBeNull();
  });
});

describe('connected accounts', () => {
  it('are listed with their name, number and status, and nothing starts by itself', async () => {
    const { called } = renderAccounts(twoAccounts());
    expect(await screen.findByText('2 accounts connected')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => within(row).getByText(/919/).textContent)).toEqual(['+919812345678', 'Meera (+919800000002)']);
    expect(within(rows[0]).getByText('Connected')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Session saved. It stays linked when you leave this page.')).toBeInTheDocument();
    expect(called('waConnect')).toEqual([]);
    expect(screen.queryByTestId('wa-link-panel')).toBeNull();
  });

  it('can be disconnected and connected again', async () => {
    const { called } = renderAccounts(twoAccounts());
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Meera (+919800000002)' }));
    const reconnect = await screen.findByRole('button', { name: 'Reconnect Meera (+919800000002)' });
    await waitFor(() => expect(reconnect).toBeEnabled());
    fireEvent.click(reconnect);
    await waitFor(() => expect(called('waConnect')).toEqual([{ restart: false, account_id: 'a1' }]));
    expect(called('waDisconnect')).toEqual([{ account_id: 'a1' }]);
    expect(await screen.findByRole('button', { name: 'Reconnect Meera (+919800000002)' })).toBeDisabled();
  });

  it('that dropped on their own are connected again when the page opens', async () => {
    const dropped = connectedAccount({ id: 'a1', phone: '919800000002', status: 'ERROR', last_error: 'gone' });
    const { called } = renderAccounts([connectedAccount(), dropped]);
    await waitFor(() => expect(called('waConnect')).toEqual([{ restart: true, account_id: 'a1' }]));
  });

  it('that failed say why, and Reconnect restarts them', async () => {
    const off = connectedAccount({ id: 'a1', phone: '919800000002', status: 'ERROR', last_error: 'WhatsApp restricted this account', connected_at: null });
    const { called } = renderAccounts([connectedAccount(), off]);
    expect(await screen.findByText('WhatsApp restricted this account')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reconnect +919800000002' }));
    await waitFor(() => expect(called('waConnect')).toEqual([{ restart: true, account_id: 'a1' }]));
  });

  it('whose number is not known yet are still listed', async () => {
    renderAccounts([connectedAccount({ phone: null })]);
    expect(await screen.findByText('WhatsApp account')).toBeInTheDocument();
  });

  it('tell when a change was refused', async () => {
    vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    renderAccounts(twoAccounts(), { refuse: { waDisconnect: 'The gateway is busy.' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect +919812345678' }));
    expect(await screen.findByText('The gateway is busy.')).toBeInTheDocument();
    expect(screen.getByText('2 accounts connected')).toBeInTheDocument();
  });
});

describe('connecting another account', () => {
  it('shows its QR beside the connected one, and can be given up', async () => {
    const { called } = renderAccounts([connectedAccount()], { qr: QR });
    fireEvent.click(await screen.findByRole('button', { name: 'Connect another account' }));
    await qrImage();
    expect(called('waQr')[0]).toEqual({ account_id: 'new1' });
    expect(screen.getByText('+919812345678')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect another account' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop linking' }));
    await waitFor(() => expect(screen.queryByTestId('wa-link-panel')).toBeNull());
    expect(called('waCancelLinking')).toEqual([{ account_id: 'new1' }]);
    expect(screen.getByText('1 account connected')).toBeInTheDocument();
  });

  it('offers an account for groups only when this stack runs the Baileys engine, and links it there', async () => {
    const { called } = renderAccounts([connectedAccount()], { qr: QR, baileys: true });
    const forGroups = await screen.findByRole('button', { name: 'Connect an account for groups' });
    expect(forGroups).toHaveAccessibleDescription('WhatsApp Web can no longer create groups. This links a number on the Baileys engine, which can. The same number can be linked on both.');
    fireEvent.click(forGroups);
    await qrImage();
    expect(called('waAddAccount')).toEqual([{ engine: 'baileys' }]);
  });

  it('adds a plain account on the default engine, and offers no groups account without Baileys', async () => {
    const { called } = renderAccounts([connectedAccount()], { qr: QR });
    fireEvent.click(await screen.findByRole('button', { name: 'Connect another account' }));
    await qrImage();
    expect(called('waAddAccount')).toEqual([{}]);
    expect(screen.queryByRole('button', { name: 'Connect an account for groups' })).toBeNull();
  });

  it('still adds accounts when the engines cannot be read', async () => {
    const warn = vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    renderAccounts([connectedAccount()], { baileys: null });
    expect(await screen.findByRole('button', { name: 'Connect another account' })).toBeEnabled();
    await waitFor(() => expect(warn).toHaveBeenCalledWith('WhatsAppAccounts', 'engines', expect.anything()));
    expect(screen.queryByRole('button', { name: 'Connect an account for groups' })).toBeNull();
  });

  it('marks an account linked on the groups engine', async () => {
    renderAccounts([connectedAccount(), connectedAccount({ id: 'b1', phone: '919800000009', engine: 'baileys' })]);
    expect(await within(await screen.findByTestId('wa-account-b1')).findByText('Groups (Baileys)')).toBeInTheDocument();
    expect(within(screen.getByTestId('wa-account-default')).queryByText('Groups (Baileys)')).toBeNull();
  });

  it('says why no more can be linked', async () => {
    vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    renderAccounts([connectedAccount()], { refuse: { waAddAccount: 'Up to 5 WhatsApp accounts can be linked.' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Connect another account' }));
    expect(await screen.findByText('Up to 5 WhatsApp accounts can be linked.')).toBeInTheDocument();
  });
});

describe('logging out', () => {
  const openDialog = async (name: string) => {
    fireEvent.click(await screen.findByRole('button', { name: `Log out ${name}` }));
    return screen.findByRole('dialog', { name: `Log out ${name}?` });
  };

  it('the only account opens the next QR at once', async () => {
    const { called } = renderAccounts([connectedAccount()], { qr: QR });
    const dialog = await openDialog('+919812345678');
    expect(within(dialog).getByText(/The number is unlinked from Duncit/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out' }));
    await qrImage();
    expect(called('waLogout')).toEqual([{ account_id: 'default' }]);
    expect(called('waAddAccount')).toHaveLength(1);
    expect(await screen.findByText('+919812345678 is logged out')).toBeInTheDocument();
  });

  it('one of two leaves the other as it is', async () => {
    const { called } = renderAccounts(twoAccounts());
    const dialog = await openDialog('Meera (+919800000002)');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('1 account connected')).toBeInTheDocument();
    expect(called('waLogout')).toEqual([{ account_id: 'a1' }]);
    expect(called('waAddAccount')).toEqual([]);
  });

  it('and connecting another in its place shows the new QR', async () => {
    const { called } = renderAccounts(twoAccounts(), { qr: QR });
    const dialog = await openDialog('Meera (+919800000002)');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out and connect another' }));
    await qrImage();
    expect(called('waLogout')).toEqual([{ account_id: 'a1' }]);
    expect(called('waAddAccount')).toHaveLength(1);
  });

  it('can be called off', async () => {
    const { called } = renderAccounts([connectedAccount()]);
    const dialog = await openDialog('+919812345678');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(called('waLogout')).toEqual([]);
  });

  it('keeps the account when the gateway does not answer', async () => {
    vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    const { called } = renderAccounts([connectedAccount()], { refuse: { waLogout: 'The WhatsApp gateway did not answer, so the account is still linked.' } });
    const dialog = await openDialog('+919812345678');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out and connect another' }));
    expect(await screen.findByText(/the account is still linked/)).toBeInTheDocument();
    expect(called('waAddAccount')).toEqual([]);
    expect(screen.queryByText('+919812345678 is logged out')).toBeNull();
  });
});

describe('a list that cannot be read again', () => {
  it('keeps what is shown and records the failure', async () => {
    const warn = vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    const { server } = renderAccounts(twoAccounts());
    const button = await screen.findByRole('button', { name: 'Disconnect +919812345678' });
    server.listError = 'Server is restarting';
    fireEvent.click(button);
    await waitFor(() => expect(warn).toHaveBeenCalledWith('WhatsAppAccounts', 'refetch', expect.objectContaining({ error: expect.any(Error) })));
    expect(screen.getByText('Meera (+919800000002)')).toBeInTheDocument();
  });
});
