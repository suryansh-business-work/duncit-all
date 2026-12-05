import { Text } from 'react-native';
import { fireEvent, renderHook, screen } from '@testing-library/react-native';

import { PodContactSupportLink } from '@/components/details/PodContactSupportLink';
import { GrievanceTicketEmpty } from '@/components/support/grievance/GrievanceTicketEmpty';
import { withSupportFlag } from '@/components/support/withSupportFlag';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useSupportTicketFlags } from '@/hooks/useSupportTicketFlags';
import { ClosedNote } from '@/screens/LiveChatScreen/ClosedNote';
import { renderWithProviders } from '@/utils/test-utils';

const OFF_TEXT =
  'This option is switched off for now. Please use another way to reach us from Support.';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
}));
// Support flags by key; one left out reads as the caller's default.
let mockFlags: Record<string, boolean> = {};
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: jest.fn((key: string, fallback: boolean) => mockFlags[key] ?? fallback),
}));
const mockedFlag = useFeatureFlag as jest.Mock;

function Page({ label }: Readonly<{ label: string }>) {
  return <Text testID="page">{label}</Text>;
}
const Gated = withSupportFlag(Page, 'support_sos', {
  title: (t) => t('mweb.common.callbackRequest'),
  testID: 'page-screen',
});

beforeEach(() => {
  jest.clearAllMocks();
  mockFlags = {};
});

describe('withSupportFlag', () => {
  it('shows the screen with its props, reading the flag on by default', () => {
    renderWithProviders(<Gated label="SOS form" />);
    expect(screen.getByTestId('page')).toHaveTextContent('SOS form');
    expect(screen.queryByTestId('support-feature-off')).toBeNull();
    expect(mockedFlag).toHaveBeenCalledWith('support_sos', true);
  });

  it('swaps the screen for its titled header over the switched-off note when off', () => {
    mockFlags = { support_sos: false };
    renderWithProviders(<Gated label="SOS form" />);
    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.getByTestId('page-screen-title')).toHaveTextContent('Callback Request');
    expect(screen.getByTestId('support-feature-off')).toBeOnTheScreen();
    expect(screen.getByText(OFF_TEXT)).toBeOnTheScreen();
  });

  it('names the wrapper after the screen', () => {
    expect(Gated.displayName).toBe('withSupportFlag(Page)');
  });
});

describe('useSupportTicketFlags', () => {
  it('reads re-open and rating on by default', () => {
    const { result } = renderHook(() => useSupportTicketFlags());
    expect(result.current).toEqual({ reopenOn: true, ratingOn: true });
    expect(mockedFlag).toHaveBeenCalledWith('support_ticket_reopen', true);
    expect(mockedFlag).toHaveBeenCalledWith('support_ticket_rating', true);
  });

  it('reports each one switched off on its own', () => {
    mockFlags = { support_ticket_reopen: false };
    expect(renderHook(() => useSupportTicketFlags()).result.current).toEqual({
      reopenOn: false,
      ratingOn: true,
    });
    mockFlags = { support_ticket_rating: false };
    expect(renderHook(() => useSupportTicketFlags()).result.current).toEqual({
      reopenOn: true,
      ratingOn: false,
    });
  });
});

describe('ClosedNote', () => {
  it('says the re-open window has passed while re-opening is on', () => {
    renderWithProviders(<ClosedNote reopenAllowed={false} deadlineLabel="" />);
    expect(screen.getByTestId('chat-closed-note')).toHaveTextContent(/re-open window has passed/);
  });

  it('just says resolved, with no window, while re-opening is off', () => {
    mockFlags = { support_ticket_reopen: false };
    renderWithProviders(<ClosedNote reopenAllowed={false} deadlineLabel="" />);
    expect(screen.getByTestId('chat-closed-note')).toHaveTextContent(
      'This conversation has been marked as resolved.',
    );
    expect(screen.queryByTestId('chat-reopen-deadline')).toBeNull();
  });
});

describe('GrievanceTicketEmpty', () => {
  it('offers the way into a new ticket while ticket creation is on', () => {
    renderWithProviders(<GrievanceTicketEmpty />);
    fireEvent.press(screen.getByTestId('grievance-ticket-empty-cta'));
    expect(mockNavigate).toHaveBeenCalledWith('SupportTickets');
  });

  it('drops that way in while ticket creation is off', () => {
    mockFlags = { support_ticket_open: false };
    renderWithProviders(<GrievanceTicketEmpty />);
    expect(screen.getByTestId('grievance-ticket-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('grievance-ticket-empty-cta')).toBeNull();
  });
});

describe('PodContactSupportLink', () => {
  it('shows the link while ticket creation is on', () => {
    const onPress = jest.fn();
    renderWithProviders(<PodContactSupportLink onPress={onPress} />);
    fireEvent.press(screen.getByTestId('pod-contact-support'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('hides the link while ticket creation is off', () => {
    mockFlags = { support_ticket_open: false };
    renderWithProviders(<PodContactSupportLink onPress={jest.fn()} />);
    expect(screen.queryByTestId('pod-contact-support')).toBeNull();
  });
});
