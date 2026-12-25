import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { AppNavItem, PortalSession } from '@duncit/shell';
import LearningShell from '../../../src/layout/LearningShell';
import { useRegisterUploadDefaults } from '../../../src/layout/uploadDefaults';
import { portalsAnswer, renderScreen } from '../helpers/render';

const account = vi.hoisted(() => ({ user: null as { roles: string[] } | null, loading: false, logout: vi.fn() }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => account }));
vi.mock('../../../src/pages/uploads', () => ({
  VideoUploadDialog: (props: { open: boolean; defaults?: { portal?: string; playlist?: string } }) =>
    props.open ? <div role="dialog" aria-label="Add a training video" data-portal={props.defaults?.portal ?? ''} data-playlist={props.defaults?.playlist ?? ''} /> : null,
}));
vi.mock('../../../src/components/AskAiLauncher', () => ({ default: () => <button type="button">Ask AI launcher</button> }));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  AppShell: (props: {
    nav: AppNavItem[];
    breadcrumbLabelMap: Record<string, string>;
    hasAccess?: boolean;
    user?: unknown;
    profileTo: string;
    onLogout: () => void;
    onDenied: () => void;
    headerActions?: ReactNode;
    children: ReactNode;
  }) => (
    <div>
      <header data-testid="header-actions">{props.headerActions}</header>
      <ul aria-label="Sidebar">
        {props.nav.map((item) => (
          <li key={item.label}>
            {item.label}
            {item.children && <ul>{item.children.map((child) => <li key={child.label}>{`${child.label} -> ${child.to}`}</li>)}</ul>}
          </li>
        ))}
      </ul>
      <output data-testid="access">{String(props.hasAccess)}</output>
      <output data-testid="user">{props.user ? 'user' : 'no user'}</output>
      <output data-testid="profile">{props.profileTo}</output>
      <output data-testid="crumbs">{JSON.stringify(props.breadcrumbLabelMap)}</output>
      <button type="button" onClick={props.onLogout}>
        log out
      </button>
      <button type="button" onClick={props.onDenied}>
        denied
      </button>
      {props.children}
    </div>
  ),
}));

function Page() {
  useRegisterUploadDefaults('crm', 'Calling basics');
  return <p>The page</p>;
}

const session = { clearToken: vi.fn(), hasAppAccess: vi.fn(() => true) } as unknown as PortalSession & { clearToken: ReturnType<typeof vi.fn>; hasAppAccess: ReturnType<typeof vi.fn> };
const PORTALS = portalsAnswer([
  { portal: 'crm', label: 'CRM & Calling', count: 3 },
  { portal: 'finance', label: null, count: 1 },
]);
const mount = () => renderScreen(<LearningShell session={session}><p>The page</p></LearningShell>, { StaffLearningPortals: PORTALS });

beforeEach(() => {
  vi.clearAllMocks();
  account.user = { roles: ['SUPPORT_USER'] };
  account.loading = false;
});

describe('LearningShell', () => {
  it('draws the page with the Ask AI launcher beside it', () => {
    mount();

    expect(screen.getByText('The page')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ask AI launcher' })).toBeTruthy();
  });

  it('gives a person the dashboard and their consoles, and nothing for managers', async () => {
    mount();

    const sidebar = screen.getByRole('list', { name: 'Sidebar' });
    expect(await within(sidebar).findByText(/CRM & Calling -> \/p\/crm/)).toBeTruthy();
    expect(within(sidebar).getByText(/Finance -> \/p\/finance/)).toBeTruthy();
    expect(within(sidebar).queryByText(/Team progress/)).toBeNull();
    expect(within(sidebar).queryByText(/Video uploads/)).toBeNull();
  });

  it('adds Team progress and Video uploads for a Learning manager', async () => {
    account.user = { roles: ['LEARNING_MANAGER'] };
    mount();

    const sidebar = screen.getByRole('list', { name: 'Sidebar' });
    expect(within(sidebar).getByText(/Team progress/)).toBeTruthy();
    expect(await within(sidebar).findByText(/Video uploads -> \/settings\/uploads/)).toBeTruthy();
  });

  it('asks the session whether this person may be here, with their roles', () => {
    mount();

    expect(session.hasAppAccess).toHaveBeenCalledWith(['SUPPORT_USER']);
    expect(screen.getByTestId('access').textContent).toBe('true');
    expect(screen.getByTestId('user').textContent).toBe('user');
    expect(screen.getByTestId('profile').textContent).toBe('/profile');
  });

  it('decides nothing about access until the person is known', () => {
    account.user = null;
    mount();

    expect(screen.getByTestId('access').textContent).toBe('undefined');
    expect(screen.getByTestId('user').textContent).toBe('no user');
    expect(session.hasAppAccess).not.toHaveBeenCalled();
  });

  it('names the address parts in the reader words for the breadcrumbs', () => {
    mount();

    // The console keys too, so `/p/crm` never reads "Crm" while the list of consoles loads.
    expect(JSON.parse(screen.getByTestId('crumbs').textContent ?? '{}')).toEqual({
      crm: 'CRM',
      finance: 'Finance',
      support: 'Support',
      marketing: 'Marketing',
      onboarding: 'Onboarding',
      admin: 'Admin',
      partners: 'Partners',
      p: 'My training',
      list: 'Playlist',
      watch: 'Watch',
      team: 'Team progress',
      settings: 'Settings',
      uploads: 'Video uploads',
    });
  });

  it('signs out: forgets the token, ends the session and goes to the login page', () => {
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'log out' }));

    expect(session.clearToken).toHaveBeenCalledTimes(1);
    expect(account.logout).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('location').textContent).toBe('/login');
  });

  it('forgets the token when the shell says access is denied', () => {
    mount();

    fireEvent.click(screen.getByRole('button', { name: 'denied' }));

    expect(session.clearToken).toHaveBeenCalledTimes(1);
  });

  it('gives no Add upload button to a person who cannot manage the videos', () => {
    mount();

    expect(within(screen.getByTestId('header-actions')).queryByRole('button', { name: 'Add upload' })).toBeNull();
  });

  it('gives a Learning manager an Add upload button in the header that files the video where the page they are on is', async () => {
    account.user = { roles: ['LEARNING_MANAGER'] };
    renderScreen(<LearningShell session={session}><Page /></LearningShell>, { StaffLearningPortals: PORTALS }, '/p/crm/list/calling-basics');

    fireEvent.click(within(screen.getByTestId('header-actions')).getByRole('button', { name: 'Add upload' }));

    const dialog = await screen.findByRole('dialog', { name: 'Add a training video' });
    expect(dialog.getAttribute('data-portal')).toBe('crm');
    expect(dialog.getAttribute('data-playlist')).toBe('Calling basics');
  });

  it('gives a Super Admin the same button', () => {
    account.user = { roles: ['SUPER_ADMIN'] };
    mount();

    expect(within(screen.getByTestId('header-actions')).getByRole('button', { name: 'Add upload' })).toBeTruthy();
  });

  it('keeps the button off the uploads page, which has its own', () => {
    account.user = { roles: ['LEARNING_MANAGER'] };
    renderScreen(<LearningShell session={session}><p>The page</p></LearningShell>, { StaffLearningPortals: PORTALS }, '/settings/uploads');

    expect(screen.queryByRole('button', { name: 'Add upload' })).toBeNull();
  });
});
