import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TaxDeductionForm from './index';

type Props = ComponentProps<typeof TaxDeductionForm>;

const OFF: Props['values'] = {
  tds_enabled: false,
  tds_rate_pct: '0.1',
  tds_no_pan_rate_pct: '5',
  tds_threshold: '500000',
  tds_catch_up: true,
  tds_payout_kinds: ['HOST_PAYMENT'],
  tcs_enabled: false,
  tcs_rate_pct: '0.5',
  tcs_payout_kinds: ['VENUE_BILLING'],
  host_base: 'HOST_SHARE',
  ca_confirmation: '',
};

const props = (over: Partial<Props> = {}): Props => ({
  values: OFF,
  busy: false,
  onSubmit: vi.fn(),
  ...over,
});

const save = () => screen.getByRole('button', { name: 'Save' });
const box = (name: RegExp) => screen.getByRole('textbox', { name });
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const tdsSwitch = () => screen.getByRole('switch', { name: 'Deduct TDS from payouts' });

describe('TaxDeductionForm', () => {
  it('is named for its rules and sends the figures as numbers once something changed', async () => {
    const p = props();
    render(<TaxDeductionForm {...p} />);
    expect(screen.getByRole('form', { name: 'TDS and TCS rules' })).toBeInTheDocument();
    expect(save()).toBeDisabled();

    type(box(/TDS rate \(%\)/), '1');
    fireEvent.click(save());

    await waitFor(() =>
      expect(p.onSubmit).toHaveBeenCalledWith({
        ...OFF,
        tds_rate_pct: 1,
        tds_no_pan_rate_pct: 5,
        tds_threshold: 500000,
        tcs_rate_pct: 0.5,
      })
    );
  });

  it('refuses a rate over its bound, and an empty box rather than reading it as 0', async () => {
    const p = props();
    render(<TaxDeductionForm {...p} />);
    type(box(/TDS rate \(%\)/), '5.01');
    type(box(/TCS rate \(%\)/), '');
    fireEvent.click(save());

    expect(await screen.findByText('Enter a number from 0 to 5')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 0 to 2')).toBeInTheDocument();
    expect(p.onSubmit).not.toHaveBeenCalled();
  });

  it('will not switch a tax on until a CA confirmation is written', async () => {
    const p = props();
    render(<TaxDeductionForm {...p} />);
    fireEvent.click(tdsSwitch());
    fireEvent.click(save());
    expect(await screen.findByText('Write who confirmed these rules, and when')).toBeInTheDocument();
    expect(p.onSubmit).not.toHaveBeenCalled();

    type(box(/CA confirmation/), 'CA A. Sharma, 2 Jan 2027');
    fireEvent.click(save());
    await waitFor(() =>
      expect(p.onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ tds_enabled: true, ca_confirmation: 'CA A. Sharma, 2 Jan 2027' })
      )
    );
  });

  it('will not switch a tax on with no payout to take it from', async () => {
    const p = props({ values: { ...OFF, tds_payout_kinds: [], ca_confirmation: 'CA A. Sharma, 2 Jan 2027' } });
    render(<TaxDeductionForm {...p} />);
    fireEvent.click(tdsSwitch());
    fireEvent.click(save());

    expect(await screen.findByText('Choose at least one payout')).toBeInTheDocument();
    expect(p.onSubmit).not.toHaveBeenCalled();
  });

  it("shows the server's refusal and cannot be sent twice while saving", () => {
    render(<TaxDeductionForm {...props({ busy: true, errorMessage: 'Only Finance can change TDS' })} />);
    expect(screen.getByText('Only Finance can change TDS')).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it('re-opens clean on what the server stored', async () => {
    const p = props();
    const { rerender } = render(<TaxDeductionForm {...p} />);
    type(box(/TDS rate \(%\)/), '1');
    await waitFor(() => expect(save()).toBeEnabled());

    rerender(<TaxDeductionForm {...p} values={{ ...OFF, tds_rate_pct: '1' }} />);

    await waitFor(() => expect(save()).toBeDisabled());
    expect(box(/TDS rate \(%\)/)).toHaveValue('1');
  });

  it('warns once a figure is not the one the law sets', () => {
    render(<TaxDeductionForm {...props()} />);
    expect(screen.queryByText(/Have your CA confirm another/)).not.toBeInTheDocument();

    type(box(/TDS rate \(%\)/), '1');

    expect(screen.getByText(/The law sets 0\.1% for e-commerce participants/)).toBeInTheDocument();
  });
});
