import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ChangeRequestBoard } from '@/components/change-requests/ChangeRequestBoard';
import { renderWithProviders } from '@/utils/test-utils';

const mockReload = jest.fn(async () => undefined);
let mockFailed: boolean;
let mockIncoming: object[] = [];
let mockMine: object[] = [];
const mockWithdraw = jest.fn(async () => true);
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/hooks/usePodChangeRequests', () => ({
  usePodChangeRequests: () => ({
    failed: mockFailed,
    feedback: null,
    board: { incoming: mockIncoming, mine: mockMine },
    withdraw: mockWithdraw,
    busy: false,
    isLoading: false,
    reload: mockReload,
  }),
}));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => iso }),
}));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/club-admin/LoadErrorNotice', () => ({
  LoadErrorNotice: (props: object) =>
    jest.requireActual('react').createElement(jest.requireActual('react-native').View, props),
}));

describe('ChangeRequestBoard', () => {
  it('explains the incoming list, and only that one', () => {
    mockFailed = false;
    renderWithProviders(<ChangeRequestBoard />);
    expect(screen.getByTestId('change-requests-incoming-subtitle')).toHaveTextContent(
      'changeRequest.incomingSubtitle',
    );
    expect(screen.queryByTestId('change-requests-mine-subtitle')).toBeNull();
  });

  it('reloads from the error notice when the read failed', () => {
    mockFailed = true;
    renderWithProviders(<ChangeRequestBoard />);
    fireEvent(screen.getByTestId('change-requests-error'), 'retry');
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it('opens a waiting request on its pod, and links none without a public page', () => {
    mockFailed = false;
    const waiting = (id: string, slug: string) => ({
      id,
      change_request_no: id,
      role: 'HOST',
      status: 'OFFERED',
      resolution: 'NONE',
      reason: '',
      health_penalty: 0,
      created_at: '1 Jan',
      offer: null,
      pod: {
        pod_title: 'Night Smash',
        pod_date_time: '3 Jan',
        attendee_count: 8,
        club_slug: slug,
        pod_slug: slug,
      },
    });
    mockIncoming = [waiting('r1', 'smash'), waiting('r2', '')];
    renderWithProviders(<ChangeRequestBoard />);

    fireEvent.press(screen.getByTestId('change-requests-incoming-r1-open'));
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', {
      clubSlug: 'smash',
      podSlug: 'smash',
    });
    expect(screen.queryByTestId('change-requests-incoming-r2-open')).toBeNull();
    mockIncoming = [];
  });

  it('withdraws only after the red-outlined confirm', () => {
    mockFailed = false;
    mockMine = [
      {
        id: 'm1',
        change_request_no: 'CR-1',
        role: 'HOST',
        status: 'OPEN',
        resolution: 'NONE',
        reason: '',
        health_penalty: 0,
        created_at: '1 Jan',
        offer: null,
        pod: {
          pod_title: 'Night Smash',
          pod_date_time: '3 Jan',
          attendee_count: 8,
          club_slug: '',
          pod_slug: '',
        },
      },
    ];
    renderWithProviders(<ChangeRequestBoard />);

    fireEvent.press(screen.getByTestId('change-requests-mine-m1-withdraw'));
    const confirm = screen.getByTestId('change-requests-withdraw-confirm-confirm');
    expect(StyleSheet.flatten(confirm.props.style).backgroundColor).toBe('transparent');
    expect(mockWithdraw).not.toHaveBeenCalled();
    fireEvent.press(confirm);
    expect(mockWithdraw).toHaveBeenCalledWith('m1', 'changeRequest.withdrawn');
    mockMine = [];
  });
});
