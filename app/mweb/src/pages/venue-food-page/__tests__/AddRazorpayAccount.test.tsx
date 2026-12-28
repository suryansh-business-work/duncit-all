import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddRazorpayAccount from '../AddRazorpayAccount';
import { SAVE_PARTNER_INTEGRATION } from '../../brand-integrations-page/queries';

const h = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({ data: { myPartnerIntegrations: [] }, loading: false, error: undefined, refetch: vi.fn() }),
  useMutation: (doc: unknown) => [doc === SAVE_PARTNER_INTEGRATION ? h.save : vi.fn(), { loading: false }],
}));

const saved = (connected: boolean) => ({
  data: { savePartnerIntegration: { id: 'c9', provider: 'RAZORPAY', label: 'Cafe', status: { connected }, brands: [] } },
});

const addAndSave = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add Razorpay account' }));
  await screen.findByTestId('connection-form-razorpay');
  fireEvent.change(document.querySelector('input[name="label"]') as HTMLInputElement, { target: { value: 'Cafe' } });
  fireEvent.change(document.querySelector('input[name="key_id"]') as HTMLInputElement, { target: { value: 'rzp_test_main' } });
  fireEvent.change(document.querySelector('input[name="key_secret"]') as HTMLInputElement, { target: { value: 'secret-value' } });
  fireEvent.click(screen.getByTestId('connection-razorpay-save'));
};

beforeEach(() => {
  h.save.mockReset();
});

describe('AddRazorpayAccount', () => {
  it('saves the account in the app, picks it and closes', async () => {
    h.save.mockResolvedValue(saved(true));
    const select = vi.fn();
    render(<AddRazorpayAccount select={select} />);
    await addAndSave();
    await waitFor(() => expect(select).toHaveBeenCalledWith('c9'));
    expect(h.save.mock.calls[0][0].variables).toMatchObject({
      id: null,
      provider: 'RAZORPAY',
      input: { label: 'Cafe', razorpay: { key_id: 'rzp_test_main' } },
    });
    await waitFor(() => expect(screen.queryByTestId('connection-dialog')).toBeNull());
  });

  it('leaves an account that failed its check unpicked', async () => {
    h.save.mockResolvedValue(saved(false));
    const select = vi.fn();
    render(<AddRazorpayAccount select={select} />);
    await addAndSave();
    await waitFor(() => expect(screen.queryByTestId('connection-dialog')).toBeNull());
    expect(select).not.toHaveBeenCalled();
  });

  it('keeps the dialog open with the reason when the save is refused', async () => {
    h.save.mockRejectedValue(new Error('Key already saved'));
    const select = vi.fn();
    render(<AddRazorpayAccount select={select} />);
    await addAndSave();
    expect(await screen.findByTestId('connection-razorpay-error')).toBeInTheDocument();
    expect(select).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('connection-razorpay-cancel'));
    await waitFor(() => expect(screen.queryByTestId('connection-dialog')).toBeNull());
  });
});
