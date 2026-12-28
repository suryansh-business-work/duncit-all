import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it } from 'vitest';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import DeductedNotice from '../DeductedNotice';

const mount = (RefundDays: OpHandler) => {
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={opLink({ RefundDays }).link}>
      <DeductedNotice />
    </MockedProvider>,
  );
  return screen.getByTestId('payment-deducted-notice');
};
const set = (refund_processing_days: number) => () => ({ publicFinanceSettings: { __typename: 'PublicFinanceSettings', refund_processing_days } });

describe('DeductedNotice', () => {
  it('gives the refund time Finance has set, and none before it is known', async () => {
    const notice = mount(set(9));
    expect(notice).not.toHaveTextContent(/\d/);
    await waitFor(() => expect(notice).toHaveTextContent('within 9 days'));
  });

  it('says one day, not one days', async () => {
    const notice = mount(set(1));
    await waitFor(() => expect(notice).toHaveTextContent('within 1 day.'));
  });

  it('promises no time when it cannot be read', async () => {
    const notice = mount(() => {
      throw new Error('offline');
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(notice).toHaveTextContent('we will refund it to the way you paid.');
    expect(notice).not.toHaveTextContent(/\d/);
  });
});
