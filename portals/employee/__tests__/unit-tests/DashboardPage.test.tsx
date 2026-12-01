import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import DashboardPage from '../../src/pages/DashboardPage';
import { renderWithProviders } from '../testkit';

const mockConfig = vi.hoisted(() => ({
  name: 'Employee',
  modules: [] as unknown[] | undefined,
}));
vi.mock('../../src/config/app-config', () => ({ appConfig: mockConfig }));

vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  WelcomeDashboard: ({
    name,
    modules,
  }: {
    name: string;
    modules: readonly unknown[];
  }) => (
    <div data-testid="welcome" data-name={name} data-count={modules.length} />
  ),
}));

afterEach(() => {
  mockConfig.modules = [];
});

describe('DashboardPage', () => {
  it('passes the portal name and modules array through to WelcomeDashboard', () => {
    mockConfig.modules = [{ title: 'A' }];
    renderWithProviders(<DashboardPage />);
    const el = screen.getByTestId('welcome');
    expect(el).toHaveAttribute('data-name', 'Employee');
    expect(el).toHaveAttribute('data-count', '1');
  });

  it('puts the employee’s own cards (target, payslip, leave, next date) above the welcome dashboard', () => {
    renderWithProviders(<DashboardPage />);
    const cards = screen.getByTestId('employee-dashboard-cards');
    expect(cards.compareDocumentPosition(screen.getByTestId('welcome')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Target this month')).toBeInTheDocument();
    expect(screen.getByText('Latest payslip')).toBeInTheDocument();
  });

  it('falls back to an empty modules array when appConfig.modules is undefined', () => {
    mockConfig.modules = undefined;
    renderWithProviders(<DashboardPage />);
    expect(screen.getByTestId('welcome')).toHaveAttribute('data-count', '0');
  });
});
