import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import PoliciesListPage from '..';

const userInfo = vi.fn();
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => userInfo() }));

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}

function renderPage(state: { policies: { id: string; slug: string; title: string }[]; loading: boolean }) {
  userInfo.mockReturnValue(state);
  return render(
    <MemoryRouter initialEntries={['/policies']}>
      <Routes>
        <Route path="/policies" element={<PoliciesListPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PoliciesListPage', () => {
  it('lists every policy and opens the one pressed', () => {
    renderPage({
      loading: false,
      policies: [
        { id: '1', slug: 'privacy', title: 'Privacy Policy' },
        { id: '2', slug: 'terms', title: 'Terms of Use' },
      ],
    });

    expect(screen.getByRole('heading', { name: 'Policies' })).toBeInTheDocument();
    expect(screen.getByTestId('policy-row-privacy')).toHaveTextContent('Privacy Policy');
    // The app's twin draws each policy with a document icon.
    expect(screen.getByTestId('policy-row-privacy').querySelector('[data-testid="DescriptionIcon"]')).not.toBeNull();
    // The group has its own page gutter, so it gives the shell's back: 15px, not 30.
    const bleed = screen.getByTestId('policies-list').parentElement?.parentElement;
    expect(bleed).toHaveStyle({ marginLeft: '-15px', marginRight: '-15px' });
    fireEvent.click(screen.getByTestId('policy-row-terms'));
    expect(screen.getByTestId('where')).toHaveTextContent('/policies/terms');
  });

  it('shows a spinner while the policies load', () => {
    renderPage({ loading: true, policies: [] });
    expect(screen.getByTestId('policies-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('policies-empty')).not.toBeInTheDocument();
  });

  it('says so when there are no policies', () => {
    renderPage({ loading: false, policies: [] });
    expect(screen.getByTestId('policies-empty')).toHaveTextContent('No policies');
  });
});
