import { ticketMoneySplit } from '../../podTicketMoney';

/**
 * Duncit Coins are Duncit's to pay for: a booking paid partly in coins must
 * settle exactly like one paid in full cash. These pin the split the pod
 * waterfall is computed from.
 */
describe('ticketMoneySplit', () => {
  it('leaves an all-cash booking as it was', () => {
    expect(ticketMoneySplit({ total: 1000 })).toEqual({ cash: 1000, coins: 0, total: 1000 });
  });

  it('counts every coin spent as a rupee beside the cash (the ₹3000 pod, ₹1000 of it in coins)', () => {
    expect(ticketMoneySplit({ total: 2000, coins_redeemed: 1000 })).toEqual({ cash: 2000, coins: 1000, total: 3000 });
  });

  it('settles a bill cleared by coins on the coins, less the round-off that is Duncit’s', () => {
    // ₹101.47 rounded up to ₹102, all of it paid in coins: nothing charged.
    expect(ticketMoneySplit({ total: 0, round_off: 0.53, coins_redeemed: 102 })).toEqual({
      cash: 0,
      coins: 101.47,
      total: 101.47,
    });
  });

  it('takes the round-off off the cash once, whether or not coins paid part of the bill', () => {
    // A ₹499.60 bill rounded to ₹500; ₹100 of it in coins, ₹400 charged.
    expect(ticketMoneySplit({ total: 400, round_off: 0.4, coins_redeemed: 100 })).toEqual({
      cash: 399.6,
      coins: 100,
      total: 499.6,
    });
    expect(ticketMoneySplit({ total: 500, round_off: 0.4 })).toEqual({ cash: 499.6, coins: 0, total: 499.6 });
  });

  it('keeps product and rental money out, taking it off the cash first', () => {
    const products = { product_cost_total: 300, rental_total: 200 };
    expect(ticketMoneySplit({ total: 1300, coins_redeemed: 200, metadata: products })).toEqual({
      cash: 800,
      coins: 200,
      total: 1000,
    });
    // ₹100 cash cannot cover ₹500 of products: the coins paid the rest of them
    // and all ₹300 of the tickets.
    expect(ticketMoneySplit({ total: 100, coins_redeemed: 700, metadata: products })).toEqual({
      cash: 0,
      coins: 300,
      total: 300,
    });
  });

  it('nets out a backout: the cash refunded and the coins credited back', () => {
    // 3 seats of ₹1000 (₹2000 cash + 1000 coins); one seat released with a 10%
    // deduction: ₹900 cash back and 450 coins back.
    expect(
      ticketMoneySplit({ total: 2000, coins_redeemed: 1000, metadata: { refunded_amount: 900 } }, 450)
    ).toEqual({ cash: 1100, coins: 550, total: 1650 });
  });

  it('never gives back more coins than the booking spent', () => {
    expect(ticketMoneySplit({ total: 1000, coins_redeemed: 100 }, 500)).toEqual({ cash: 1000, coins: 0, total: 1000 });
  });

  it('reads missing or broken figures as nothing paid', () => {
    expect(ticketMoneySplit({})).toEqual({ cash: 0, coins: 0, total: 0 });
    expect(ticketMoneySplit({ total: null, coins_redeemed: null, metadata: null }, Number.NaN)).toEqual({
      cash: 0,
      coins: 0,
      total: 0,
    });
    expect(ticketMoneySplit({ total: -50, coins_redeemed: -10, metadata: { refunded_amount: 'x' } }, -5)).toEqual({
      cash: 0,
      coins: 0,
      total: 0,
    });
  });

  it('settles nothing once everything was refunded', () => {
    expect(
      ticketMoneySplit({ total: 2000, coins_redeemed: 1000, metadata: { refunded_amount: 2000 } }, 1000)
    ).toEqual({ cash: 0, coins: 0, total: 0 });
  });
});
