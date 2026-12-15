/** The wallet's payout cycle picker: the person's own cycle, or Duncit's default. */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import { SET_MY_PAYOUT_CYCLE } from '../queries';
import PayoutCycleCard from '../PayoutCycleCard';

const h = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../../components/notify', () => ({ notifySuccess: h.success, notifyError: h.error }));

const saved = (mode: string | null): MockedResponse => ({
  request: { query: SET_MY_PAYOUT_CYCLE, variables: { mode } },
  result: {
    data: { setMyPayoutCycle: { payout_mode: mode ?? 'WEEKLY', payout_mode_choice: mode, default_payout_mode: 'WEEKLY', next_payout_at: '2026-12-21T12:30:00.000Z' } },
  },
});

function renderCard(mocks: MockedResponse[], choice: 'IMMEDIATE' | 'WEEKLY' | 'MONTH_END' | null) {
  const onSaved = vi.fn();
  render(
    <MockedProvider mocks={mocks}>
      <PayoutCycleCard choice={choice} fallback="WEEKLY" onSaved={onSaved} />
    </MockedProvider>
  );
  return onSaved;
}

const pick = async (testId: string) => {
  fireEvent.mouseDown(within(screen.getByTestId('wallet-payout-cycle')).getByRole('combobox'));
  fireEvent.click(await screen.findByTestId(testId));
};

beforeEach(() => {
  h.success.mockReset();
  h.error.mockReset();
});

describe('PayoutCycleCard', () => {
  it("shows Duncit's default by name while the person has no cycle of their own", () => {
    renderCard([], null);
    const label = fallbackT('withdraw.cycle.default', { vars: { cycle: fallbackT('withdraw.cycle.weekly') } });
    expect(screen.getByRole('combobox')).toHaveTextContent(label);
  });

  it('saves a cycle the person picks and tells them', async () => {
    const onSaved = renderCard([saved('MONTH_END')], null);
    await pick('payout-cycle-MONTH_END');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(h.success).toHaveBeenCalledWith(fallbackT('withdraw.cycle.saved'));
  });

  it("sends null to go back to Duncit's default", async () => {
    const onSaved = renderCard([saved(null)], 'IMMEDIATE');
    expect(screen.getByRole('combobox')).toHaveTextContent(fallbackT('withdraw.cycle.immediate'));
    await pick('payout-cycle-DEFAULT');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it("shows the server's refusal and keeps the old cycle", async () => {
    const onSaved = renderCard(
      [{ request: { query: SET_MY_PAYOUT_CYCLE, variables: { mode: 'WEEKLY' } }, result: { errors: [{ message: 'Choose Instant, Weekly or Month end.' } as never] } }],
      null
    );
    await pick('payout-cycle-WEEKLY');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith('Choose Instant, Weekly or Month end.'));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('falls back to its own words when the failure has no message', async () => {
    renderCard([{ request: { query: SET_MY_PAYOUT_CYCLE, variables: { mode: 'WEEKLY' } }, error: new Error('') }], null);
    await pick('payout-cycle-WEEKLY');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith(fallbackT('withdraw.cycle.failed')));
  });
});
