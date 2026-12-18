import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { gql } from '@apollo/client';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { createDateFormatter, DuncitLocalizationProvider } from '@duncit/app-settings';
import UserDetailsPage from '../UserDetailsPage';
import { USER, USER_ACTIVITY_YEAR, USER_HOST_PROFILE } from '../queries';
import { USER_APP_TIME } from '../UserAppTimeSection/queries';
import { USER_CAMPAIGN_SUMMARY, USER_CAMPAIGNS } from '../UserCampaignsSection/queries';
import { USER_ACCOUNT_HEALTH } from '../UserHealthSection/queries';
import { USER_EXTERNAL_SURVEYS } from '../UserExternalSurveysSection';
import { SOCIAL_CHAT_HISTORY } from '../../../../../crm/src/components/social-chats/socialChats.gql';
import { STRATEGIC_USER_NETWORK } from '../../../../../../packages/strategic-network/src/queries';
import { __setTableRows, tableFetchCalls } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));

/**
 * A minimal stand-in for the real dialog (owned/tested by another agent in
 * this same directory). UserDetailsPage's OWN job is only to wire `open`,
 * `type`, `onClose` and `onSaved` — this stub exposes exactly those so the
 * page's wiring can be driven directly, without going through the dialog's
 * own form/mutation flow (which is out of scope here).
 */
vi.mock('../ContactActionDialog', () => ({
  default: ({ open, type, onClose, onSaved }: any) =>
    open ? (
      <div data-testid="contact-dialog-stub">
        <span>Contact type: {type}</span>
        <button type="button" onClick={onClose}>
          Stub close
        </button>
        <button type="button" onClick={onSaved}>
          Stub save
        </button>
      </div>
    ) : null,
}));

/** UserDetailsPage reads its id from the route param, so — unlike the plain
 * `renderWithProviders` every other section test in this directory uses — it
 * needs a real `<Route path="/users/:user_id">` around it. Mirrors both local
 * testkits (the portal-wide harness plus the MUI-X localization context that
 * `DateField` needs) with routing added. */
function renderPage(
  ui: ReactElement,
  options: { mocks?: MockedResponse[]; path: string; initialEntries: string[] },
) {
  const { mocks = [], path, initialEntries } = options;
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <DuncitLocalizationProvider>
        <ConfirmProvider>
          <LocalizationProvider dateAdapter={AdapterDateFns}>
            <MemoryRouter initialEntries={initialEntries}>
              <Routes>
                <Route path={path} element={ui} />
              </Routes>
              <NotifyHost />
            </MemoryRouter>
          </LocalizationProvider>
        </ConfirmProvider>
      </DuncitLocalizationProvider>
    </MockedProvider>,
  );
}

const USER_ID = 'u-1';

/** Re-declared to match UserBadgesSection's own private query document exactly. */
const USER_BADGES = gql`
  query AdminUserBadges($user_id: ID!) {
    userBadges(user_id: $user_id) {
      id
      awarded_at
      badge {
        id
        title
        description
        image_url
      }
    }
  }
`;

/** Re-declared to match UserSurveysSection's own private query document exactly. */
const USER_SURVEYS = gql`
  query AdminUserSurveys($user_id: ID!) {
    userSurveyResponses(user_id: $user_id) {
      kind
      submitted_at
      items { qid label type answer }
    }
  }
`;

const userDoc = (over: Record<string, unknown> = {}) => ({
  __typename: 'User',
  user_id: USER_ID,
  first_name: 'Riya',
  last_name: 'Sharma',
  full_name: 'Riya Sharma',
  email: 'riya@example.com',
  is_email_verified: true,
  phone_number: '9876543210',
  phone_extension: '+91',
  is_phone_verified: false,
  whatsapp_number: '',
  whatsapp_extension: '',
  whatsapp_verified_at: null,
  country: 'India',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
  zone: 'West',
  assigned_city: 'Pune',
  assigned_zones: ['West'],
  profile_photo: '',
  bio: 'Loves pods',
  profile_links: [],
  interest_category_ids: [],
  interest_categories: [],
  status: 'ACTIVE',
  roles: ['USER', 'HOST'],
  dob: '1995-04-02',
  created_at: '2025-01-01T00:00:00.000Z',
  updated_at: '2025-01-02T00:00:00.000Z',
  platforms_used: ['ANDROID', 'WEB'],
  last_activity_at: '2026-11-22T05:05:00.000Z',
  ...over,
});

