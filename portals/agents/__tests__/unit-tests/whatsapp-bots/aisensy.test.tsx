import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import AisensyNumbersTab from '../../../src/pages/whatsapp-bots/numbers/aisensy/AisensyNumbersTab';
import { AGENTS_AISENSY_NUMBERS, AGENTS_BOT_NUMBERS, AGENTS_CHECK_AISENSY_NUMBER, AGENTS_SAVE_AISENSY_NUMBER } from '../../../src/pages/whatsapp-bots/queries';
import { accountsMock, fail, menu, numbersMock, open, ROWS, TABLE } from './aisensy-fixtures';
import { aisensyRow, renderWith, rowsOf, valueOf } from './harness';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('./harness')).TableStandIn }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifySuccess: notify.success, notifyError: notify.error }));

beforeEach(() => {
  notify.success.mockClear();
  notify.error.mockClear();
});

describe('AisensyNumbersTab', () => {
  it('lists every number with its status, bots, keys and webhook, and warns that the secret is missing', async () => {
    const row = await open();
    expect(screen.getByTestId('agents-numbers-secret-missing')).toHaveTextContent('The AiSensy webhook secret is not set');
    expect(screen.getByText(/add \?secret= with the webhook secret/)).toBeInTheDocument();
    expect(within(row).getByText('Ready')).toBeInTheDocument();
    expect(within(row).getByText('Welcome bot')).toBeInTheDocument();
    expect(within(row).getByText('API key saved')).toBeInTheDocument();
    expect(within(row).getByText('No project key')).toBeInTheDocument();
    expect(within(row).getByText(ROWS[0].webhook_url)).toBeInTheDocument();
    const main = screen.getByTestId('row-default');
    expect(within(main).getByText('Needs keys')).toBeInTheDocument();
    expect(within(main).getByText('Not linked yet')).toBeInTheDocument();
    expect(within(main).getByText('No bot')).toBeInTheDocument();
    expect(within(main).getByText('No API key')).toBeInTheDocument();
    expect(within(main).getByText('Project key saved')).toBeInTheDocument();
    expect(within(main).getByText('The default number is edited in Tech › Environment.')).toBeInTheDocument();
    // A status the server adds later shows as itself; a number with no stored account shows no keys.
    expect(within(screen.getByTestId('row-gone')).getByText('SUSPENDED')).toBeInTheDocument();
    expect(valueOf(TABLE, 'keys', ROWS[0])).toBe('API key saved, No project key');
    expect(valueOf(TABLE, 'keys', ROWS[1])).toBe('No API key, Project key saved');
    expect(valueOf(TABLE, 'keys', ROWS[2])).toBe('');
    expect(valueOf(TABLE, 'bots', ROWS[0])).toBe('Welcome bot');
    expect(valueOf(TABLE, 'status', ROWS[0])).toBe('Ready');
    expect(valueOf(TABLE, 'status', ROWS[2])).toBe('SUSPENDED');
  });

  it('finds a number by its name, phone or bot', async () => {
    await open();
    expect(await rowsOf(TABLE, 'welcome')).toHaveLength(1);
    expect(await rowsOf(TABLE, '919800000001')).toHaveLength(2);
    expect(await rowsOf(TABLE, 'main')).toHaveLength(1);
    expect(await rowsOf(TABLE)).toHaveLength(3);
  });

  it('copies a webhook address and says when it could not', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    await open();
    fireEvent.click(within(screen.getByTestId('row-n1')).getByRole('button', { name: 'Copy webhook address' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Webhook address copied.'));
    expect(writeText).toHaveBeenCalledWith(ROWS[0].webhook_url);
    writeText.mockRejectedValueOnce(new Error('denied'));
    fireEvent.click(within(screen.getByTestId('row-n1')).getByRole('button', { name: 'Copy webhook address' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('The address could not be copied.'));
  });

  it('adds a number, checking the form first', async () => {
    const input = { label: 'Sales line', phone: '919800000002', project_id: '', project_api_key: null, api_key: null };
    await open([
      { request: { query: AGENTS_SAVE_AISENSY_NUMBER, variables: { input } }, result: { data: { saveAisensyNumber: aisensyRow({ key: 'n9', label: 'Sales line', phone: '919800000002', project_id: '' }) } } },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Add number' }));
    const form = within(screen.getByRole('dialog', { name: 'Add an AiSensy number' }));
    expect(form.getByLabelText('Project API key')).toHaveAttribute('type', 'password');
    expect(form.getAllByText('No key saved yet.')).toHaveLength(2);
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    expect(await form.findByText('Enter a name.')).toBeInTheDocument();
    fireEvent.change(form.getByLabelText(/^Name/), { target: { value: 'Sales line' } });
    fireEvent.change(form.getByLabelText('Phone'), { target: { value: '+91 98000 00002' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Number saved.'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add an AiSensy number' })).toBeNull());
  });

  it('edits a number with its saved values, keeping a blank key, and stays open when the save fails', async () => {
    const input = { key: 'n1', label: 'Support desk', phone: '919800000001', project_id: '0123456789abcdef01234567', project_api_key: null, api_key: 'new-key' };
    await open([fail(AGENTS_SAVE_AISENSY_NUMBER, { input }), { request: { query: AGENTS_SAVE_AISENSY_NUMBER, variables: { input } }, result: { data: { saveAisensyNumber: aisensyRow({ label: 'Support desk' }) } } }]);
    menu('Support line', 'Edit');
    const dialog = screen.getByRole('dialog', { name: 'Edit AiSensy number' });
    const form = within(dialog);
    await waitFor(() => expect(form.getByLabelText(/^Name/)).toHaveValue('Support line'));
    expect(form.getByLabelText('Project ID')).toHaveValue('0123456789abcdef01234567');
    expect(form.getByLabelText('Campaign API key')).toHaveValue('');
    expect(form.getByText('A key is saved. Leave blank to keep it.')).toBeInTheDocument();
    fireEvent.change(form.getByLabelText(/^Name/), { target: { value: 'Support desk' } });
    fireEvent.change(form.getByLabelText('Campaign API key'), { target: { value: 'new-key' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith('Nope'));
    expect(dialog).toBeInTheDocument();
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Number saved.'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit AiSensy number' })).toBeNull());
  });

  it('closes the form on Cancel without saving', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Add number' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('never offers to edit or remove the default number', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Main number' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Bots on this number', 'Check number']);
  });

  it('says "Not known" for every detail AiSensy leaves out', async () => {
    const blank = { __typename: 'AisensyNumberCheck', key: 'default', phone: '', name: '', quality: '', tier: '', status: '', balance: 0, currency: 'INR' };
    await open([{ request: { query: AGENTS_CHECK_AISENSY_NUMBER, variables: { key: 'default' } }, result: { data: { checkAisensyNumber: blank } } }]);
    menu('Main number', 'Check number');
    const dialog = within(await screen.findByRole('dialog', { name: 'Number check' }));
    expect(dialog.getAllByText('Not known')).toHaveLength(5);
    expect(dialog.getByText('0 INR')).toBeInTheDocument();
  });

  it('says why the numbers could not be read', async () => {
    renderWith(<AisensyNumbersTab />, [fail(AGENTS_BOT_NUMBERS, { provider: 'AISENSY' }), accountsMock]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Nope');
  });

  it('says why the stored accounts could not be read', async () => {
    renderWith(<AisensyNumbersTab />, [numbersMock(), fail(AGENTS_AISENSY_NUMBERS)]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Nope');
    expect(screen.queryByTestId('agents-numbers-secret-missing')).toBeNull();
  });
});
