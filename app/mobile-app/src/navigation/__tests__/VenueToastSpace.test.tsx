import { Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { dock } from '@duncit/auth-tokens';

import { VenueToastSpace } from '@/navigation/VenueToastSpace';
import { useVenueToastStore } from '@/stores/venue-toast.store';
import { renderWithProviders } from '@/utils/test-utils';

const padding = () => screen.getByTestId('venue-toast-space').props.style.paddingBottom;

afterEach(() => act(() => useVenueToastStore.getState().setHeight(0)));

describe('VenueToastSpace', () => {
  it("keeps a pushed screen's foot above the card while it shows", () => {
    renderWithProviders(
      <VenueToastSpace active>
        <Text>the page</Text>
      </VenueToastSpace>,
    );
    expect(padding()).toBe(0);
    act(() => useVenueToastStore.getState().setHeight(90));
    expect(padding()).toBe(90 + dock.gap);
  });

  it('leaves the tabs to reserve their own room', () => {
    useVenueToastStore.getState().setHeight(90);
    renderWithProviders(
      <VenueToastSpace active={false}>
        <Text>a tab</Text>
      </VenueToastSpace>,
    );
    expect(padding()).toBe(0);
  });
});
