import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import ReleasePayrollForm, { dayKeyOfPicked, payDateBounds } from './index';

const TODAY = '2026-11-28';
const figures = { count: 2, net: 180000.5, held: 1 };

type Props = ComponentProps<typeof ReleasePayrollForm>;

const mount = (over: Partial<Props> = {}) => {
  const props: Props = {
    month: '2026-11',
    today: TODAY,
    scheduledPayDate: '2026-11-30',
    figures,
    busy: false,
    onClose: vi.fn(),
    onSubmit: vi.fn(),
    ...over,
  };
  render(
    <MockedProvider mocks={[]}>
      <ReleasePayrollForm {...props} />
    </MockedProvider>,
  );
  return props;
};

const payDate = () => screen.getByLabelText('Pay date');
/** A local-noon time, so the picked day is the same calendar day in every zone the suite runs in. */
const pick = (day: string) => fireEvent.change(payDate(), { target: { value: `${day}T12:00:00` } });
const review = () => fireEvent.click(screen.getByRole('button', { name: 'Review release' }));
const confirmStep = () => screen.findByRole('dialog', { name: 'Release and pay November 2026?' });

describe('pay date helpers', () => {
  it('offers today to sixty days ahead, and no bounds for a key that is not a day', () => {
    const { minDate, maxDate } = payDateBounds(TODAY);
    expect([minDate?.getFullYear(), minDate?.getMonth(), minDate?.getDate()]).toEqual([2026, 10, 28]);
    expect([maxDate?.getFullYear(), maxDate?.getMonth(), maxDate?.getDate()]).toEqual([2027, 0, 27]);
    expect(payDateBounds('soon')).toEqual({});
  });

  it('turns a picked date into its day key, and a cleared or half-typed one into nothing', () => {
    expect(dayKeyOfPicked(new Date(2026, 11, 5, 15, 30))).toBe('2026-12-05');
    expect(dayKeyOfPicked(null)).toBe('');
    expect(dayKeyOfPicked(new Date(Number.NaN))).toBe('');
  });
});

describe('ReleasePayrollForm — choosing the pay date', () => {
  it('names the month, shows what will be paid and defaults to the scheduled pay day', async () => {
    const props = mount();
    const dialog = screen.getByRole('dialog', { name: 'Release payroll for November 2026' });
    expect(within(dialog).getByText('Salaries to pay')).toBeInTheDocument();
    expect(within(dialog).getByText('2')).toBeInTheDocument();
    expect(within(dialog).getByText('₹1,80,000.50')).toBeInTheDocument();
    expect(within(dialog).getByText(/Held salaries not paid now: 1\./)).toBeInTheDocument();
    expect(within(dialog).getByText('Today, or up to 60 days ahead.')).toBeInTheDocument();

    review();
    const confirm = await confirmStep();
    expect(confirm).toHaveTextContent('Salaries to pay: 2. Net total: ₹1,80,000.50. Pay date: 30 Nov 2026.');
    // Not today, so nothing is said about payouts starting at once.
    expect(within(confirm).queryByText(/payouts start as soon as you confirm/)).not.toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('defaults to today when the scheduled pay day has passed, and says payouts start at once', async () => {
    mount({ scheduledPayDate: '2026-11-25', figures: { count: 3, net: 270000, held: 0 } });
    expect(screen.queryByText(/Held salaries not paid now/)).not.toBeInTheDocument();
    review();
    const confirm = await confirmStep();
    expect(confirm).toHaveTextContent('Pay date: 28 Nov 2026.');
    expect(within(confirm).getByText('The pay date is today, so payouts start as soon as you confirm.')).toBeInTheDocument();
    expect(within(confirm).queryByText(/Held salaries not paid now/)).not.toBeInTheDocument();
  });

  it('refuses a pay date in the past and releases nothing', async () => {
    const props = mount();
    pick('2026-11-20');
    review();
    expect(await screen.findByText('The pay date cannot be in the past')).toBeInTheDocument();
    expect(payDate()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog', { name: 'Release payroll for November 2026' })).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a pay date more than sixty days ahead, and a cleared one', async () => {
    mount();
    pick('2027-01-28');
    review();
    expect(await screen.findByText('The pay date can be at most 60 days ahead')).toBeInTheDocument();

    fireEvent.change(payDate(), { target: { value: '' } });
    review();
    expect(await screen.findByText('Choose a valid date')).toBeInTheDocument();
  });

  it('accepts the last day of the window', async () => {
    mount();
    pick('2027-01-27');
    review();
    expect(await confirmStep()).toHaveTextContent('Pay date: 27 Jan 2027.');
  });
});

describe('ReleasePayrollForm — confirming', () => {
  it('sends the chosen day and the trimmed note only after the explicit confirmation', async () => {
    const props = mount();
    pick('2026-12-05');
    fireEvent.change(screen.getByLabelText(/^Note/), { target: { value: '  Pay before the festival  ' } });
    review();
    const confirm = await confirmStep();
    expect(within(confirm).getByText('Your note: Pay before the festival')).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole('button', { name: 'Release and pay' }));
    expect(props.onSubmit).toHaveBeenCalledWith({ pay_on: '2026-12-05', note: 'Pay before the festival' });
  });

  it('goes back to the form with the choices kept', async () => {
    mount();
    pick('2026-12-05');
    review();
    fireEvent.click(within(await confirmStep()).getByRole('button', { name: 'Back' }));
    review();
    expect(await confirmStep()).toHaveTextContent('Pay date: 05 Dec 2026.');
  });

  it('restates the confirmation with the figures of a run that was re-read while it was open', async () => {
    const element = (current: Props['figures'], errorMessage?: string) => (
      <MockedProvider mocks={[]}>
        <ReleasePayrollForm
          month="2026-11"
          today={TODAY}
          scheduledPayDate="2026-11-30"
          figures={current}
          busy={false}
          errorMessage={errorMessage}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />
      </MockedProvider>
    );
    const { rerender } = render(element(figures));
    review();
    expect(await confirmStep()).toHaveTextContent('Salaries to pay: 2. Net total: ₹1,80,000.50.');
    rerender(element({ count: 3, net: 270000, held: 0 }, 'This payroll changed after you opened it.'));
    const confirm = await confirmStep();
    expect(confirm).toHaveTextContent('Salaries to pay: 3. Net total: ₹2,70,000.00.');
    expect(within(confirm).getByText('This payroll changed after you opened it.')).toBeInTheDocument();
  });

  it('shows the server’s refusal on the confirmation and cannot be left or sent twice while sending', async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <MockedProvider mocks={[]}>
        <ReleasePayrollForm month="2026-11" today={TODAY} scheduledPayDate="2026-11-30" figures={figures} busy={false} onClose={onClose} onSubmit={vi.fn()} />
      </MockedProvider>,
    );
    review();
    await confirmStep();
    rerender(
      <MockedProvider mocks={[]}>
        <ReleasePayrollForm
          month="2026-11"
          today={TODAY}
          scheduledPayDate="2026-11-30"
          figures={figures}
          busy
          errorMessage="Bank details are missing for Meera Nair."
          onClose={onClose}
          onSubmit={vi.fn()}
        />
      </MockedProvider>,
    );
    const confirm = await confirmStep();
    expect(within(confirm).getByText('Bank details are missing for Meera Nair.')).toBeInTheDocument();
    expect(within(confirm).getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(within(confirm).getByRole('button', { name: /Release and pay/ })).toBeDisabled();
    fireEvent.keyDown(confirm, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Cancel or Escape when nothing is being sent', async () => {
    const props = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(2));
  });
});
