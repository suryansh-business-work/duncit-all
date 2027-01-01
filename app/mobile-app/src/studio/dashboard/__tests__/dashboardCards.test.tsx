import { fireEvent, screen } from '@testing-library/react-native';
import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';
import { AttentionCard } from '../AttentionCard';

import { QuickActions } from '../QuickActions';

const byKey = (key: string) =>
  STUDIO_OPTION_LIST.VENUE.find((o) => o.key === key) as StudioOptionItem;

describe('QuickActions', () => {
  it('opens the tapped option', () => {
    const onOpen = jest.fn();
    renderWithProviders(
      <QuickActions actions={[byKey('pods'), byKey('earnings')]} onOpen={onOpen} />,
    );
    expect(screen.getByText('Quick actions')).toBeTruthy();
    fireEvent.press(screen.getByTestId('quick-action-earnings'));
    expect(onOpen).toHaveBeenCalledWith(byKey('earnings'));
  });

  it('shows nothing when no everyday option is on', () => {
    renderWithProviders(<QuickActions actions={[]} onOpen={jest.fn()} />);
    expect(screen.queryByText('Quick actions')).toBeNull();
  });
});

describe('AttentionCard', () => {
  it('lists what is waiting with its count and opens it', () => {
    const onOpen = jest.fn();
    const requests = byKey('slot-requests');
    renderWithProviders(<AttentionCard waiting={[{ item: requests, count: 3 }]} onOpen={onOpen} />);
    const row = screen.getByTestId('attention-slot-requests');
    expect(row.props['aria-label']).toMatch(/, 3$/);
    expect(screen.getByText('3')).toBeTruthy();
    fireEvent.press(row);
    expect(onOpen).toHaveBeenCalledWith(requests);
  });

  it('opens each of several waiting options on its own row', () => {
    const onOpen = jest.fn();
    const requests = byKey('slot-requests');
    const pods = byKey('pods');
    renderWithProviders(
      <AttentionCard
        waiting={[
          { item: requests, count: 3 },
          { item: pods, count: 1 },
        ]}
        onOpen={onOpen}
      />,
    );
    fireEvent.press(screen.getByTestId('attention-pods'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(pods);
  });
});
