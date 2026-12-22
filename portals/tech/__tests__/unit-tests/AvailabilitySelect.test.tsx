import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { memberApp, mobilePlatform } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import AvailabilitySelect from '../../src/pages/mobile-apps/overview/AvailabilitySelect';

const choose = async (name: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Sold in' }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByText(name));
};

beforeEach(() => resetOps());

describe('Where an application is sold', () => {
  it('shows India only by default and saves a change for that application and store', async () => {
    renderWithProviders(<AvailabilitySelect app={memberApp().app} platform={mobilePlatform({ platform: 'IOS' })} />);
    expect(screen.getByRole('combobox', { name: 'Sold in' })).toHaveTextContent('India only');
    await choose('Global');
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Availability saved.'));
    expect(mutation('SetMobileAvailability')).toHaveBeenCalledWith({
      variables: { app: memberApp().app, platform: 'IOS', availability: 'GLOBAL' },
    });
  });

  it('shows the API error text and keeps the choice when saving fails', async () => {
    mutation('SetMobileAvailability').mockRejectedValue(new Error('Choose India only or Global.'));
    renderWithProviders(<AvailabilitySelect app={memberApp().app} platform={mobilePlatform({ availability: 'GLOBAL' })} />);
    expect(screen.getByRole('combobox', { name: 'Sold in' })).toHaveTextContent('Global');
    await choose('India only');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith(expect.stringContaining('India only or Global')));
    expect(ops.notifySuccess).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: 'Sold in' })).toHaveTextContent('Global');
  });

  it('is off while a change is being saved', () => {
    ops.mutLoading.SetMobileAvailability = true;
    renderWithProviders(<AvailabilitySelect app={memberApp().app} platform={mobilePlatform({ platform: 'IOS' })} />);
    expect(screen.getByRole('combobox', { name: 'Sold in' })).toHaveAttribute('aria-disabled', 'true');
  });
});
