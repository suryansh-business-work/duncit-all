import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { notifyError } from '@duncit/dialogs';
import { useTestRun } from '../src/test-chat/useTestRun';
import { RESUME_TEST, START_TEST } from '../src/queries';
import { mutationOf, resetApollo } from './hooks-mock';
import { botNumber } from './automation-fixtures';
import { fillContact, message, mount, started } from './test-chat-harness';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

beforeEach(() => {
  resetApollo();
  localStorage.clear();
  vi.mocked(notifyError).mockClear();
});

describe('TestChatPanel — the bot number', () => {
  it('talks through the bot number picked, and does not remember it with the tester', async () => {
    mutationOf(START_TEST).mockResolvedValue(started());
    mount('WHATSAPP', { numbers: [botNumber()] });
    expect(within(screen.getByTestId('automation-contact-number')).getByRole('combobox')).toHaveTextContent('Sales line (919800000001)');
    fillContact('Asha', '919999900000');
    await waitFor(() => expect(screen.getByTestId('automation-contact-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('automation-contact-submit'));
    await waitFor(() => expect(mutationOf(START_TEST)).toHaveBeenCalled());
    expect(mutationOf(START_TEST).mock.calls[0][0]?.variables?.input).toMatchObject({ account_key: 'acc1' });
    expect(JSON.parse(localStorage.getItem('ai_automation_test_contact') ?? '{}')).not.toHaveProperty('account_key');
  });
});

describe('TestChatPanel — the remembered tester', () => {
  it('starts the form on the tester saved on this device', () => {
    localStorage.setItem('ai_automation_test_contact', JSON.stringify({ name: 'Asha', phone: '+919999900000', email: '' }));
    mount();
    expect(screen.getByTestId('automation-contact-name')).toHaveValue('Asha');
    expect(screen.getByTestId('automation-contact-phone')).toHaveValue('+919999900000');
  });

  it('starts blank when what was saved cannot be read', () => {
    localStorage.setItem('ai_automation_test_contact', '{not json');
    mount();
    expect(screen.getByTestId('automation-contact-name')).toHaveValue('');
  });

  it('still runs the test when the device refuses to store the tester', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      mutationOf(START_TEST).mockResolvedValue(started({ status: 'COMPLETED', messages: [message({})] }));
      mount();
      fillContact('Asha', '+919999900000');
      await waitFor(() => expect(screen.getByTestId('automation-contact-submit')).toBeEnabled());
      fireEvent.click(screen.getByTestId('automation-contact-submit'));
      expect(await screen.findByText('Welcome aboard')).toBeInTheDocument();
      expect(setItem).toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });

  it('sends nothing when Enter is pressed on a blank reply', async () => {
    mutationOf(START_TEST).mockResolvedValue(started({ status: 'WAITING_REPLY', messages: [message({})] }));
    mount();
    fillContact('Asha', '+919999900000');
    await waitFor(() => expect(screen.getByTestId('automation-contact-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('automation-contact-submit'));
    const composer = await screen.findByTestId('automation-test-composer');
    fireEvent.change(composer, { target: { value: '   ' } });
    fireEvent.submit(composer.closest('form') as HTMLFormElement);
    expect(mutationOf(RESUME_TEST)).not.toHaveBeenCalled();
    expect(composer).toHaveValue('   ');
  });
});

describe('useTestRun', () => {
  it('ignores a reply before any test has started', async () => {
    const { result } = renderHook(() => useTestRun({ flowId: 'F1', channel: 'WHATSAPP', nodes: [], edges: [], onIssues: vi.fn() }));
    await act(() => result.current.reply('hello'));
    expect(mutationOf(RESUME_TEST)).not.toHaveBeenCalled();
    expect(result.current.run).toBeNull();
  });
});
