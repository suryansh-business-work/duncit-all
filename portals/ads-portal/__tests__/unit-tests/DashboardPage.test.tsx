import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import DashboardPage from '../../src/pages/DashboardPage';
import { renderWithProviders } from '../testkit';

vi.mock('../../src/pages/dashboard', () => ({ default: () => <div>ADS OVERVIEW</div> }));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  WelcomeDashboard: ({ name, children }: { name: string; children: ReactNode }) => (
    <div data-testid="welcome">
      <span data-testid="name">{name}</span>
      {children}
    </div>
  ),
}));

describe('DashboardPage', () => {
  it('names the portal and hosts the ads overview', () => {
    renderWithProviders(<DashboardPage />);
    expect(screen.getByTestId('name')).toHaveTextContent('Ads');
    expect(screen.getByText('ADS OVERVIEW')).toBeInTheDocument();
  });
});
