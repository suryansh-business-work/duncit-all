import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import StudioHub from './StudioHub';
import { renderWithProviders } from '../../__tests__/render';

afterEach(cleanup);

const tabs = [
  { to: '/host/pods', label: 'Your Pods', render: () => <p>Pods page</p> },
  { to: '/host/auto-pods', label: 'Auto Pods', render: () => <p>Auto pods page</p> },
];

const open = (route: string, items = tabs) =>
  renderWithProviders(<StudioHub id="hub" label="Pods" tabs={items} />, { route, path: '*' });

describe('StudioHub', () => {
  it('shows only the page its route names, with no tab strip repeating the sidebar', () => {
    open('/host/auto-pods');
    expect(screen.getByText('Auto pods page')).toBeTruthy();
    expect(screen.queryByText('Pods page')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('names its region after the sidebar group, for screen readers', () => {
    open('/host/pods');
    expect(screen.getByRole('region', { name: 'Pods' })).toBeTruthy();
  });

  it('opens the first page for a route that names none', () => {
    open('/host/somewhere-else');
    expect(screen.getByText('Pods page')).toBeTruthy();
  });

  it('draws nothing when it has no pages', () => {
    open('/host/pods', []);
    expect(screen.queryByTestId('hub')).toBeNull();
  });
});
