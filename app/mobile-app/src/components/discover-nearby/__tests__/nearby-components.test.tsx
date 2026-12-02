import type { ReactNode } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { NearbyPlace } from '@duncit/utils';

import { NearbyFilterSheet } from '@/components/discover-nearby/NearbyFilterSheet';
import { NearbyMapSection } from '@/components/discover-nearby/NearbyMapSection';
import { NearbyMapView } from '@/components/discover-nearby/NearbyMapView';
import { NearbyBanner, NearbyProblem } from '@/components/discover-nearby/NearbyNotice';
import { NearbyPodPanel } from '@/components/discover-nearby/NearbyPodPanel';
import { DiscoverNearbyCard } from '@/components/home/DiscoverNearbyCard';
import { HappeningNearbySection } from '@/components/home/HappeningNearbySection';
import type { NearbyPod } from '@/hooks/useNearbyPods';
import { config } from '@/constants/config';
import { fallbackT } from '@/i18n/fallback';
import { useConfigStore } from '@/stores/config.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => true }),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));
// The pod card has its own suite; here it shows which pod it is and opens it.
jest.mock('@/components/home/PodCard', () => ({
  POD_CARD_RAIL_WIDTH: 268,
  PodCard: ({ pod, onPress }: { pod: NearbyPod; onPress: () => void }) => {
    const { Pressable: P, Text: T } = jest.requireActual('react-native');
    return (
      <P testID={`card-${pod.id}`} onPress={onPress}>
        <T>{pod.pod_title}</T>
      </P>
    );
  },
}));
// One slider per field: a press moves it to its maximum, so the form sees a real value change.
jest.mock('@/components/AppSlider', () => ({
  AppSlider: (p: {
    testID: string;
    max: number;
    value: number[];
    onValueChange: (v: number[]) => void;
  }) => {
    const { Pressable: P, Text: T } = jest.requireActual('react-native');
    return (
      <P testID={p.testID} onPress={() => p.onValueChange([p.max])}>
        <T>{`slider:${p.value[0]}`}</T>
      </P>
    );
  },
}));

const pod = (id: string, title: string) =>
  ({ id, pod_id: `${id}-slug`, pod_title: title, club_slug: 'art' }) as NearbyPod;
const placeOf = (pods: NearbyPod[], key = 'k'): NearbyPlace<NearbyPod> => ({
  key,
  lat: 1,
  lng: 2,
  distance_km: 1.5,
  pods,
});
const t = fallbackT;
const wrap = (ui: ReactNode) => renderWithProviders(<>{ui}</>);

beforeEach(() => {
  mockNavigate.mockReset();
  useConfigStore.setState({ googleMapApiKey: 'maps-key' });
});

