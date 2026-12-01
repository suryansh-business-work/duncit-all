import { waAccount } from '@/test-utils';
import { accountNames, messageAccount } from '../accounts';

/** Which linked account a row or a message belongs to, in words. */

const SALES = waAccount();
const PUNE = waAccount({ id: 'acc2', phone: '919800000002', name: null });

describe('accountNames', () => {
  it('names each account, and one that is logged out by its number', () => {
    expect(accountNames(['919812345678', '919800000002', '919800000009'], [SALES, PUNE])).toBe(
      'Duncit Sales (+919812345678), +919800000002, +919800000009',
    );
  });

  it('is empty for a row no account is known for', () => {
    expect(accountNames([], [SALES])).toBe('');
  });
});

describe('messageAccount', () => {
  it('names the account once two are linked, connected or not', () => {
    const off = { ...PUNE, status: 'DISCONNECTED' as const };
    expect(messageAccount('919800000002', [SALES, off])).toBe('+919800000002');
    expect(messageAccount('919800000009', [SALES, off])).toBe('+919800000009');
  });

  it('says nothing for one linked account, nor for a message stored without one', () => {
    const linking = { ...PUNE, is_linked: false };
    expect(messageAccount('919812345678', [SALES, linking])).toBeNull();
    expect(messageAccount(null, [SALES, PUNE])).toBeNull();
    expect(messageAccount(undefined, [SALES, PUNE])).toBeNull();
  });
});
