import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import HostReviewCommission from './HostReviewCommission';

const field = () => screen.getByLabelText('Host commission percentage');

/** Blur (or Enter) fires an async save; flush it so `savedRef` has settled
 * before the next assertion. */
const settle = async (fire: () => void) => {
  await act(async () => {
    fire();
  });
};

const ownField = () => screen.getByLabelText('External venue commission percentage');

const renderField = (props?: Partial<Parameters<typeof HostReviewCommission>[0]>) => {
  const onSave = vi.fn().mockResolvedValue(true);
  render(
    <HostReviewCommission value={null} ownValue={null} defaultPct={12} defaultOwnPct={null} saving={false} onSave={onSave} onSaveOwn={vi.fn()} {...props} />,
  );
  return onSave;
};

describe('HostReviewCommission', () => {
  it('opens empty on the finance default when the host has no override', () => {
    renderField();
    expect(field()).toHaveValue(null);
    expect(field()).toHaveAttribute('placeholder', '12');
    expect(field()).not.toBeRequired();
    expect(
      screen.getByText('Finance default is 12%. Leave empty to follow it; 0 means no commission.'),
    ).toBeInTheDocument();
  });

  it('shows a saved 0 as 0, not as the default', () => {
    renderField({ value: 0 });
    expect(field()).toHaveValue(0);
  });

  it('saves 0 as 0, and an emptied field as null', async () => {
    const onSave = renderField({ value: 18 });
    fireEvent.change(field(), { target: { value: '0' } });
    await settle(() => fireEvent.blur(field()));
    fireEvent.change(field(), { target: { value: '' } });
    await settle(() => fireEvent.blur(field()));
    expect(onSave.mock.calls).toEqual([[0], [null]]);
  });

  // Edited in the Hosts console; the reviewer only reads them beside the commission.
  it("shows the host's offer pricing switches read-only, a followed one following the venue", () => {
    renderField({ pricing: { venue_gst_inclusive: true, venue_commission_inclusive: null } });
    expect(screen.getByTestId('host-pricing-inclusion-line')).toHaveTextContent(
      'Venue offer pricing — Venue GST: Included in the price · Duncit commission: Follows the venue’s setting',
    );
  });

  it('reads a host with no switches stored as following the venue for both', () => {
    renderField();
    expect(screen.getByTestId('host-pricing-inclusion-line')).toHaveTextContent(
      'Venue GST: Follows the venue’s setting · Duncit commission: Follows the venue’s setting',
    );
  });

  it("seeds from the host's own override when there is one", () => {
    renderField({ value: 18 });
    expect(field()).toHaveValue(18);
  });

  // Writing the default back as a per-host override would silently pin this
  // host to today's number, so an untouched field must save nothing.
  it('saves nothing when the field is blurred untouched', async () => {
    const onSave = renderField();
    await settle(() => fireEvent.blur(field()));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves the edited value on blur', async () => {
    const onSave = renderField();
    fireEvent.change(field(), { target: { value: '20' } });
    await settle(() => fireEvent.blur(field()));
    expect(onSave).toHaveBeenCalledWith(20);
  });

  it('saves on Enter without waiting for a click elsewhere', async () => {
    const onSave = renderField();
    fireEvent.change(field(), { target: { value: '7' } });
    await settle(() => fireEvent.keyDown(field(), { key: 'Enter' }));
    expect(onSave).toHaveBeenCalledWith(7);
  });

  it('ignores other keys', async () => {
    const onSave = renderField();
    fireEvent.change(field(), { target: { value: '7' } });
    await settle(() => fireEvent.keyDown(field(), { key: 'a' }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('does not re-save the same value twice', async () => {
    const onSave = renderField();
    fireEvent.change(field(), { target: { value: '20' } });
    await settle(() => fireEvent.blur(field()));
    expect(onSave).toHaveBeenCalledTimes(1);

    await settle(() => fireEvent.blur(field()));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  // A failed save must stay retryable — the value the reviewer typed is still
  // the value that is not in the database.
  it('retries the same value after a failed save', async () => {
    const onSave = vi.fn().mockResolvedValue(false);
    render(<HostReviewCommission value={null} ownValue={null} defaultPct={12} defaultOwnPct={null} saving={false} onSave={onSave} onSaveOwn={vi.fn()} />);
    fireEvent.change(field(), { target: { value: '20' } });
    await settle(() => fireEvent.blur(field()));
    expect(onSave).toHaveBeenCalledTimes(1);

    await settle(() => fireEvent.blur(field()));
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['101', 'above 100'],
    ['-1', 'below 0'],
  ])('refuses to save %s (%s)', async (value) => {
    const onSave = renderField();
    fireEvent.change(field(), { target: { value } });
    await settle(() => fireEvent.blur(field()));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a number between 0 and 100.')).toBeInTheDocument();
  });

  it('disables the field and shows a saving hint while the write is in flight', () => {
    renderField({ saving: true });
    expect(field()).toBeDisabled();
    expect(screen.getByTestId('commission-saving')).toBeInTheDocument();
  });

  it('saves the own-venue commission on its own, leaving the Duncit venue one alone', async () => {
    const onSaveOwn = vi.fn().mockResolvedValue(true);
    const onSave = renderField({ defaultOwnPct: 25, onSaveOwn });
    expect(ownField()).toHaveAttribute('placeholder', '25');
    expect(screen.getByText('Finance default is 25%. Leave empty to follow it; 0 means no commission.')).toBeInTheDocument();
    fireEvent.change(ownField(), { target: { value: '30' } });
    await settle(() => fireEvent.blur(ownField()));
    expect(onSaveOwn).toHaveBeenCalledWith(30);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('says the host cannot use their own venue until a rate exists, and saves an emptied one as null', async () => {
    const onSaveOwn = vi.fn().mockResolvedValue(true);
    renderField({ ownValue: 20, onSaveOwn });
    expect(ownField()).toHaveValue(20);
    expect(screen.getByText(/Finance has no default yet/)).toBeInTheDocument();
    fireEvent.change(ownField(), { target: { value: '' } });
    await settle(() => fireEvent.blur(ownField()));
    expect(onSaveOwn).toHaveBeenCalledWith(null);
  });
});
