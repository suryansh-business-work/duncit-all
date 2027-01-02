import { fireEvent, screen } from '@testing-library/react-native';

import { NewPodLauncher } from '@/components/club-admin/NewPodLauncher';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
const mockTrackPress = jest.fn();
jest.mock('@/services/product-analytics', () => ({
  ...jest.requireActual('@/services/product-analytics'),
  trackPress: (element: unknown) => mockTrackPress(element),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
let mockAutoPods = false;
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string) => key === 'auto_pods' && mockAutoPods,
}));

beforeEach(() => {
  mockNavigate.mockClear();
  mockTrackPress.mockClear();
  mockAutoPods = false;
});

describe('NewPodLauncher', () => {
  it('opens the ordinary editor at once while Auto Pods are off', () => {
    renderWithProviders(<NewPodLauncher clubId="c1" />);
    // A round "+" in the header: the words are its name, not its face.
    expect(screen.getByTestId('club-pods-new').props['aria-label']).toBe('New Pod');
    fireEvent.press(screen.getByTestId('club-pods-new'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubPodEditor', { clubId: 'c1' });
    expect(screen.queryByTestId('pod-kind-auto')).toBeNull();
    expect(mockTrackPress).toHaveBeenCalledWith({
      id: 'club-pods-new',
      name: 'New Pod',
      type: 'button',
    });
  });

  it('draws the empty card with the same door when the list has nothing', () => {
    renderWithProviders(<NewPodLauncher clubId="c1" emptyText="No pods here" />);
    expect(screen.getByTestId('club-pods-empty')).toHaveTextContent(/No pods here/);
    expect(screen.queryByTestId('club-pods-new')).toBeNull();
    fireEvent.press(screen.getByTestId('club-pods-empty-action'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubPodEditor', { clubId: 'c1' });
  });

  it('asks Normal Pod or Auto Pod first, with the same words as mWeb', () => {
    mockAutoPods = true;
    renderWithProviders(<NewPodLauncher clubId="c1" />);
    fireEvent.press(screen.getByTestId('club-pods-new'));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText('What kind of pod?')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-kind-normal')).toHaveTextContent(/Normal Pod/);
    expect(screen.getByTestId('pod-kind-auto')).toHaveTextContent(/Auto Pod/);
  });

  it('opens the Auto Pod editor for the club when Auto Pod is picked', () => {
    mockAutoPods = true;
    renderWithProviders(<NewPodLauncher clubId="c1" />);
    fireEvent.press(screen.getByTestId('club-pods-new'));
    fireEvent.press(screen.getByTestId('pod-kind-auto'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubAutoPodEditor', { clubId: 'c1' });
    expect(screen.queryByTestId('pod-kind-auto')).toBeNull();
  });

  it('opens the ordinary editor when Normal Pod is picked', () => {
    mockAutoPods = true;
    renderWithProviders(<NewPodLauncher clubId="c1" />);
    fireEvent.press(screen.getByTestId('club-pods-new'));
    fireEvent.press(screen.getByTestId('pod-kind-normal'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubPodEditor', { clubId: 'c1' });
  });

  it('closes without going anywhere when dismissed', () => {
    mockAutoPods = true;
    renderWithProviders(<NewPodLauncher clubId="c1" />);
    fireEvent.press(screen.getByTestId('club-pods-new'));
    fireEvent.press(screen.getByTestId('pod-kind-sheet-backdrop'));
    expect(screen.queryByTestId('pod-kind-auto')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