describe('DiscoverNearbyCard and the Home section', () => {
  it('names itself and opens the screen', () => {
    const onPress = jest.fn();
    wrap(<DiscoverNearbyCard onPress={onPress} />);
    expect(screen.getByLabelText(t('discoverNearby.entryTitle'))).toBeOnTheScreen();
    expect(screen.getByText(t('discoverNearby.entryHint'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('discover-nearby-card'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps the map entry with no pod nearby, without the rail or its title, and opens Discover', () => {
    wrap(
      <HappeningNearbySection
        pods={[]}
        totalCount={0}
        filtered={false}
        onSeeAll={jest.fn()}
        onOpenPod={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('happening-nearby-header')).toBeNull();
    fireEvent.press(screen.getByTestId('discover-nearby-card'));
    expect(mockNavigate).toHaveBeenCalledWith('DiscoverNearby');
  });
});

describe('NearbyNotice', () => {
  it('names the problem as a heading, says what to do, and retries', () => {
    const onRetry = jest.fn();
    wrap(
      <NearbyProblem
        testID="oops"
        title="The map did not load"
        message="Check your connection."
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole('heading', { name: 'The map did not load' })).toBeOnTheScreen();
    expect(screen.getByTestId('oops')).toHaveTextContent('Check your connection.', {
      exact: false,
    });
    fireEvent.press(screen.getByTestId('oops-retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('offers no retry when trying again cannot help', () => {
    wrap(
      <NearbyProblem
        testID="soon"
        icon="schedule"
        tone="info"
        title="Coming soon"
        message="Still rolling out."
      />,
    );
    expect(screen.getByRole('heading', { name: 'Coming soon' })).toBeOnTheScreen();
    expect(screen.queryByTestId('soon-retry')).toBeNull();
  });

  it('floats a note over the map', () => {
    wrap(<NearbyBanner testID="note" message="No live pods within 5 km." />);
    expect(screen.getByTestId('note')).toHaveTextContent('No live pods within 5 km.', {
      exact: false,
    });
  });
});

describe('NearbyMapView', () => {
  it('loads the page at mWeb’s origin and passes on only the map’s own messages', () => {
    const onMessage = jest.fn();
    wrap(<NearbyMapView html="<p>map</p>" label="Pods near you" onMessage={onMessage} />);
    const view = screen.getByTestId('nearby-map');
    // The origin a website-restricted Maps key checks: the same site mWeb serves its map from.
    expect(view.props.source).toEqual({ html: '<p>map</p>', baseUrl: config.webUrl });
    expect(config.webUrl).toMatch(/^https?:\/\//);
    expect(view.props.accessibilityLabel).toBe('Pods near you');
    view.props.onMessage({ nativeEvent: { data: '{"type":"place","key":"1,2"}' } });
    view.props.onMessage({ nativeEvent: { data: 'gm-noise' } });
    view.props.onError();
    expect(onMessage.mock.calls).toEqual([[{ type: 'place', key: '1,2' }], [{ type: 'error' }]]);
  });
});

describe('NearbyMapSection', () => {
  const places = [
    placeOf([pod('p1', 'Sketch Night')], 'a'),
    placeOf([pod('p2', 'Loops'), pod('p3', 'Run')], 'b'),
  ];
  const renderSection = (over: Partial<Parameters<typeof NearbyMapSection>[0]> = {}) => {
    const onOpenPlace = jest.fn();
    wrap(
      <NearbyMapSection
        centre={{ lat: 26.85, lng: 80.95 }}
        radiusKm={5}
        places={places}
        layer="theme"
        onOpenPlace={onOpenPlace}
        {...over}
      />,
    );
    return onOpenPlace;
  };
  const send = (data: string) =>
    act(() => screen.getByTestId('nearby-map').props.onMessage({ nativeEvent: { data } }));

  it('shows the radar over the map until the page says it is drawn, with a labelled pin per place', () => {
    renderSection();
    const html: string = screen.getByTestId('nearby-map').props.source.html;
    expect(html).toContain('key=maps-key');
    expect(html).toContain(
      JSON.stringify(
        t('discoverNearby.pinOne', { vars: { title: 'Sketch Night', distance: '1.5' } }),
      ),
    );
    expect(html).toContain(
      JSON.stringify(t('discoverNearby.pinMany', { vars: { count: 2, distance: '1.5' } })),
    );
    expect(screen.getByTestId('nearby-map-radar')).toBeOnTheScreen();
    send('{"type":"ready"}');
    expect(screen.queryByTestId('nearby-map-radar')).toBeNull();
    expect(screen.queryByTestId('nearby-empty')).toBeNull();
  });

  it('opens the place a pin was tapped for', () => {
    const onOpenPlace = renderSection();
    send('{"type":"place","key":"b"}');
    expect(onOpenPlace).toHaveBeenCalledWith('b');
  });

  it('offers a retry when Maps cannot load, and loads the page again', () => {
    renderSection();
    send('{"type":"error"}');
    expect(screen.getByTestId('nearby-map-error')).toHaveTextContent(t('discoverNearby.mapError'), {
      exact: false,
    });
    fireEvent.press(screen.getByTestId('nearby-map-error-retry'));
    expect(screen.getByTestId('nearby-map')).toBeOnTheScreen();
    expect(screen.getByTestId('nearby-map-radar')).toBeOnTheScreen();
  });

  it('cannot draw a map without a key', () => {
    useConfigStore.setState({ googleMapApiKey: '' });
    renderSection();
    expect(screen.getByTestId('nearby-map-error')).toBeOnTheScreen();
  });

  it('suggests a wider distance when nothing is in range', () => {
    renderSection({ places: [] });
    expect(screen.getByTestId('nearby-empty')).toHaveTextContent(
      t('discoverNearby.empty', { vars: { radius: 5 } }),
      { exact: false },
    );
  });

  it('says the map is centred on the header city when the device location was off', () => {
    renderSection({ city: 'Lucknow' });
    expect(screen.getByTestId('nearby-city-fallback')).toHaveTextContent(
      t('discoverNearby.cityFallback', { vars: { city: 'Lucknow' } }),
      { exact: false },
    );
  });
});

describe('NearbyFilterSheet', () => {
  const renderSheet = (values = { radius_km: 5, limit: 30 }) => {
    const props = {
      open: true,
      values,
      layer: 'theme' as const,
      onLayer: jest.fn(),
      onClose: jest.fn(),
      onApply: jest.fn(),
    };
    wrap(<NearbyFilterSheet {...props} />);
    return props;
  };

  it('starts from the values in use, in words', () => {
    renderSheet({ radius_km: 8, limit: 40 });
    expect(screen.getByText(t('discoverNearby.filter.title'))).toBeOnTheScreen();
    expect(screen.getByTestId('nearby-filter-radius_km-value')).toHaveTextContent(
      t('discoverNearby.filter.radiusValue', { vars: { radius: 8 } }),
    );
    expect(screen.getByTestId('nearby-filter-limit-value')).toHaveTextContent(
      t('discoverNearby.filter.countValue', { vars: { count: 40 } }),
    );
  });

  it('applies what the sliders are moved to', async () => {
    const props = renderSheet();
    fireEvent.press(screen.getByTestId('nearby-filter-radius_km'));
    fireEvent.press(screen.getByTestId('nearby-filter-limit'));
    fireEvent.press(screen.getByTestId('nearby-filter-apply'));
    await waitFor(() =>
      expect(props.onApply).toHaveBeenCalledWith({ radius_km: 25, limit: 100 }, undefined),
    );
  });

  it('puts the defaults back on Reset', async () => {
    const props = renderSheet({ radius_km: 20, limit: 90 });
    fireEvent.press(screen.getByTestId('nearby-filter-reset'));
    fireEvent.press(screen.getByTestId('nearby-filter-apply'));
    await waitFor(() =>
      expect(props.onApply).toHaveBeenCalledWith({ radius_km: 5, limit: 30 }, undefined),
    );
  });

  it('refuses a value from outside the range, naming it, and applies nothing', async () => {
    const props = renderSheet({ radius_km: 40, limit: 150 });
    fireEvent.press(screen.getByTestId('nearby-filter-apply'));
    expect(
      await screen.findByText(
        t('discoverNearby.filter.radiusRange', { vars: { min: 1, max: 25 } }),
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(t('discoverNearby.filter.countRange', { vars: { min: 0, max: 100 } })),
    ).toBeOnTheScreen();
    expect(props.onApply).not.toHaveBeenCalled();
  });

  it('closes from the button or the backdrop', () => {
    const props = renderSheet();
    fireEvent.press(screen.getByTestId('nearby-filter-close'));
    fireEvent.press(screen.getByTestId('nearby-filter-backdrop'));
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });
});

describe('NearbyPodPanel', () => {
  const pods = [pod('p1', 'Sketch Night'), pod('p2', 'Loops')];

  it('stays shut with no place', () => {
    wrap(<NearbyPodPanel place={null} onClose={jest.fn()} />);
    expect(screen.queryByText(t('discoverNearby.drawerTitle'))).toBeNull();
  });

  it('lists every pod at the place with how far it is', () => {
    wrap(<NearbyPodPanel place={placeOf(pods)} onClose={jest.fn()} />);
    expect(screen.getByText(t('discoverNearby.drawerTitle'))).toBeOnTheScreen();
    expect(
      screen.getByText(t('discoverNearby.distance', { vars: { distance: '1.5' } })),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('card-p1')).toHaveTextContent('Sketch Night');
    expect(screen.getByTestId('card-p2')).toHaveTextContent('Loops');
  });

  it('opens the full pod from the button or the card, closing the panel first', () => {
    const onClose = jest.fn();
    wrap(<NearbyPodPanel place={placeOf(pods)} onClose={onClose} />);
    fireEvent.press(screen.getByTestId('nearby-view-full-p2'));
    expect(mockNavigate).toHaveBeenLastCalledWith('PodDetails', {
      clubSlug: 'art',
      podSlug: 'p2-slug',
    });
    fireEvent.press(screen.getByTestId('card-p1'));
    expect(mockNavigate).toHaveBeenLastCalledWith('PodDetails', {
      clubSlug: 'art',
      podSlug: 'p1-slug',
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('closes from the button or the backdrop', () => {
    const onClose = jest.fn();
    wrap(<NearbyPodPanel place={placeOf(pods)} onClose={onClose} />);
    fireEvent.press(screen.getByLabelText(t('discoverNearby.close')));
    fireEvent.press(screen.getByTestId('nearby-panel-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
