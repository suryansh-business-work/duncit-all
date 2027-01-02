/**
 * The Coupons screen: running offers on top with their countdown, every other
 * usable code below, each one copyable. A tapped offer notification names its
 * code in the URL, which leads the list and is read again if it was not there.
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyCouponRow } from '@duncit/utils';

import CouponsPage from '..';
import { MY_COUPONS } from '../queries';

const notify = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('../../../components/notify', () => notify);

const coupon = (code: string, over: Partial<MyCouponRow> = {}): MyCouponRow & { __typename: string } => ({
  __typename: 'MyCoupon',
  id: code,
  code,
  description: `${code} saver`,
  discount_pct: 10,
  min_order_amount: 0,
  valid_until: null,
  expires_in_seconds: null,
  offer_title: null,
  offer_message: null,
  ...over,
});
const offer = (code: string, seconds: number) =>
  coupon(code, { offer_title: `${code} offer`, offer_message: `${code} message`, expires_in_seconds: seconds });

const answer = (rows: MyCouponRow[]): MockedResponse => ({
  request: { query: MY_COUPONS },
  result: { data: { myCoupons: rows } },
});
const failure: MockedResponse = { request: { query: MY_COUPONS }, error: new Error('offline') };

const open = (mocks: MockedResponse[], path = '/coupons') =>
  render(
    <MockedProvider mocks={mocks}>
      <ThemeProvider theme={createTheme()}>
        <MemoryRouter initialEntries={[path]}>
          <CouponsPage />
        </MemoryRouter>
      </ThemeProvider>
    </MockedProvider>,
  );

const codesIn = (testId: string) =>
  [...screen.getByTestId(testId).querySelectorAll('[data-testid^="coupon-copy-"]')].map((button) =>
    button.getAttribute('data-testid')?.replace('coupon-copy-', ''),
  );

const writeText = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText }, configurable: true });
  Object.defineProperty(globalThis, 'isSecureContext', { value: true, configurable: true });
});

describe('the Coupons screen', () => {
  const rows = [
    coupon('WELCOME', { min_order_amount: 199, valid_until: '2099-01-22T10:00:00.000Z', expires_in_seconds: 30 * 86_400 }),
    offer('LATE', 7200),
    offer('SOON', 1800),
  ];

  it('shows the running offers first to end on top, each counting down, then the other codes', async () => {
    open([answer(rows)]);
    expect(screen.getByTestId('coupons-loading')).toBeInTheDocument();
    await screen.findByTestId('coupons-running');

    expect(codesIn('coupons-running')).toEqual(['SOON', 'LATE']);
    expect(codesIn('coupons-yours')).toEqual(['WELCOME']);
    const [soon, late] = screen.getAllByRole('timer');
    expect(soon).toHaveAttribute('data-urgent', 'true');
    expect(soon).toHaveTextContent(/0:(30:00|29:5\d)/);
    expect(late).not.toHaveAttribute('data-urgent');
    expect(screen.getByText('SOON message')).toBeInTheDocument();
    expect(screen.getByTestId('coupon-WELCOME')).toHaveTextContent(/199/);
    expect(screen.getByTestId('coupon-WELCOME')).toHaveTextContent('2099');
  });

  it('copies a code and says so, or says it could not', async () => {
    open([answer(rows)]);
    writeText.mockResolvedValueOnce(undefined);
    fireEvent.click(await screen.findByTestId('coupon-copy-SOON'));
    await waitFor(() => expect(notify.notifySuccess).toHaveBeenCalledWith(expect.stringContaining('SOON')));
    expect(writeText).toHaveBeenCalledWith('SOON');

    writeText.mockRejectedValueOnce(new Error('denied'));
    fireEvent.click(screen.getByTestId('coupon-copy-LATE'));
    await waitFor(() => expect(notify.notifyError).toHaveBeenCalled());
  });

  it('puts the code a notification named on top', async () => {
    open([answer(rows)], '/coupons?code=LATE');
    await screen.findByTestId('coupons-running');
    expect(codesIn('coupons-running')).toEqual(['LATE', 'SOON']);
  });

  it('reads again when the named code was not there yet', async () => {
    open([answer([offer('SOON', 1800)]), answer([offer('SOON', 1800), offer('NEW', 7200)])], '/coupons?code=NEW');
    await screen.findByTestId('coupon-NEW');
    expect(codesIn('coupons-running')).toEqual(['NEW', 'SOON']);
  });

  it('drops a code the moment it ends', async () => {
    open([answer([offer('BLINK', 1)])]);
    await screen.findByTestId('coupon-BLINK');
    await waitFor(() => expect(screen.queryByTestId('coupon-BLINK')).not.toBeInTheDocument(), { timeout: 4000 });
    expect(screen.getByTestId('coupons-empty')).toBeInTheDocument();
  });

  it('says when there is nothing to show', async () => {
    open([answer([])]);
    expect(await screen.findByTestId('coupons-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('coupons-running')).not.toBeInTheDocument();
  });

  it('offers a retry when the codes cannot be read', async () => {
    open([failure, answer([coupon('BACK')])]);
    const error = await screen.findByTestId('coupons-error');
    fireEvent.click(error.querySelector('button') as HTMLButtonElement);
    expect(await screen.findByTestId('coupon-BACK')).toBeInTheDocument();
  });
});
