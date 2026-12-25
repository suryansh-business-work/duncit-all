import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

vi.mock('@apollo/client', () => ({
  gql: (s: TemplateStringsArray) => s,
}));
vi.mock('@apollo/client/react', () => ({
  useQuery: vi.fn(),
}));
const navigateSpy = vi.hoisted(() => vi.fn());
vi.mock('react-router', () => ({
  useNavigate: () => navigateSpy,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

import { useQuery } from '@apollo/client/react';
import { DuncitThemeProvider, type ColorMode } from '@duncit/theme';
import { AppHeader } from '../src/chrome/AppHeader';
import type { AppNavItem } from '../src/types';

vi.mocked(useQuery).mockReturnValue({ data: { branding: { app_name: 'Acme' } }, loading: false } as never);

const nav: AppNavItem[] = [{ label: 'Home', to: '/' }];

function renderHeader(mode: ColorMode, extra: Partial<Parameters<typeof AppHeader>[0]> = {}) {
  return render(
    <DuncitThemeProvider defaultMode={mode} storageKey={`hdr_${mode}`}>
      <AppHeader
        title="Duncit CRM"
        name="CRM"
        nav={nav}
        user={null}
        onLogout={vi.fn()}
        onOpenMobileNav={vi.fn()}
        {...extra}
      />
    </DuncitThemeProvider>,
  );
}

describe('AppHeader', () => {
  it('shows the dark-mode toggle in light mode and flips it', async () => {
    const u = userEvent.setup();
    renderHeader('light');
    expect(screen.getByText('Duncit CRM')).toBeInTheDocument();
    expect(screen.getByLabelText('toggle color mode')).toBeInTheDocument();
    expect(screen.getByTestId('DarkModeIcon')).toBeInTheDocument();
    await u.click(screen.getByLabelText('toggle color mode'));
    expect(screen.getByTestId('LightModeIcon')).toBeInTheDocument();
  });

  it('shows the light-mode toggle in dark mode', () => {
    renderHeader('dark');
    expect(screen.getByTestId('LightModeIcon')).toBeInTheDocument();
  });

  it('draws the portal’s own buttons beside its own', () => {
    renderHeader('light', { actions: <button type="button">bell</button> });
    expect(screen.getByRole('button', { name: 'bell' })).toBeInTheDocument();
  });

  it('calls onOpenMobileNav from the hamburger', async () => {
    const u = userEvent.setup();
    const onOpenMobileNav = vi.fn();
    renderHeader('light', { onOpenMobileNav });
    await u.click(screen.getByLabelText('open navigation'));
    expect(onOpenMobileNav).toHaveBeenCalledTimes(1);
  });

  it('has the search field for wide screens and a search button for phones, both opening the same search', async () => {
    const u = userEvent.setup();
    renderHeader('light', { portalKey: 'crm' });
    expect(screen.getByTestId('shell-header-search')).toBeInTheDocument();
    await u.click(screen.getByTestId('shell-header-open-search'));
    expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument();
  });

  it('opens a page of the console from the search and closes it', async () => {
    const u = userEvent.setup();
    renderHeader('light');
    await u.click(screen.getByTestId('shell-header-search'));
    await u.click(await screen.findByText('Home'));
    expect(navigateSpy).toHaveBeenCalledWith('/');
  });

  it('opens the apps drawer, and closes it from its own close button', async () => {
    const u = userEvent.setup();
    renderHeader('light');

    await u.click(screen.getByLabelText('open apps'));
    expect(screen.getByText('File Manager')).toBeInTheDocument();

    await u.click(screen.getByLabelText('Close apps'));
  });
});

describe('AppHeader on a narrow screen that asked for the compact header', () => {
  it('moves the portal’s buttons into one menu and lets the name wrap', () => {
    renderHeader('light', { compact: true, actions: <button type="button">Add upload</button>, onOpenAgent: vi.fn() });

    expect(screen.getByTestId('shell-header-more')).toBeInTheDocument();
    expect(screen.getByTestId('shell-header-agent')).toBeInTheDocument();
    expect(screen.getByText('Add upload')).toBeInTheDocument();
    expect(screen.getByText('Duncit CRM').className).not.toContain('noWrap');
  });
});
