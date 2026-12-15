import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { PayoutCycleCard } from '@/components/wallet/PayoutCycleCard';
import { SetMyPayoutCycleDocument } from '@/graphql/wallet';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const saved = (mode: string | null) => ({
  setMyPayoutCycle: {
    payout_mode: mode ?? 'WEEKLY',
    payout_mode_choice: mode,
    default_payout_mode: 'WEEKLY',
    next_payout_at: '2026-12-21T12:30:00.000Z',
  },
});

beforeEach(() => jest.clearAllMocks());

describe('PayoutCycleCard', () => {
  it("names Duncit's default and marks it while the person has no cycle of their own", () => {
    renderWithProviders(<PayoutCycleCard choice={null} fallback="WEEKLY" onSaved={jest.fn()} />);
    expect(screen.getByText("Duncit's default (Weekly)")).toBeOnTheScreen();
    expect(screen.getByTestId('payout-cycle-DEFAULT')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('payout-cycle-WEEKLY')).toHaveProp('aria-checked', false);
  });

  it('saves a cycle the person picks, says so, and tells the wallet', async () => {
    mockRequest.mockResolvedValue(saved('MONTH_END'));
    const onSaved = jest.fn();
    renderWithProviders(<PayoutCycleCard choice={null} fallback="WEEKLY" onSaved={onSaved} />);
    fireEvent.press(screen.getByTestId('payout-cycle-MONTH_END'));
    expect(await screen.findByText('Payout cycle saved')).toBeOnTheScreen();
    expect(mockRequest).toHaveBeenCalledWith(
      SetMyPayoutCycleDocument,
      { mode: 'MONTH_END' },
      { auth: true },
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("sends null to go back to Duncit's default, and ignores a press on the cycle already in force", async () => {
    mockRequest.mockResolvedValue(saved(null));
    renderWithProviders(
      <PayoutCycleCard choice="IMMEDIATE" fallback="WEEKLY" onSaved={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('payout-cycle-IMMEDIATE'));
    expect(mockRequest).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('payout-cycle-DEFAULT'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(
        SetMyPayoutCycleDocument,
        { mode: null },
        { auth: true },
      ),
    );
    expect(await screen.findByText('Payout cycle saved')).toBeOnTheScreen();
  });

  it("shows the server's refusal, or its own words for a bare failure, and does not tell the wallet", async () => {
    const onSaved = jest.fn();
    mockRequest.mockRejectedValueOnce(new Error('Choose Instant, Weekly or Month end.'));
    renderWithProviders(<PayoutCycleCard choice={null} fallback="MONTH_END" onSaved={onSaved} />);
    fireEvent.press(screen.getByTestId('payout-cycle-WEEKLY'));
    expect(await screen.findByText('Choose Instant, Weekly or Month end.')).toBeOnTheScreen();
    mockRequest.mockRejectedValueOnce(new Error(''));
    fireEvent.press(screen.getByTestId('payout-cycle-WEEKLY'));
    expect(
      await screen.findByText('We could not save your payout cycle. Please try again.'),
    ).toBeOnTheScreen();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('takes no second pick while one is saving', async () => {
    let resolve!: (value: unknown) => void;
    mockRequest.mockReturnValue(new Promise((r) => (resolve = r)));
    renderWithProviders(<PayoutCycleCard choice={null} fallback="WEEKLY" onSaved={jest.fn()} />);
    fireEvent.press(screen.getByTestId('payout-cycle-WEEKLY'));
    expect(await screen.findByTestId('payout-cycle-saving')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('payout-cycle-MONTH_END'));
    expect(mockRequest).toHaveBeenCalledTimes(1);
    await act(async () => resolve(saved('WEEKLY')));
    expect(screen.queryByTestId('payout-cycle-saving')).toBeNull();
  });
});
