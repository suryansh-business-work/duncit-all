import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import PayoutCycleCard from './PayoutCycleCard';
import { SET_MY_PAYOUT_CYCLE } from '../queries';
import { renderWithProviders } from '../../../__tests__/render';
import { scriptedLink, type ScriptedAnswer } from '../../../__tests__/groupC-link';

const h = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@duncit/dialogs', async (orig) => ({ ...(await orig<object>()), notifySuccess: h.success, notifyError: h.error }));

afterEach(cleanup);
beforeEach(() => {
  h.success.mockReset();
  h.error.mockReset();
});

const mount = (answer: ScriptedAnswer) => {
  const onSaved = vi.fn();
  renderWithProviders(<PayoutCycleCard choice="IMMEDIATE" fallback="MONTH_END" onSaved={onSaved} />, {
    link: scriptedLink({ PartnerSetMyPayoutCycle: answer }),
  });
  return onSaved;
};
const pick = async (testId: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Paid' }));
  fireEvent.click(await screen.findByTestId(testId));
};

describe('PayoutCycleCard (partners)', () => {
  it("goes back to Duncit's default with null, and confirms the save", async () => {
    let sentMode: unknown = 'unset';
    const onSaved = mount((vars) => {
      sentMode = vars.mode;
      return { setMyPayoutCycle: { __typename: 'Wallet', payout_mode: 'MONTH_END', payout_mode_choice: null, default_payout_mode: 'MONTH_END', next_payout_at: null } };
    });
    expect(screen.getByRole('combobox', { name: 'Paid' }).textContent).toBe('Instantly, once approved');
    await pick('payout-cycle-DEFAULT');
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sentMode).toBeNull();
    expect(h.success).toHaveBeenCalledWith('Payout cycle saved');
  });

  it("shows the server's refusal and does not tell the wallet", async () => {
    const onSaved = mount(new Error('Choose Instant, Weekly or Month end.'));
    await pick('payout-cycle-WEEKLY');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith('Choose Instant, Weekly or Month end.'));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('falls back to its own words when the failure carries no message', async () => {
    // A network failure with no words: the card says it in its own.
    renderWithProviders(<PayoutCycleCard choice="IMMEDIATE" fallback="MONTH_END" onSaved={vi.fn()} />, {
      mocks: [{ request: { query: SET_MY_PAYOUT_CYCLE, variables: { mode: 'WEEKLY' } }, error: new Error('') }],
    });
    await pick('payout-cycle-WEEKLY');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith('We could not save your payout cycle. Please try again.'));
  });
});
