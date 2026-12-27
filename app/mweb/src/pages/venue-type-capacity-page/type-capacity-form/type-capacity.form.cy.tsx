import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fallbackT } from '../../../i18n/fallback';
import { setupConfig, setupVenue } from '../../venue-setup-shared/__tests__/fixtures';
import type { SetupVenue } from '../../venue-setup-shared/queries';
import { TypeCapacityForm } from '.';

const mount = (venue: Partial<SetupVenue> = {}, save = vi.fn().mockResolvedValue(undefined)) => {
  render(<TypeCapacityForm venue={setupVenue(venue)} config={setupConfig()} save={save} />);
  return save;
};

const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
const label = (i: number) => `field-capacity_items.${i}.label`;
const capacity = (i: number) => `field-capacity_items.${i}.capacity`;
const submit = () => fireEvent.click(screen.getByTestId('venue-type-capacity-save'));

describe('TypeCapacityForm', () => {
  it('shows the venue’s type and spaces with their total, and keeps Save off until something changes', () => {
    mount();
    expect(screen.getByTestId('venue-type-Cafe')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('venue-type-Studio')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId(label(0))).toHaveValue('Main hall');
    expect(screen.getByTestId('capacity-total')).toHaveTextContent(fallbackT('partners.venueSetup.capacityTotal', { vars: { total: 40 } }));
    expect(screen.queryByTestId('venue-type-capacity-locked')).toBeNull();
    expect(screen.getByText(fallbackT('partners.venueSetup.venueTypeHint'))).toBeInTheDocument();
    expect(screen.getByTestId('venue-type-capacity-save')).toBeDisabled();
  });

  it('shows an approved venue’s type as fixed, with the reason', () => {
    mount({ status: 'APPROVED' });
    expect(screen.getByTestId('venue-type-capacity-locked')).toHaveTextContent(fallbackT('partners.venueSetup.typeLocked'));
    expect(screen.getByTestId('venue-type-locked')).toHaveTextContent('Cafe');
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByText(fallbackT('partners.venueSetup.venueTypeLockedHint'))).toBeInTheDocument();
  });

  it('lets a venue approved without a type pick one', async () => {
    const save = mount({ status: 'APPROVED', venue_type: '' });
    expect(screen.queryByTestId('venue-type-capacity-locked')).toBeNull();
    fireEvent.click(screen.getByTestId('venue-type-Studio'));
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ venue_type: 'Studio' })));
  });

  it('adds spaces up to the server’s limit, then says the limit is reached', () => {
    mount();
    fireEvent.click(screen.getByTestId('capacity-add'));
    fireEvent.click(screen.getByTestId('capacity-add'));
    expect(screen.getByTestId('capacity-item-2')).toBeInTheDocument();
    expect(screen.getByTestId('capacity-add')).toBeDisabled();
    expect(screen.getByTestId('capacity-limit')).toHaveTextContent(fallbackT('partners.venueSetup.capacityLimit', { vars: { max: 3 } }));
  });

  it('keeps only digits in a capacity and adds every space to the total', () => {
    mount();
    fireEvent.click(screen.getByTestId('capacity-add'));
    type(capacity(1), '2a5');
    expect(screen.getByTestId(capacity(1))).toHaveValue('25');
    expect(screen.getByTestId('capacity-total')).toHaveTextContent(fallbackT('partners.venueSetup.capacityTotal', { vars: { total: 65 } }));
  });

  it('asks for a type and at least one space before saving anything', async () => {
    const save = mount({ venue_type: null });
    fireEvent.click(screen.getByTestId('capacity-item-0-remove'));
    expect(screen.queryByTestId('capacity-total')).toBeNull();
    submit();
    expect(await screen.findByTestId('venue-type-error')).toHaveTextContent(fallbackT('partners.venueSetup.venueTypeRequired'));
    expect(screen.getByTestId('capacity-list-error')).toHaveTextContent(fallbackT('partners.venueSetup.capacityRequired'));
    expect(save).not.toHaveBeenCalled();
  });

  it('names what each incomplete space is missing', async () => {
    const save = mount();
    fireEvent.click(screen.getByTestId('capacity-add'));
    fireEvent.click(screen.getByTestId('capacity-add'));
    type(capacity(0), '0');
    type(capacity(2), '100001');
    submit();
    expect(await screen.findByTestId('capacity_items.0.capacity-error')).toHaveTextContent(fallbackT('partners.venueSetup.capacityMin'));
    expect(screen.getByTestId('capacity_items.1.label-error')).toHaveTextContent(fallbackT('partners.venueSetup.capacityLabelRequired'));
    expect(screen.getByTestId('capacity_items.1.capacity-error')).toHaveTextContent(fallbackT('partners.venueSetup.capacityNumber'));
    expect(screen.getByTestId('capacity_items.2.capacity-error')).toHaveTextContent(fallbackT('partners.venueSetup.capacityMax'));
    expect(save).not.toHaveBeenCalled();
  });

  it('saves only the type and the spaces, says so and turns Save off again', async () => {
    const save = mount();
    fireEvent.click(screen.getByTestId('venue-type-Studio'));
    fireEvent.click(screen.getByTestId('capacity-add'));
    type(label(1), '  Terrace ');
    type(capacity(1), '25');
    submit();
    expect(await screen.findByTestId('venue-type-capacity-saved')).toHaveTextContent(fallbackT('partners.venueSetup.saved'));
    expect(save).toHaveBeenCalledWith({
      venue_type: 'Studio',
      capacity_items: [
        { label: 'Main hall', capacity: 40 },
        { label: 'Terrace', capacity: 25 },
      ],
    });
    await waitFor(() => expect(screen.getByTestId('venue-type-capacity-save')).toBeDisabled());
  });

  it('shows the server’s reason when it refuses, and keeps the edit', async () => {
    mount({}, vi.fn().mockRejectedValue(new Error('Type is locked')));
    fireEvent.click(screen.getByTestId('venue-type-Studio'));
    submit();
    expect(await screen.findByTestId('venue-type-capacity-error')).toHaveTextContent('Type is locked');
    expect(screen.queryByTestId('venue-type-capacity-saved')).toBeNull();
    expect(screen.getByTestId('venue-type-capacity-save')).toBeEnabled();
  });

  it('says “could not save” when the refusal carries no words', async () => {
    mount({}, vi.fn().mockRejectedValue({ errors: [{ message: '' }] }));
    fireEvent.click(screen.getByTestId('venue-type-Studio'));
    submit();
    expect(await screen.findByTestId('venue-type-capacity-error')).toHaveTextContent(fallbackT('partners.venueSetup.saveFailed'));
  });
});
