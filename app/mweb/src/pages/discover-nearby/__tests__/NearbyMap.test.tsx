import { fireEvent, render, screen, within } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { describe, expect, it, vi } from 'vitest';
import type { NearbyPlace } from '@duncit/utils';
import { fallbackT } from '../../../i18n/fallback';
import NearbyMap from '../NearbyMap';
import type { NearbyPodData } from '../queries';
import { OFF_SCREEN_LAT, fakeMaps } from './fakeMaps';

const theme = createTheme({ palette: { mode: 'dark', primary: { main: '#7c5cff' } } });
const pod = (id: string, title: string): NearbyPodData => ({ id, pod_id: id, pod_title: title, club_slug: 'club' });
const places: NearbyPlace<NearbyPodData>[] = [
  { key: 'a', lat: 2, lng: 3, distance_km: 0.4, pods: [pod('p1', 'Sketch Night')] },
  { key: 'b', lat: 4, lng: 5, distance_km: 2.1, pods: [pod('p2', 'Loops'), pod('p3', 'Run club')] },
  { key: 'gone', lat: OFF_SCREEN_LAT, lng: 1, distance_km: 3, pods: [pod('p4', 'Nowhere')] },
];

function renderMap(over: Partial<Parameters<typeof NearbyMap>[0]> = {}) {
  const fake = fakeMaps();
  const onOpenPlace = vi.fn();
  const props = {
    maps: fake.api,
    centre: { lat: 1, lng: 1 },
    radiusKm: 5,
    places,
    layer: 'theme' as const,
    onOpenPlace,
    ...over,
  };
  const view = render(
    <ThemeProvider theme={theme}>
      <NearbyMap {...props} />
    </ThemeProvider>,
  );
  return { ...fake, onOpenPlace, view, props };
}

describe('NearbyMap', () => {
  it('builds the map once at the centre, quiet, with the theme styles', () => {
    const { maps } = renderMap();
    expect(maps).toHaveLength(1);
    expect(maps[0].options).toMatchObject({ center: { lat: 1, lng: 1 }, disableDefaultUI: true, zoomControl: true });
    expect(maps[0].styles?.[0]).toEqual({ elementType: 'geometry', stylers: [{ color: theme.palette.background.default }] });
  });

  it('draws the radius in the accent and fits the map to it', () => {
    const { maps, circles } = renderMap({ radiusKm: 8 });
    expect(circles[0].options).toMatchObject({ radius: 8000, strokeColor: '#7c5cff', fillColor: '#7c5cff' });
    expect(maps[0].fits).toEqual([{ bounds: circles[0].getBounds(), padding: 24 }]);
  });

  it('redraws the circle when the distance changes, and restyles for another layer', () => {
    const { maps, circles, view, props } = renderMap();
    view.rerender(
      <ThemeProvider theme={theme}>
        <NearbyMap {...props} radiusKm={12} layer="light" />
      </ThemeProvider>,
    );
    expect(circles[0].map).toBeNull();
    expect(circles[1].options.radius).toBe(12000);
    expect(maps).toHaveLength(1);
    expect(maps[0].styles).toHaveLength(2);
  });

  it('puts a labelled pin per place on screen, the count on a shared one, and you-are-here', () => {
    const { overlays } = renderMap({ selectedKey: 'b' });
    const pane = within(overlays[0].pane as HTMLElement);
    const pins = pane.getAllByTestId('nearby-pin');
    expect(pins).toHaveLength(2);
    expect(pins[0]).toHaveAccessibleName(fallbackT('discoverNearby.pinOne', { vars: { title: 'Sketch Night', distance: '0.4' } }));
    expect(pins[1]).toHaveAccessibleName(fallbackT('discoverNearby.pinMany', { vars: { count: 2, distance: '2.1' } }));
    expect(pins[1]).toHaveTextContent('2');
    expect(pins[0]).toHaveAttribute('aria-pressed', 'false');
    expect(pins[1]).toHaveAttribute('aria-pressed', 'true');
    expect(pins[0]).toHaveStyle({ left: '30px', top: '20px' });
    expect(pane.getByRole('img', { name: fallbackT('discoverNearby.youAreHere') })).toBeInTheDocument();
  });

  it('opens the place a pin stands for', () => {
    const { onOpenPlace } = renderMap();
    fireEvent.click(screen.getAllByTestId('nearby-pin')[1]);
    expect(onOpenPlace).toHaveBeenCalledWith(places[1]);
  });

  it('keeps every pin’s touches from the map, so a tap reaches the pin', () => {
    const fake = fakeMaps();
    const shield = vi.fn();
    fake.api.OverlayView.preventMapHitsAndGesturesFrom = shield;
    renderMap({ maps: fake.api });
    const pins = screen.getAllByTestId('nearby-pin');
    expect(shield.mock.calls.map(([element]) => element)).toEqual(expect.arrayContaining(pins));
  });

  it('leaves out you-are-here when the centre is off screen', () => {
    renderMap({ centre: { lat: OFF_SCREEN_LAT, lng: 0 } });
    expect(screen.queryByTestId('nearby-you')).toBeNull();
    expect(screen.getAllByTestId('nearby-pin')).toHaveLength(2);
  });

  it('takes the pin layer and the circle off the map when it goes', () => {
    const { overlays, circles, view } = renderMap();
    view.unmount();
    expect(overlays[0].map).toBeNull();
    expect(circles[0].map).toBeNull();
  });
});
