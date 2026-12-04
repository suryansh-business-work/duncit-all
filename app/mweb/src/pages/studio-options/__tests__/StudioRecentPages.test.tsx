import { fireEvent, render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@duncit/dialogs';
import StudioOptionsPage from '..';
import { STUDIO_RECENT_HIDDEN_KEY, STUDIO_RECENT_KEY } from '../useStudioMenu';

vi.mock('../../../user-info/useUserInfo', () => ({
  useUserInfo: () => ({ me: { roles: ['HOST'], is_email_verified: true }, loading: false }),
}));
vi.mock('../../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: () => true,
  usePublicFeatureFlags: () => undefined,
}));
vi.mock('../../../StudioModeContext', () => ({ useStudioMode: () => ({ mode: 'HOST', setMode: vi.fn() }) }));
vi.mock('../openPartnerPortal', () => ({ openPartnerPortal: vi.fn() }));

function renderHostStudio() {
  return render(
    <MockedProvider mocks={[]}>
      <MemoryRouter initialEntries={['/host/options']}>
        <ConfirmProvider>
          <StudioOptionsPage mode="HOST" />
        </ConfirmProvider>
      </MemoryRouter>
    </MockedProvider>,
  );
}

const recentToggle = () => screen.getByTestId('studio-group-recent-toggle');

beforeEach(() => {
  localStorage.setItem(STUDIO_RECENT_KEY, JSON.stringify(['HOST:publish']));
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('Studio recent pages', () => {
  it('lists the pages opened lately under Recent, with a Hide button', () => {
    renderHostStudio();
    expect(within(screen.getByTestId('studio-group-recent')).getByText('Publish Your Host Page · Host')).toBeInTheDocument();
    expect(recentToggle()).toHaveTextContent('RecentHide');
    expect(recentToggle()).toHaveAttribute('aria-label', 'Hide recent pages');
    expect(recentToggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('hides the recent pages on Hide and remembers it; Show brings them back', () => {
    renderHostStudio();
    fireEvent.click(recentToggle());
    expect(recentToggle()).toHaveAttribute('aria-expanded', 'false');
    expect(recentToggle()).toHaveTextContent('RecentShow');
    expect(recentToggle()).toHaveAttribute('aria-label', 'Show recent pages');
    expect(localStorage.getItem(STUDIO_RECENT_HIDDEN_KEY)).toBe('1');

    fireEvent.click(recentToggle());
    expect(recentToggle()).toHaveAttribute('aria-expanded', 'true');
    expect(localStorage.getItem(STUDIO_RECENT_HIDDEN_KEY)).toBe('0');
  });

  it('opens with Recent folded when the partner hid it last time', () => {
    localStorage.setItem(STUDIO_RECENT_HIDDEN_KEY, '1');
    renderHostStudio();
    expect(recentToggle()).toHaveAttribute('aria-expanded', 'false');
    expect(recentToggle()).toHaveTextContent('Show');
  });

  it('shows Recent as usual when storage is blocked, and still hides it for this visit', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key: string) => {
      if (key === STUDIO_RECENT_HIDDEN_KEY) throw new Error('blocked');
      return key === STUDIO_RECENT_KEY ? JSON.stringify(['HOST:publish']) : null;
    });
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    renderHostStudio();
    expect(recentToggle()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(recentToggle());
    expect(write).toHaveBeenCalledWith(STUDIO_RECENT_HIDDEN_KEY, '1');
    expect(recentToggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves search results on the usual chevron, whatever Recent is set to', () => {
    localStorage.setItem(STUDIO_RECENT_HIDDEN_KEY, '1');
    renderHostStudio();
    fireEvent.change(screen.getByTestId('studio-search'), { target: { value: 'publish' } });
    const results = screen.getByTestId('studio-group-results-toggle');
    expect(results).toHaveAttribute('aria-expanded', 'true');
    expect(results).not.toHaveAttribute('aria-label');
  });

  it('puts Dashboard under an Insights heading, not on its own', () => {
    renderHostStudio();
    expect(screen.getByTestId('studio-group-insights-toggle')).toHaveTextContent('Insights');
    expect(within(screen.getByTestId('studio-group-insights')).getByTestId('studio-option-dashboard')).toBeInTheDocument();
  });
});
