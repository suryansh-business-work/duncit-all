import { fireEvent, screen } from '@testing-library/react-native';

import { ChangeRequestBoard } from '@/components/change-requests/ChangeRequestBoard';
import { renderWithProviders } from '@/utils/test-utils';

const mockReload = jest.fn(async () => undefined);
let mockFailed: boolean;
jest.mock('@/hooks/usePodChangeRequests', () => ({
  usePodChangeRequests: () => ({
    failed: mockFailed,
    feedback: null,
    board: { incoming: [], mine: [] },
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
});
