/**
 * Gift card detail › Purchase payment — the charge breakdown with a coupon, the
 * issue and email steps in every state, and the dashes for what a payment did
 * not record.
 */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import PaymentSection from '../../src/pages/gift-cards/virtual/detail/PaymentSection';
import { renderWithProviders } from '../testkit';
import { makeDetailPayment } from '../mocks/virtual-detail.mock';

const fact = (label: string) =>
  screen.getAllByTestId('info-row').find((row) => row.firstChild?.textContent === label) as HTMLElement;

describe('PaymentSection steps and breakdown', () => {
  it('shows the coupon with its discount, the steps that failed or were skipped, and why the email failed', () => {
    renderWithProviders(
      <PaymentSection
        payment={makeDetailPayment({
          coupon_code: 'DIWALI10',
          coupon_discount: 150,
          coins_redeemed: 50,
          total: 1300,
          issue_step_status: 'SKIPPED',
          email_step_status: 'FAILED',
          email_step_detail: 'Mailbox meera@duncit.com rejected the message',
        })}
      />,
    );
    expect(fact('Coupon')).toHaveTextContent('DIWALI10 (−₹150)');
    expect(fact('Coins used')).toHaveTextContent('₹50');
    expect(fact('Total charged')).toHaveTextContent('₹1,300');
    expect(fact('GST')).toHaveTextContent('₹229');
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('Mailbox meera@duncit.com rejected the message')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open in Finance/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/payment-logs\/6b02a7e5fe77cbb04987fe1b$/),
    );
  });

  it('reads a step still in flight, or one in a state it does not know, as pending', () => {
    renderWithProviders(
      <PaymentSection payment={makeDetailPayment({ issue_step_status: 'PENDING', email_step_status: 'QUEUED' })} />,
    );
    expect(screen.getAllByText('Pending')).toHaveLength(2);
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
  });

  it('dashes the invoice, gateway and paid time a payment never recorded', () => {
    renderWithProviders(
      <PaymentSection payment={makeDetailPayment({ invoice_no: null, gateway: '', paid_at: null, coupon_code: null })} />,
    );
    expect(fact('Invoice')).toHaveTextContent('—');
    expect(fact('Gateway')).toHaveTextContent('—');
    expect(fact('Paid')).toHaveTextContent('—');
    expect(fact('Coupon')).toHaveTextContent('—');
    expect(screen.getAllByText('Done')).toHaveLength(2);
  });
});
