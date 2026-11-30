import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

let params: Record<string, string | undefined> = { handle: 'asha' };
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => vi.fn(),
  useParams: () => params,
}));

// The pods and reels run their own queries and have their own suites; here only
// what the page hands them.
vi.mock('../HostPodsSection', () => ({
  default: (props: { hostUserId: string; ownPage?: boolean }) => (
    <div data-testid="host-pods-stub">
      {props.hostUserId}|{props.ownPage ? 'own' : 'visitor'}
    </div>
  ),
}));
vi.mock('../../../components/public-page/PublicReelsSection', () => ({ default: () => null }));

// Who is looking: a guest unless a test signs somebody in.
const viewer = vi.hoisted(() => ({ me: undefined as { user_id: string } | undefined }));
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: viewer.me }) }));

import HostPage from '../HostPage';
import { HOST_PAGE_PROFILE } from '../queries';

const host = (over: Record<string, unknown> = {}) => ({
  user_id: 'h1',
  username: 'asha',
  full_name: 'Asha Rao',
  first_name: 'Asha',
  last_name: 'Rao',
  profile_photo: null,
  bio: 'Board games every Friday',
  city: 'Pune',
  is_host: true,
  ...over,
});

const profileMock = (publicUserProfile: unknown, handle = 'asha'): MockedResponse => ({
  request: { query: HOST_PAGE_PROFILE, variables: { handle } },
  result: { data: { publicUserProfile } },
});

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <HostPage />
    </MockedProvider>,
  );

afterEach(() => {
  viewer.me = undefined;
  params = { handle: 'asha' };
});

describe('HostPage', () => {
  it('shows a visitor the host, their pods and no owner note', async () => {
    renderPage([profileMock(host())]);
    expect(await screen.findByTestId('host-page-name')).toHaveTextContent('Asha Rao');
    expect(screen.getByTestId('host-pods-stub')).toHaveTextContent('h1|visitor');
    expect(screen.queryByTestId('own-public-page-notice')).not.toBeInTheDocument();
  });

  it('opens for the host on their own page — never "not available" — and says it is theirs', async () => {
    viewer.me = { user_id: 'h1' };
    renderPage([profileMock(host())]);
    expect(await screen.findByTestId('host-page-name')).toHaveTextContent('Asha Rao');
    expect(screen.queryByTestId('host-page-not-found')).not.toBeInTheDocument();
    expect(screen.getByTestId('own-public-page-notice')).toHaveTextContent('This is how visitors see your host page');
    expect(screen.getByTestId('host-pods-stub')).toHaveTextContent('h1|own');
  });

  it('treats a signed-in member who is not the host as a visitor', async () => {
    viewer.me = { user_id: 'someone-else' };
    renderPage([profileMock(host())]);
    expect(await screen.findByTestId('host-pods-stub')).toHaveTextContent('h1|visitor');
    expect(screen.queryByTestId('own-public-page-notice')).not.toBeInTheDocument();
  });

  it('says the page is not available for an account that is not a host', async () => {
    renderPage([profileMock(host({ is_host: false }))]);
    expect(await screen.findByTestId('host-page-not-found')).toHaveTextContent('This host page is not available.');
  });

  it('says the page is not available for a handle nobody has', async () => {
    params = { handle: 'nobody' };
    renderPage([profileMock(null, 'nobody')]);
    expect(await screen.findByTestId('host-page-not-found')).toBeInTheDocument();
  });
});
