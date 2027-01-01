import { endSession } from '@/services/session-guard';
import { useAuthStore } from '@/stores/auth.store';
import { useCoinBalanceStore } from '@/stores/coin.store';
import { useLoyaltyTeaserStore } from '@/stores/loyalty-teaser.store';

describe('endSession', () => {
  it("drops the account's own data with the session", async () => {
    const signOut = jest.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ signOut });
    useCoinBalanceStore.setState({
      data: { myCoinBalance: { balance: 40, earn_pct: 5 } } as never,
    });
    useLoyaltyTeaserStore.setState({
      data: { myReferral: { coins_per_referral: 50 } } as never,
    });

    await endSession();

    expect(signOut).toHaveBeenCalled();
    expect(useCoinBalanceStore.getState().data).toBeUndefined();
    expect(useLoyaltyTeaserStore.getState().data).toBeUndefined();
  });
});
