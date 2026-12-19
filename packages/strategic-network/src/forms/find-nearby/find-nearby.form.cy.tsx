import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { centre, centres, nearbyMap, neverMade } from '../../../__tests__/nearby-fixtures';
import { fallbackT as t } from '../../i18n';
import { FindNearbyForm } from '.';

const open = (over: Partial<Parameters<typeof FindNearbyForm>[0]> = {}) => {
  const props = { map: nearbyMap(), centres: centres(), reading: false, onSubmit: vi.fn(async () => undefined), onReadAgain: vi.fn(), onCancel: vi.fn(), ...over };
  render(<FindNearbyForm {...props} />);
  return props;
};
const submit = () => fireEvent.click(screen.getByTestId('find-nearby'));
const radius = (value: string) => fireEvent.change(screen.getByTestId('nearby-radius'), { target: { value } });
const range = t('strategic.research.radiusRange', { vars: { min: 0.5, max: 50 } });

describe('FindNearbyForm', () => {
  it('lists every address under its source, one choice in all', () => {
    open();
    expect(within(screen.getByTestId('nearby-centres-ONBOARDING')).getByRole('radio')).not.toBeChecked();
    expect(within(screen.getByTestId('nearby-centres-EVENT')).getByRole('radio')).toBeChecked();
    expect(screen.getByTestId('nearby-centres-INSTAGRAM')).toHaveTextContent('Area only, so distances are approximate');
    expect(screen.queryByTestId('nearby-centres-CRM')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open post' })).toHaveAttribute('href', 'https://instagram.com/p/abc');
    fireEvent.click(screen.getByRole('radio', { name: /Studio Two/ }));
    expect(screen.getAllByRole<HTMLInputElement>('radio').filter((one) => one.checked)).toHaveLength(1);
  });

  it('sends the address, a typed radius and who to look for', async () => {
    const { onSubmit } = open();
    fireEvent.click(screen.getByRole('radio', { name: /Versova/ }));
    radius('7.5');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hosts' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Creators' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hosts' }));
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ centre_key: 'home-1', radius_km: 7.5, types: ['HOST', 'VENUE', 'COMMUNITY'] }));
  });

  it('takes a common radius in one press', async () => {
    const { onSubmit } = open();
    expect(screen.getByTestId('nearby-radius-5')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('nearby-radius-25'));
    expect(screen.getByTestId('nearby-radius')).toHaveValue(25);
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ radius_km: 25 })));
  });

  it('refuses an empty radius, one out of range, and nobody to look for', async () => {
    const { onSubmit } = open();
    radius('');
    for (const name of ['Hosts', 'Venues', 'Creators', 'Communities']) fireEvent.click(screen.getByRole('checkbox', { name }));
    submit();
    expect(await screen.findByText(range)).toBeInTheDocument();
    expect(screen.getByText(t('strategic.research.lookRequired'))).toBeInTheDocument();
    radius('51');
    submit();
    expect(await screen.findByText(range)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("starts on the first address when the list's own is no longer on offer", async () => {
    const { onSubmit } = open({ map: nearbyMap({ centre: centre({ key: 'gone' }) }) });
    expect(screen.getByRole('radio', { name: /Clay Cafe/ })).toBeChecked();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ centre_key: 'event-1' })));
  });

  it('cannot search without an address, and says what to do', () => {
    open({ map: neverMade(), centres: centres({ options: [], instagram: { handle: '', status: 'NONE', message: '' } }), onCancel: undefined });
    expect(screen.getByText(t('strategic.nearby.centre.none'))).toBeInTheDocument();
    expect(screen.getByTestId('find-nearby')).toBeDisabled();
    expect(screen.getByTestId('nearby-instagram-note')).toHaveTextContent('No Instagram account is on record.');
    expect(screen.queryByTestId('nearby-instagram-again')).toBeNull();
    expect(screen.queryByRole('button', { name: t('strategic.cancel') })).toBeNull();
  });

  it('reads Instagram again, and waits while it does', () => {
    const { onReadAgain } = open();
    expect(screen.queryByTestId('nearby-instagram-note')).toBeNull();
    fireEvent.click(screen.getByTestId('nearby-instagram-again'));
    expect(onReadAgain).toHaveBeenCalledOnce();
  });

  it('locks that button while Instagram is being read', () => {
    open({ reading: true });
    expect(screen.getByTestId('nearby-instagram-again')).toBeDisabled();
  });
});
