/** Host Options → Your Categories: hosts only, with a skeleton while we find out. */
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HostCategoriesPage from '..';

const h = vi.hoisted(() => ({ me: undefined as { roles: string[] } | undefined, loading: false }));

vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: h.me, loading: h.loading }) }));
vi.mock('../../../components/StudioPageHeader', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock('../../host-apply-page/HostApplyBanner', () => ({ default: () => <div data-testid="apply-banner" /> }));
vi.mock('../../host-apply-page/HostCategoriesCard', () => ({ default: () => <div data-testid="categories-card" /> }));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/host/categories']}>
      <Routes>
        <Route path="/host/categories" element={<HostCategoriesPage />} />
        <Route path="/" element={<div data-testid="home" />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  h.me = { roles: ['HOST'] };
  h.loading = false;
});

describe('HostCategoriesPage', () => {
  it('lists the host’s categories and the way to apply for another', () => {
    renderPage();
    expect(screen.getByTestId('categories-card')).toBeInTheDocument();
    expect(screen.getByTestId('apply-banner')).toBeInTheDocument();
  });

  it('holds the place while the account loads, without sending anyone away', () => {
    h.me = undefined;
    h.loading = true;
    renderPage();
    expect(screen.getByTestId('host-categories-page-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('categories-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('home')).not.toBeInTheDocument();
  });

  it.each([{ roles: ['USER'] }, undefined])('sends a non-host (%o) home', (me) => {
    h.me = me;
    renderPage();
    expect(screen.getByTestId('home')).toBeInTheDocument();
    expect(screen.queryByTestId('host-categories-page')).not.toBeInTheDocument();
  });
});
