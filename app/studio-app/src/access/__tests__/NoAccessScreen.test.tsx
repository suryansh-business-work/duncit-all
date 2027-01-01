import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { formatDateTime, formatTime } from '@/utils/date-format';
import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';

import { NoAccessScreen } from '../NoAccessScreen';
import { StudioAccessContext } from '../StudioAccessContext';

const mockNavigate = jest.fn();
let mockFocus: (() => void)[] = [];
let mockMe: { full_name?: string; username?: string } | undefined;
const mockRequest = jest.fn();
let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: mockNavigate }),
    // Runs on arrival, and again when a test calls comeBack().
    useFocusEffect: (cb: () => void) => {
      useEffect(() => {
        mockFocus.push(cb);
        cb();
      }, [cb]);
    },
  };
});
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => jest.fn(() => Promise.resolve()) }));
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: { me: mockMe } }) }));
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/components/earn/EarnMeetingActions', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    EarnMeetingActions: ({ kind, onChanged }: { kind: string; onChanged: () => void }) => (
      <Text onPress={onChanged}>{`actions:${kind}`}</Text>
    ),
  };
});

const WHEN = '2027-01-04T04:30:00.000Z';
type Doc = { definitions: { name?: { value: string } }[] };
/** Answers the meetings query; Admin has set no pictures. */
const meetings = (answer: object[] | Error) =>
  mockRequest.mockImplementation(async (document: Doc) => {
    const name = document.definitions[0]?.name?.value;
    if (name === 'StudioAppLoginSlides') return { studioLoginSlides: { image_urls: [] } };
    if (name !== 'MyMeetings') return {};
    if (answer instanceof Error) throw answer;
    return { myMeetings: answer };
  });
const asked = () =>
  mockRequest.mock.calls.filter(([d]) => (d as Doc).definitions[0]?.name?.value === 'MyMeetings')
    .length;

const recheck = jest.fn();
const open = async () => {
  const view = renderWithProviders(
    <StudioAccessContext.Provider value={recheck}>
      <NoAccessScreen />
    </StudioAccessContext.Provider>,
  );
  await act(async () => {});
  return view;
};
const comeBack = () => act(async () => mockFocus.forEach((cb) => cb()));

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus = [];
  mockMe = { full_name: 'Asha Rao', username: 'asha' };
  mockStudio = STUDIO_VARIANTS.venue;
  meetings([]);
});

describe('before applying', () => {
  it.each([
    ['venue', 'List your venue on Duncit', 'RegisterVenue'],
    ['host', 'Host pods on Duncit', 'BecomeHost'],
    ['club', 'Run a club on Duncit', 'BeClubAdmin'],
    ['brand', 'Sell on Duncit', 'ListProduct'],
  ] as const)('%s: opens its own onboarding, and only that', async (id, title, route) => {
    mockStudio = STUDIO_VARIANTS[id];
    await open();
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    expect(screen.getByTestId('studio-apply-steps')).toHaveTextContent(
      /1\. Answer a few questions.*2\. Meet our team.*3\. Get started/,
    );
    fireEvent.press(screen.getByTestId('studio-gate-apply'));
    expect(mockNavigate.mock.calls).toEqual([[route]]);
    expect(screen.queryByTestId('studio-gate-check')).toBeNull();
  });

  it('shows a loading state until it knows whether an application was sent', async () => {
    mockRequest.mockReturnValue(new Promise(() => undefined));
    await open();
    expect(screen.getByLabelText('Loading…')).toBeTruthy();
    expect(screen.queryByTestId('studio-gate-apply')).toBeNull();
  });

  it('still offers to apply, and logs it, when the applications cannot be read', async () => {
    const log = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    const error = new Error('offline');
    meetings(error);
    await open();
    expect(screen.getByTestId('studio-gate-apply')).toBeTruthy();
    expect(log).toHaveBeenCalledWith('studio-access', 'myMeetings', { error });
    log.mockRestore();
  });

  it('takes no notice of an application to another studio', async () => {
    meetings([{ id: 'm1', kind: 'HOST', status: 'REQUESTED', requested_at: WHEN }]);
    await open();
    expect(screen.getByTestId('studio-gate-apply')).toBeTruthy();
  });

  it('offers to apply in an app that has no application of its own', async () => {
    mockStudio = STUDIO_VARIANTS.gig;
    await open();
    expect(screen.getByTestId('studio-gate-apply')).toBeTruthy();
  });
});

describe('after applying', () => {
  it.each([
    ['requested', { requested_at: WHEN }],
    ['scheduled', { scheduled_at: WHEN, requested_at: '2027-01-01T04:30:00.000Z' }],
  ])('says when the %s meeting is, and offers no second application', async (_case, times) => {
    meetings([{ id: 'm1', kind: 'VENUE', status: 'SCHEDULED', reschedule_count: 0, ...times }]);
    await open();
    expect(screen.getByText('Your meeting is booked')).toBeTruthy();
    expect(screen.getByText(formatDateTime(WHEN), { exact: false })).toBeTruthy();
    expect(screen.getByText(formatTime(WHEN))).toBeTruthy();
    expect(screen.queryByTestId('studio-gate-apply')).toBeNull();
  });

  it('goes back to applying once the meeting is cancelled', async () => {
    meetings([{ id: 'm1', kind: 'VENUE', status: 'REQUESTED', requested_at: WHEN }]);
    await open();
    meetings([]);
    await act(async () => {
      fireEvent.press(screen.getByText('actions:VENUE'));
    });
    expect(screen.getByTestId('studio-gate-apply')).toBeTruthy();
  });

  it('says it is under review once the meeting is done, and looks again when asked', async () => {
    meetings([{ id: 'm1', kind: 'VENUE', status: 'DONE', approval_status: 'PENDING' }]);
    await open();
    expect(screen.getByText('We are reviewing your application')).toBeTruthy();
    expect(screen.getByTestId('studio-gate-review')).toBeTruthy();
    expect(screen.queryByTestId('studio-gate-apply')).toBeNull();
    const before = asked();
    await act(async () => {
      fireEvent.press(screen.getByTestId('studio-gate-check'));
    });
    expect(recheck).toHaveBeenCalledTimes(1);
    expect(asked()).toBe(before + 1);
  });

  it('keeps what it last knew when looking again fails', async () => {
    const log = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    meetings([{ id: 'm1', kind: 'VENUE', status: 'DONE', approval_status: 'PENDING' }]);
    await open();
    meetings(new Error('offline'));
    await comeBack();
    expect(screen.getByText('We are reviewing your application')).toBeTruthy();
    log.mockRestore();
  });
});

describe('the account', () => {
  it('is named, falling back to the username, and opens the account page', async () => {
    const { unmount } = await open();
    fireEvent.press(screen.getByText('Signed in as Asha Rao'));
    expect(mockNavigate).toHaveBeenCalledWith('Account');
    unmount();
    mockMe = { full_name: '', username: 'asha' };
    await open();
    expect(screen.getByText('Signed in as asha')).toBeTruthy();
  });

  it('has no line when the profile has no name', async () => {
    mockMe = undefined;
    await open();
    expect(screen.queryByTestId('studio-gate-account')).toBeNull();
  });

  it('is looked at again on coming back, not on first arrival', async () => {
    await open();
    expect(recheck).not.toHaveBeenCalled();
    await comeBack();
    expect(recheck).toHaveBeenCalledTimes(1);
  });
});
