import { describe, expect, it, vi } from 'vitest';
import { useMemo } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '@duncit/app-settings';
import { makeBookingOffersSchema, type BookingOffersValues } from '@duncit/forms/schemas';
import AutoAcceptField from '../src/offers/settings/AutoAcceptField';

/** The booking-offers form cut down to the auto-accept switch, under its own rules. */
function AutoAcceptForm({ on, disabled, onSubmit }: Readonly<{ on: boolean; disabled?: boolean; onSubmit: (v: BookingOffersValues) => void }>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBookingOffersSchema(t), [t]);
  const { control, handleSubmit } = useForm<BookingOffersValues>({
    resolver: zodResolver(schema),
    defaultValues: { min_guests: '', response_hours: '', min_business: [{ model: 'FLAT', amount: '900' }], min_spend: '0', free_booking: false, auto_accept: on },
  });
  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))}>
      <AutoAcceptField control={control} idPrefix="offers" disabled={disabled} />
      <button type="submit">Save</button>
    </form>
  );
}

const LABEL = 'Auto-accept offers that meet your minimums';

const renderField = (on: boolean, disabled?: boolean) => {
  const onSubmit = vi.fn();
  render(<AutoAcceptForm on={on} disabled={disabled} onSubmit={onSubmit} />);
  return { onSubmit, toggle: screen.getByRole('switch', { name: LABEL }) };
};

const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

describe('AutoAcceptField', () => {
  it('shows the stored switch inside its highlighted box, with a hint that the pod goes live at once', () => {
    expect(renderField(false).toggle).not.toBeChecked();
    expect(screen.getByTestId('offers-auto-accept')).toBeInTheDocument();
    expect(screen.getByText(/the pod is booked and goes live at once/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: LABEL })).toHaveAttribute('aria-describedby', 'offers-auto-accept-hint');
  });

  it('explains behind its ⓘ that free requests and counter-offers still wait for the venue', async () => {
    renderField(false);
    fireEvent.mouseOver(screen.getByRole('button', { name: `About ${LABEL}` }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/Free requests, free pods and counter-offers still wait for you/);
  });

  it('warns before turning it on, and stays off when the owner keeps it off', async () => {
    const { toggle, onSubmit } = renderField(false);
    fireEvent.click(toggle);
    expect(screen.getByRole('dialog', { name: 'Turn on auto-accept?' })).toHaveTextContent(/booked straight away/);
    expect(toggle).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Keep it off' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toggle).not.toBeChecked();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].auto_accept).toBe(false);
  });

  it('turns on only once the owner confirms the warning, and saves it', async () => {
    const { toggle, onSubmit } = renderField(false);
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, turn it on' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toggle).toBeChecked();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].auto_accept).toBe(true);
  });

  it('turns off at once, with no warning', async () => {
    const { toggle, onSubmit } = renderField(true);
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(toggle).not.toBeChecked();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].auto_accept).toBe(false);
  });

  it('locks the switch while the form saves', () => {
    expect(renderField(false, true).toggle).toBeDisabled();
  });
});
