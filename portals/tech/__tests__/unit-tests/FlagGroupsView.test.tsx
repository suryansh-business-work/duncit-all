import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { makeFeatureFlag } from '../mocks/feature-flag.mock';
import { QUERY } from '../../src/pages/feature-flags-page/queries';
import FlagGroupsView from '../../src/pages/feature-flags-page/FlagGroupsView';

const flags = [
  makeFeatureFlag({ id: 'g', key: 'support', name: 'Support', description: 'Help for members', enabled: false, is_system: true }),
  makeFeatureFlag({
    id: 'c1',
    key: 'support_callback_request',
    name: 'Request a Callback',
    description: 'Ask support to call back',
    enabled: true,
    effective_enabled: false,
    parent_key: 'support',
    is_system: true,
  }),
  makeFeatureFlag({ id: 'c2', key: 'support_sos', name: 'SOS Alert', description: '', enabled: false, parent_key: 'support' }),
  makeFeatureFlag({ id: 'l1', key: 'beta_banner', name: 'Beta Banner', description: 'A loose flag', enabled: true, effective_enabled: true }),
];

const flagsMock = (data = flags): MockedResponse => ({
  request: { query: QUERY },
  result: { data: { featureFlags: data } },
});
const failingMock = (): MockedResponse => ({ request: { query: QUERY }, error: new Error('network down') });

const renderView = (mocks: MockedResponse[]) => {
  const onToggle = vi.fn();
  const onEdit = vi.fn();
  renderWithProviders(<FlagGroupsView onToggle={onToggle} onEdit={onEdit} />, { mocks });
  return { onToggle, onEdit };
};

describe('FlagGroupsView', () => {
  it('shows each group with its count and switch, and every feature inside with slug and description', async () => {
    const { onToggle, onEdit } = renderView([flagsMock()]);
    const card = await screen.findByTestId('flag-group-support');
    expect(within(card).getByRole('heading', { name: 'Support' })).toBeInTheDocument();
    expect(within(card).getByText('1 of 2 on')).toBeInTheDocument();
    expect(within(card).getByText('Help for members')).toBeInTheDocument();
    // Folded until opened.
    const summary = within(card).getByRole('button', { name: /Help for members/ });
    expect(summary).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(summary);
    expect(summary).toHaveAttribute('aria-expanded', 'true');

    const callback = within(card).getByTestId('flag-row-support_callback_request');
    expect(within(callback).getByText('support_callback_request')).toBeInTheDocument();
    expect(within(callback).getByText('Ask support to call back')).toBeInTheDocument();
    // On by its own switch, held off by the group.
    expect(within(callback).getByRole('status')).toHaveTextContent('Off because Support is off');
    // A custom flag says so; a system one does not.
    expect(within(callback).queryByText('Custom')).not.toBeInTheDocument();
    const sos = within(card).getByTestId('flag-row-support_sos');
    expect(within(sos).getByText('Custom')).toBeInTheDocument();
    expect(within(sos).getByText('—')).toBeInTheDocument();
    expect(within(sos).queryByRole('status')).not.toBeInTheDocument();

    fireEvent.click(within(card).getByRole('switch', { name: 'Switch Support on or off' }));
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ key: 'support' }));
    fireEvent.click(within(callback).getByRole('switch', { name: 'Switch Request a Callback on or off' }));
    expect(onToggle).toHaveBeenLastCalledWith(expect.objectContaining({ key: 'support_callback_request' }));
    fireEvent.click(within(callback).getByRole('button', { name: 'Edit Request a Callback' }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ key: 'support_callback_request' }));
  });

  it('marks an enabled group and shows a dash for a group with no description', async () => {
    renderView([
      flagsMock([
        makeFeatureFlag({ id: 'g2', key: 'ai', name: 'AI', description: '', enabled: true }),
        makeFeatureFlag({ id: 'a1', key: 'ask_duncit', name: 'Ask Duncit', enabled: true, parent_key: 'ai' }),
      ]),
    ]);
    const card = await screen.findByTestId('flag-group-ai');
    expect(within(card).getByText('1 of 1 on').closest('.MuiChip-root')).toHaveClass('MuiChip-colorSuccess');
    expect(within(card).getByRole('button', { name: /—/ })).toBeInTheDocument();
    expect(screen.queryByTestId('flag-group-loose')).not.toBeInTheDocument();
  });

  it('lists flags that belong to no group under Other flags', async () => {
    renderView([flagsMock()]);
    const other = await screen.findByTestId('flag-group-loose');
    expect(within(other).getByRole('heading', { name: 'Other flags' })).toBeInTheDocument();
    expect(within(other).getByText('beta_banner')).toBeInTheDocument();
  });

  it('narrows to matching features as you search, and says when nothing matches', async () => {
    renderView([flagsMock()]);
    await screen.findByTestId('flag-group-support');
    const search = screen.getByRole('textbox', { name: 'Search a feature, slug or description' });

    fireEvent.change(search, { target: { value: 'sos' } });
    const card = screen.getByTestId('flag-group-support');
    expect(within(card).getByTestId('flag-row-support_sos')).toBeVisible();
    expect(within(card).queryByTestId('flag-row-support_callback_request')).not.toBeInTheDocument();
    expect(screen.queryByTestId('flag-group-loose')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'nothing like this' } });
    expect(screen.getByRole('status')).toHaveTextContent('No flags match your search.');
  });

  it('says when the flags cannot be loaded, and offers a retry', async () => {
    renderView([failingMock(), flagsMock()]);
    expect(await screen.findByText('Feature flags could not be loaded. Try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('flag-group-support')).toBeInTheDocument();
  });

  it('shows a spinner while the flags load', () => {
    renderView([flagsMock()]);
    expect(screen.getByRole('progressbar', { name: 'Feature Flags' })).toBeInTheDocument();
  });
});
