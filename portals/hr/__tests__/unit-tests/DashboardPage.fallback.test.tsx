import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

const dash = vi.hoisted(() => ({ props: null as unknown as Record<string, any> }));

// Probe the shared WelcomeDashboard to capture the modules prop.
vi.mock('@duncit/shell', () => ({
  WelcomeDashboard: (props: Record<string, any>) => {
    dash.props = props;
    return <div data-testid="welcome" />;
  },
}));

// The head-count strip has its own suite (HrOverview.test.tsx); this one is about the modules prop.
vi.mock('../../src/pages/dashboard/HrOverview', () => ({ default: () => null }));

// Config with no `modules` field, exercising the `appConfig.modules ?? []`
// fallback branch in DashboardPage.
vi.mock('../../src/config/app-config', () => ({
  appConfig: { name: 'HR' },
}));

// vi.mock is hoisted above this import, so the page loads with the mocks above. Loading it
// here rather than inside the test keeps that load out of the test's timeout under a busy run.
import DashboardPage from '../../src/pages/DashboardPage';

describe('DashboardPage modules fallback', () => {
  it('passes an empty array when the config omits modules', () => {
    render(<DashboardPage />);
    expect(dash.props.modules).toEqual([]);
  });
});
