import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

const stub = vi.hoisted(() => (name: string) => () => <div>{`page:${name}`}</div>);
const withQuery = vi.hoisted(() => async (name: string) => {
  const { useLocation } = await import('react-router');
  return function PageWithQuery() {
    const { search } = useLocation();
    return <div>{`page:${name}${search}`}</div>;
  };
});

vi.mock('../../src/runtime', () => ({
  runtime: {
    AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div>,
    LoginPage: stub('login'),
    session: { getToken: () => 'token' },
  },
}));
vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  // The real helper redirects without a token; this one proves what App hands it.
  createAuthed: ({ wrap }: { wrap: (el: React.ReactNode) => React.ReactNode }) => (el: React.ReactNode) =>
    wrap(el),
  ProfilePage: stub('profile'),
}));
// The Dashboard at / is the Analytics console's Communications page; its own suite is CommunicationsDashboardPage.test.
vi.mock('../../src/pages/dashboard', () => ({ default: stub('dashboard') }));
vi.mock('../../src/pages/emails-dashboard', () => ({ default: stub('emails-dashboard') }));
vi.mock('../../src/pages/email-templates-page/EmailTemplatesPage', () => ({
  default: stub('email-templates'),
}));
vi.mock('../../src/pages/email-fragments-page', () => ({ default: stub('email-fragments') }));
vi.mock('../../src/pages/email-logs-page', () => ({ default: stub('email-logs') }));
vi.mock('../../src/pages/mail-automation', () => ({ default: stub('mail-automation') }));
vi.mock('../../src/pages/mail-preferences-page', () => ({ default: stub('mail-preferences') }));
vi.mock('../../src/pages/email-warmup', () => ({ default: stub('email-warmup') }));
// The two WhatsApp pages print the query string they were opened with, so the
// redirect from the old /whatsapp is seen to carry it. The redirect itself is real.
vi.mock('../../src/pages/whatsapp-page/aisensy-page', async () => ({ default: await withQuery('whatsapp-aisensy') }));
vi.mock('../../src/pages/whatsapp-page/openwa-page', async () => ({ default: await withQuery('whatsapp-openwa') }));
vi.mock('../../src/pages/slack/SlackSettingsPage', () => ({ default: stub('slack') }));
vi.mock('../../src/pages/msg91-otp/logs', () => ({ default: stub('msg91-logs') }));
vi.mock('../../src/pages/msg91-otp/analytics', () => ({ default: stub('msg91-analytics') }));
vi.mock('../../src/pages/msg91-otp/settings', () => ({ default: stub('msg91-settings') }));
vi.mock('../../src/pages/calls/dashboard', () => ({ default: stub('calls-dashboard') }));
vi.mock('../../src/pages/calls/logs', () => ({ default: stub('calls-logs') }));
vi.mock('../../src/pages/calls/vobiz', () => ({ default: stub('calls-vobiz') }));
vi.mock('../../src/pages/calls/events', () => ({ default: stub('calls-events') }));
vi.mock('../../src/pages/calls/settings', () => ({ default: stub('calls-settings') }));

import App from '../../src/App';

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

describe('App routes', () => {
  it.each([
    ['/login', 'page:login'],
    ['/', 'page:dashboard'],
    ['/profile', 'page:profile'],
    ['/emails/dashboard', 'page:emails-dashboard'],
    ['/emails/templates', 'page:email-templates'],
    ['/emails/fragments', 'page:email-fragments'],
    ['/emails/logs', 'page:email-logs'],
    ['/emails/mail-preferences', 'page:mail-preferences'],
    ['/emails/warm-up', 'page:email-warmup'],
    ['/mail-automation', 'page:mail-automation'],
    ['/whatsapp/aisensy', 'page:whatsapp-aisensy'],
    ['/whatsapp/openwa', 'page:whatsapp-openwa'],
    ['/slack', 'page:slack'],
    ['/msg91-otp/logs', 'page:msg91-logs'],
    ['/msg91-otp/analytics', 'page:msg91-analytics'],
    ['/msg91-otp/settings', 'page:msg91-settings'],
    ['/calls', 'page:calls-dashboard'],
    ['/calls/logs', 'page:calls-logs'],
    ['/calls/vobiz', 'page:calls-vobiz'],
    ['/calls/events', 'page:calls-events'],
    ['/calls/settings', 'page:calls-settings'],
  ])('mounts %s', (path, text) => {
    at(path);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('keeps every signed-in page inside the app shell, and the login page outside it', () => {
    const first = at('/slack');
    expect(screen.getByTestId('shell')).toHaveTextContent('page:slack');
    first.unmount();
    at('/login');
    expect(screen.queryByTestId('shell')).not.toBeInTheDocument();
  });

  it('sends bare section URLs to their landing page', () => {
    const first = at('/emails');
    expect(screen.getByText('page:emails-dashboard')).toBeInTheDocument();
    first.unmount();
    at('/msg91-otp');
    expect(screen.getByText('page:msg91-logs')).toBeInTheDocument();
  });

  it('keeps both WhatsApp pages inside the app shell', () => {
    const first = at('/whatsapp/aisensy');
    expect(screen.getByTestId('shell')).toHaveTextContent('page:whatsapp-aisensy');
    first.unmount();
    at('/whatsapp/openwa');
    expect(screen.getByTestId('shell')).toHaveTextContent('page:whatsapp-openwa');
  });

  // Old links from before WhatsApp was split by provider.
  it.each([
    ['/whatsapp', 'page:whatsapp-aisensy'],
    ['/whatsapp?selectedtab=dashboard', 'page:whatsapp-aisensy?selectedtab=dashboard'],
    ['/whatsapp?selectedtab=activity', 'page:whatsapp-aisensy?selectedtab=activity'],
    ['/whatsapp?selectedtab=campaigns', 'page:whatsapp-aisensy?selectedtab=campaigns'],
    ['/whatsapp?selectedtab=templates', 'page:whatsapp-aisensy?selectedtab=templates'],
    ['/whatsapp?selectedtab=automation', 'page:whatsapp-aisensy?selectedtab=automation'],
    ['/whatsapp?selectedtab=logs', 'page:whatsapp-aisensy?selectedtab=logs'],
    ['/whatsapp?selectedtab=settings', 'page:whatsapp-aisensy?selectedtab=settings'],
    ['/whatsapp?selectedtab=groups', 'page:whatsapp-openwa?selectedtab=groups'],
    ['/whatsapp?selectedtab=accounts', 'page:whatsapp-openwa?selectedtab=accounts'],
    // A tab nobody offers any more still lands somewhere, and that page falls back.
    ['/whatsapp?selectedtab=nope', 'page:whatsapp-aisensy?selectedtab=nope'],
    // The Logs campaign filter rides along beside the tab.
    [
      '/whatsapp?selectedtab=logs&wacampaign=diwali_camp,old_camp',
      'page:whatsapp-aisensy?selectedtab=logs&wacampaign=diwali_camp,old_camp',
    ],
    ['/whatsapp?wacampaign=a&selectedtab=accounts', 'page:whatsapp-openwa?wacampaign=a&selectedtab=accounts'],
  ])('redirects %s to the page that owns the tab', (path, text) => {
    at(path);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('sends an unknown URL to the dashboard', () => {
    at('/nope/not-here');
    expect(screen.getByText('page:dashboard')).toBeInTheDocument();
  });
});