const rolesDoc = [
  { __typename: 'Role', id: 'r1', key: 'USER', name: 'User', description: '', is_system: true },
  { __typename: 'Role', id: 'r2', key: 'HOST', name: 'Host', description: 'Runs pods', is_system: false },
];

const userMock = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: USER, variables: { user_id: USER_ID } },
  result: { data: { user: userDoc(over), roles: rolesDoc } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const hostProfileMock = (): MockedResponse => ({
  request: { query: USER_HOST_PROFILE, variables: { user_id: USER_ID } },
  result: { data: { hostByUser: null } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const badgesMock = (): MockedResponse => ({
  request: { query: USER_BADGES, variables: { user_id: USER_ID } },
  result: { data: { userBadges: [] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const surveysMock = (): MockedResponse => ({
  request: { query: USER_SURVEYS, variables: { user_id: USER_ID } },
  result: { data: { userSurveyResponses: [] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const externalSurveysMock = (): MockedResponse => ({
  request: { query: USER_EXTERNAL_SURVEYS, variables: { user_id: USER_ID } },
  result: { data: { userExternalSurveyResponses: [] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const healthMock = (): MockedResponse => ({
  request: { query: USER_ACCOUNT_HEALTH, variables: () => true },
  result: {
    data: {
      userAccountHealth: {
        __typename: 'HealthScore',
        subject_type: 'USER',
        subject_id: USER_ID,
        subject_label: 'Riya Sharma',
        base_score: 100,
        delta_sum: 0,
        total_score: 100,
        band: 'GREEN',
        adjustments: [],
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const activityMock = (): MockedResponse => ({
  request: { query: USER_ACTIVITY_YEAR, variables: () => true },
  result: {
    data: {
      userActivityYear: {
        __typename: 'UserActivityYear',
        user_id: USER_ID,
        year: new Date().getFullYear(),
        available_years: [new Date().getFullYear()],
        total_visits: 0,
        days: [],
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

/** A member the app has never timed: the Activity tab's "Time in app" card says so. */
const appTimeMock = (): MockedResponse => ({
  request: { query: USER_APP_TIME, variables: { user_id: USER_ID } },
  result: {
    data: {
      userAppTime: {
        __typename: 'UserAppTime',
        user_id: USER_ID,
        today_ms: 0,
        last_7_days_ms: 0,
        last_30_days_ms: 0,
        this_month_ms: 0,
        lifetime_ms: 0,
        lifetime_sessions: 0,
        lifetime_active_days: 0,
        active_days_30: 0,
        avg_per_active_day_ms: null,
        avg_session_ms: null,
        avg_per_active_day_lifetime_ms: null,
        avg_per_active_month_ms: null,
        first_day: null,
        daily: [],
        monthly: [],
        platforms: [],
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const campaignMocks = (): MockedResponse[] => [
  {
    request: { query: USER_CAMPAIGNS, variables: { user_id: USER_ID, channels: null, query: { page: 1, page_size: 20 } } },
    result: { data: { campaigns: { __typename: 'PersonCampaignPage', rows: [], total: 0, page: 1, page_size: 20 } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: USER_CAMPAIGN_SUMMARY, variables: { user_id: USER_ID } },
    result: {
      data: {
        summary: {
          __typename: 'PersonCampaignSummary', campaigns: 0, sent: 0, opened: 0, clicked: 0, unsubscribed: 0, conversions: 0, revenue: 0, last_at: null, by_channel: [],
        },
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
];

const fullMocks = () => [
  userMock(),
  hostProfileMock(),
  badgesMock(),
  surveysMock(),
  externalSurveysMock(),
  healthMock(),
  activityMock(),
  appTimeMock(),
  ...campaignMocks(),
];

afterEach(() => {
  __setTableRows([]);
  vi.useRealTimers();
});

describe('UserDetailsPage — loading, error and not-found', () => {
  it('shows a spinner while the user is still loading', () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: [{ ...userMock(), delay: 60_000 }, hostProfileMock()],
    });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('shows the query error instead of the page when the user fails to load', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: [
        { request: { query: USER, variables: { user_id: USER_ID } }, error: new Error('Server unreachable') },
        hostProfileMock(),
      ],
    });

    await waitFor(() => expect(screen.getByText('Server unreachable')).toBeInTheDocument());
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows "not found" when the server has no user for this id', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: [
        { request: { query: USER, variables: { user_id: USER_ID } }, result: { data: { user: null, roles: [] } } },
        hostProfileMock(),
      ],
    });

    await waitFor(() => expect(screen.getByText('User not found.')).toBeInTheDocument());
  });

  it('shows "not found" when the route carries no user id at all', () => {
    renderPage(<UserDetailsPage />, {
      path: '/users-without-param',
      initialEntries: ['/users-without-param'],
      mocks: [],
    });

    expect(screen.getByText('User not found.')).toBeInTheDocument();
  });
});

describe('UserDetailsPage — header, summary card and the default tab', () => {
  it('renders the header and summary card once loaded, with Profile active by default', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());
    // Summary card.
    expect(screen.getByText('riya@example.com')).toBeInTheDocument();
    // Profile tab's own content, proving it is the tab shown by default.
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument();
  });

  it('shows the platforms the user has used in the header, and their last activity in the summary', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());
    const platforms = within(screen.getByTestId('back-header')).getByRole('group', { name: 'Platforms used' });
    expect(within(platforms).getAllByRole('img').map((icon) => icon.getAttribute('aria-label'))).toEqual([
      'Android',
      'Web',
    ]);
    // In the admin-configured zone (no settings loaded here, so the shared defaults).
    const expected = createDateFormatter({ timeZoneAware: true }).formatDateTime('2026-11-22T05:05:00.000Z');
    const activity = screen.getByRole('rowheader', { name: 'Last Activity' }).closest('tr');
    expect(activity).toHaveTextContent(`Last Activity${expected}`);
    // Under it, all three platforms with iOS dimmed.
    expect(screen.getByTestId('admin-user-summary-platforms-IOS')).toHaveAttribute('data-used', 'false');
    expect(screen.getByTestId('admin-user-summary-platforms-ANDROID')).toHaveAttribute('data-used', 'true');
  });

  it('opens the Activity tab on the last activity and the platforms the user has used', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}?selectedtab=activity`],
      mocks: fullMocks(),
    });

    const card = await screen.findByTestId('admin-user-last-activity-card');
    const expected = createDateFormatter({ timeZoneAware: true }).formatDateTime('2026-11-22T05:05:00.000Z');
    expect(within(card).getByTestId('admin-user-last-activity-at')).toHaveTextContent(expected);
    expect(within(card).getByRole('img', { name: 'Web: used' })).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'iOS: not used' })).toBeInTheDocument();
    // Time in app sits between the last activity and the visit calendar.
    expect(await screen.findByTestId('admin-user-app-time-empty')).toHaveTextContent('No time in the app recorded yet');
  });
});

describe('UserDetailsPage — tab switching', () => {
  it('wires the Interests tab to the loaded user, with no network of its own', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('tab', { name: 'Interests' }));

    expect(screen.getByText('No survey interests saved yet.')).toBeInTheDocument();
  });

  it('wires the Access tab to RolesSection, opening and closing the Roles dialog', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('tab', { name: 'Access' }));
    expect(screen.getByText('Host')).toBeInTheDocument(); // role chip from roleByKey

    fireEvent.click(screen.getByRole('button', { name: 'Manage Roles' }));
    expect(screen.getByText('Choose which portals this user can access. Granting a portal gives full access to it.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByText('Choose which portals this user can access. Granting a portal gives full access to it.'),
      ).toBeNull(),
    );
  });

  it('mounts the right section for every remaining tab, each scoped to the resolved user id', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('tab', { name: 'Badges' }));
    await waitFor(() => expect(screen.getByText('No badges earned yet.')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('tab', { name: 'Verification' }));
    await waitFor(() => expect(tableFetchCalls.extraVariables).toEqual({ user_id: USER_ID }));

    fireEvent.click(screen.getByRole('tab', { name: 'Surveys' }));
    await waitFor(() =>
      expect(screen.getByText("This user hasn't submitted any onboarding survey yet.")).toBeInTheDocument(),
    );
    // Under the onboarding answers: the external surveys answered with the account's email.
    expect(screen.getByRole('heading', { level: 2, name: 'External surveys' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('admin-user-external-surveys-empty')).toHaveTextContent('No verified survey answers for this account’s email yet.'),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Health' }));
    await waitFor(() => expect(screen.getByText('Account Health')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }));
    await waitFor(() => expect(screen.getByText('App Visit Activity')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('tab', { name: 'Call & Email Logs' }));
    await waitFor(() => expect(tableFetchCalls.extraVariables).toEqual({ user_id: USER_ID }));

    fireEvent.click(screen.getByRole('tab', { name: 'Campaigns' }));
    await waitFor(() => expect(screen.getByText('No campaigns yet')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    await waitFor(() => expect(tableFetchCalls.resultKey).toBe('userWhatsappMessageLogs'));
    expect(tableFetchCalls.extraVariables).toEqual({ user_id: USER_ID });

    // This tab lists the account's own changes, so its fetch carries the USER scope.
    fireEvent.click(screen.getByRole('tab', { name: 'User Change Logs' }));
    await waitFor(() => expect(tableFetchCalls.extraVariables).toEqual({ user_id: USER_ID, scope: 'USER' }));
  });

  it('opens the Strategic Network of this user’s own partner profiles', async () => {
    const network = {
      request: { query: STRATEGIC_USER_NETWORK, variables: { user_id: USER_ID } },
      result: { data: { strategicUserNetwork: [] } },
    };
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: [...fullMocks(), network],
    });
    fireEvent.click(await screen.findByRole('tab', { name: 'Strategic Network' }));
    expect(await screen.findByText('This account has no host, venue or community profile.')).toBeInTheDocument();
  });

  it('ends with Chats, the social messages matched to this user', async () => {
    const chats = { request: { query: SOCIAL_CHAT_HISTORY, variables: { subject: 'USER', id: USER_ID } }, result: { data: { socialChatHistory: [] } } };
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: [...fullMocks(), chats],
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());

    expect(screen.getAllByRole('tab').at(-1)).toHaveTextContent('Chats');
    fireEvent.click(screen.getByRole('tab', { name: 'Chats' }));
    expect(await screen.findByTestId('social-chats-empty')).toHaveTextContent('No social chats match');
  });
});

describe('UserDetailsPage — header actions and dialogs', () => {
  it('opens the contact dialog on Call with type CALL, and on Email with type EMAIL', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Call' }));
    expect(screen.getByText('Contact type: CALL')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Stub close' }));
    expect(screen.queryByTestId('contact-dialog-stub')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Email' }));
    expect(screen.getByText('Contact type: EMAIL')).toBeInTheDocument();
  });

  it('toasts on a saved contact action, and the toast auto-hides', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Call' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stub save' }));

    await waitFor(() => expect(screen.getByText('Contact log saved')).toBeInTheDocument());

    await vi.advanceTimersByTimeAsync(3000);
    await waitFor(() => expect(screen.queryByText('Contact log saved')).toBeNull());
  });

  it('opens the delete confirmation from the header, and Cancel closes it', async () => {
    renderPage(<UserDetailsPage />, {
      path: '/users/:user_id',
      initialEntries: [`/users/${USER_ID}`],
      mocks: fullMocks(),
    });

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Riya Sharma' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete this user?')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
