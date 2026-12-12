import { fireEvent, screen } from '@testing-library/react-native';
import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';
import { AttentionCard } from '../AttentionCard';
import { linkOptionsOf } from '@studio/navigation/linking';
import { STUDIO_APP_IDS, STUDIO_VARIANTS } from '@studio/variant/studioVariants';

import { QuickActions, quickActions } from '../QuickActions';

const byKey = (key: string) =>
  STUDIO_OPTION_LIST.VENUE.find((o) => o.key === key) as StudioOptionItem;
const VENUE_KEYS = STUDIO_VARIANTS.venue.quickActions;

describe('quickActions', () => {
  it('picks the everyday options in the app order, whatever order the menu lists them in', () => {
    const shuffled = [...STUDIO_OPTION_LIST.VENUE].reverse();
    expect(quickActions(shuffled, VENUE_KEYS).map((o) => o.key)).toEqual([...VENUE_KEYS]);
  });

  it('drops an option the partner does not have', () => {
    const items = STUDIO_OPTION_LIST.VENUE.filter(
      (o) => o.key !== 'calendar' && o.key !== 'settings',
    );
    expect(quickActions(items, VENUE_KEYS).map((o) => o.key)).toEqual([
      'slot-requests',
      'pods',
      'food-orders',
      'earnings',
    ]);
  });

  it.each(STUDIO_APP_IDS)('%s: every quick action is an option of its own catalogue', (id) => {
    const studio = STUDIO_VARIANTS[id];
    const picked = quickActions(linkOptionsOf(studio), studio.quickActions);
    expect(picked.map((o) => o.key)).toEqual([...studio.quickActions]);
  });
});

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
    expect(screen.queryByTestId('attention-none')).toBeNull();
    fireEvent.press(row);
    expect(onOpen).toHaveBeenCalledWith(requests);
  });

  it('says all caught up when nothing is waiting', () => {
    renderWithProviders(<AttentionCard waiting={[]} onOpen={jest.fn()} />);
    expect(screen.getByTestId('attention-none')).toHaveTextContent('You’re all caught up.');
  });
});
