import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme } from '@mui/material/styles';
import { light } from '@duncit/auth-tokens';
import type { MapsApi } from '@duncit/location';
import NetworkMap from '../src/map/NetworkMap';
import type { MapNetwork } from '../src/types';
import { fakeMaps, OFF_SCREEN_LAT } from './fake-maps';
import { entity, node } from './fixtures';
import { en } from './testkit';

const maps = vi.hoisted(() => ({ key: 'test-key', load: null as null | (() => Promise<unknown>) }));
vi.mock('../../location/src/queries', async (load) => ({ ...(await load<object>()), useGoogleMapsApiKey: () => maps.key }));
vi.mock('../../location/src/googleMapsJs', () => ({ loadGoogleMaps: () => maps.load?.() }));

const network = (over: Partial<MapNetwork> = {}): MapNetwork => ({ nodes: [node()], total: 1, unplaced: 0, truncated: false, ...over });
const far = node({ id: 'host-2', entity_type: 'HOST', name: 'Neel Art', lat: 26.95, lng: 81.05 }, 14.2);
/** Far enough from the crowd that the star leaves it alone. */
const away = entity({ lat: 26.5, lng: 80.5 });
const palette = createTheme().palette;
const near = node({ id: 'community-1', entity_type: 'COMMUNITY', name: 'Lucknow Makers', lat: 26.861, lng: 80.961 }, 1.5);

let fake: ReturnType<typeof fakeMaps>;
beforeEach(() => {
  fake = fakeMaps();
  maps.key = 'test-key';
  maps.load = () => Promise.resolve(fake.api as MapsApi);
});

async function open(props: Partial<Parameters<typeof NetworkMap>[0]> = {}) {
  const onSelect = vi.fn();
  const all = { anchor: entity(), network: network(), radiusKm: 5, selectedId: null, onSelect, ...props };
  const view = render(<NetworkMap {...all} />);
  await waitFor(() => expect(fake.fits).toHaveLength(1));
  return { onSelect, show: (next: Partial<Parameters<typeof NetworkMap>[0]>) => view.rerender(<NetworkMap {...all} {...next} />), ...view };
}

describe('getting the map', () => {
  it('waits, then draws it', async () => {
    render(<NetworkMap anchor={entity()} network={undefined} radiusKm={null} selectedId={null} onSelect={vi.fn()} />);
    expect(screen.getByTestId('strategic-map-loading')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: en('strategic.map.label', { vars: { name: 'Asha Pottery' } }) })).toBeInTheDocument();
    expect(fake.circles).toHaveLength(0);
  });

  it('says why there is no map: no key, a failed script, or a centre nobody could place', async () => {
    maps.key = '';
    const { unmount } = render(<NetworkMap anchor={entity()} network={network()} radiusKm={5} selectedId={null} onSelect={vi.fn()} />);
    expect(await screen.findByText(en('strategic.map.noKey'))).toBeInTheDocument();
    expect(screen.queryByTestId('strategic-map-legend')).toBeNull();
    unmount();

    maps.key = 'test-key';
    maps.load = () => Promise.reject(new Error('blocked'));
    const second = render(<NetworkMap anchor={entity()} network={network()} radiusKm={5} selectedId={null} onSelect={vi.fn()} />);
    expect(await screen.findByText(en('strategic.map.failed'))).toBeInTheDocument();
    second.unmount();

    maps.load = () => Promise.resolve(fake.api);
    render(<NetworkMap anchor={entity({ lat: null, lng: null })} network={network()} radiusKm={5} selectedId={null} onSelect={vi.fn()} />);
    expect(await screen.findByText(en('strategic.map.noAnchor'))).toBeInTheDocument();
  });

  it.each(['resolves', 'rejects'])('ignores a script that %s after the page has gone', async (how) => {
    let settle: () => void = () => undefined;
    maps.load = () => new Promise((resolve, reject) => {
      settle = () => (how === 'resolves' ? resolve(fake.api) : reject(new Error('late')));
    });
    const { unmount } = render(<NetworkMap anchor={entity()} network={network()} radiusKm={5} selectedId={null} onSelect={vi.fn()} />);
    unmount();
    await act(async () => settle());
    expect(fake.made).toHaveLength(0);
  });

  it('says what the map leaves out', async () => {
    const { show } = await open({ network: network({ total: 0, nodes: [] }) });
    expect(screen.getByText(en('strategic.map.empty'))).toBeInTheDocument();
    show({ network: network({ total: 900, unplaced: 2, truncated: true }) });
    expect(screen.getByText(en('strategic.map.unplaced', { count: 2 }))).toBeInTheDocument();
    expect(screen.getByText(en('strategic.map.truncated', { vars: { shown: 1, total: 900 } }))).toBeInTheDocument();
  });
});

describe('what is drawn', () => {
  it('puts the centre in Duncit Red with its radius circle, and names every colour', async () => {
    await open();
    expect(fake.circles[0].options).toMatchObject({ radius: 5000, center: { lat: 26.85, lng: 80.95 }, strokeColor: light.brand });
    const anchor = screen.getByTestId('strategic-anchor-pin');
    expect(anchor).toHaveAccessibleName(`${en('strategic.map.anchor')}: Asha Pottery`);
    expect(anchor).toHaveStyle({ left: '80950px', top: '26850px' });
    const legend = within(screen.getByTestId('strategic-map-legend')).getAllByRole('listitem');
    expect(legend.map((item) => item.textContent)).toEqual([en('strategic.map.anchor'), en('strategic.typeTabs.HOST'), en('strategic.typeTabs.VENUE'), en('strategic.typeTabs.COMMUNITY')]);
  });

  it('draws a pin as a named button with a line to the centre, and picks it on a press', async () => {
    const { onSelect, show } = await open({ network: network({ nodes: [node(), far], total: 2 }) });
    const pin = screen.getByRole('button', { name: en('strategic.map.pin', { vars: { name: 'Clay Cafe', type: en('strategic.types.VENUE'), distance: '1.4 km' } }) });
    expect(pin).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('strategic-line-label-venue-1')).toBeNull();
    await userEvent.click(pin);
    expect(onSelect).toHaveBeenCalledWith('venue-1');

    show({ network: network({ nodes: [node(), far], total: 2 }), selectedId: 'venue-1' });
    expect(screen.getByTestId('strategic-pin-venue-1')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('strategic-line-label-venue-1')).toHaveTextContent('1.4 km');
    expect(Number(screen.getByTestId('strategic-line-venue-1').getAttribute('stroke-width'))).toBeGreaterThan(Number(screen.getByTestId('strategic-line-host-2').getAttribute('stroke-width')));
  });

  it('says a distance is approximate, and leaves it out when there is none', async () => {
    await open({ network: network({ nodes: [node({ location_precision: 'AREA' }), node({ id: 'host-2', name: 'Neel Art', entity_type: 'HOST', lat: 27, lng: 82 }, null)], total: 2 }) });
    expect(screen.getByTestId('strategic-pin-venue-1')).toHaveAccessibleName(new RegExp(en('strategic.units.approxKm', { vars: { km: 1.4 } })));
    expect(screen.getByTestId('strategic-pin-host-2')).toHaveAccessibleName(en('strategic.map.pinNoDistance', { vars: { name: 'Neel Art', type: en('strategic.types.HOST') } }));
  });

  it('skips a partner with no coordinates and one off the projection', async () => {
    await open({ network: network({ nodes: [node({ lat: null }), node({ id: 'x', lng: null }), node({ id: 'y', lat: OFF_SCREEN_LAT })], total: 3 }) });
    expect(screen.queryAllByTestId(/^strategic-pin-/)).toHaveLength(0);
  });

  it('draws the pins without lines when the centre itself is off the projection', async () => {
    await open({ anchor: entity({ lat: OFF_SCREEN_LAT }) });
    expect(screen.getByTestId('strategic-pin-venue-1')).toBeInTheDocument();
    expect(screen.queryByTestId('strategic-anchor-pin')).toBeNull();
    expect(screen.queryByTestId('strategic-line-venue-1')).toBeNull();
  });
});

describe('a crowded spot', () => {
  const crowd = network({ nodes: [node(), near, far], total: 3 });
  const group = () => screen.getByRole('button', { name: en('strategic.map.cluster', { count: 2 }) });

  it('becomes one pin with its count, and lists who is there', async () => {
    const { onSelect } = await open({ network: crowd });
    expect(group()).toHaveTextContent('2');
    expect(group()).not.toHaveAttribute('aria-pressed');
    await userEvent.click(group());
    await userEvent.click(await screen.findByRole('menuitem', { name: /Lucknow Makers/ }));
    expect(onSelect).toHaveBeenCalledWith('community-1');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });

  it('zooms to just those pins, or closes on Escape', async () => {
    const { onSelect } = await open({ network: crowd });
    const before = fake.fits.length;
    await userEvent.click(group());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(fake.fits).toHaveLength(before);
    await userEvent.click(group());
    await userEvent.click(await screen.findByTestId('strategic-cluster-zoom'));
    expect(fake.fits.at(-1)?.bounds).toEqual({ north: 26.861, south: 26.86, east: 80.961, west: 80.96 });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('is led by the chosen partner, so the chosen one keeps its own place and colour', async () => {
    await open({ anchor: away, network: crowd, selectedId: 'community-1' });
    expect(screen.getByTestId('strategic-pin-community-1')).toHaveStyle({ left: '80961px', backgroundColor: palette.secondary.main });
    expect(screen.queryByTestId('strategic-pin-venue-1')).toBeNull();
  });

  it('takes the type colour only when everybody in it is of that type', async () => {
    const { show } = await open({ anchor: away, network: crowd });
    expect(group()).toHaveStyle({ backgroundColor: palette.grey[800] });
    show({ anchor: away, network: network({ nodes: [node(), node({ id: 'venue-2' })], total: 2 }) });
    expect(group()).toHaveStyle({ backgroundColor: palette.info.main });
  });

  it('stands beside the star, not under it, when it is right at the centre', async () => {
    const { onSelect } = await open({ network: network({ nodes: [node({ lat: 26.85, lng: 80.95 }, 0)] }) });
    expect(screen.getByTestId('strategic-anchor-pin')).toHaveStyle({ left: '80950px', top: '26850px' });
    const pin = screen.getByTestId('strategic-pin-venue-1');
    expect(pin).toHaveStyle({ left: '80984px', top: '26850px' });
    await userEvent.click(pin);
    expect(onSelect).toHaveBeenCalledWith('venue-1');
  });
});

describe('fitting', () => {
  it('fits again when what is shown changes, not on every repaint, and on the button', async () => {
    const { show } = await open();
    expect(fake.fits).toHaveLength(1);
    expect(fake.made).toHaveLength(1);
    show({ selectedId: 'venue-1' });
    expect(fake.fits).toHaveLength(1);
    show({ network: network({ nodes: [node(), far], total: 2 }) });
    expect(fake.fits).toHaveLength(2);
    await userEvent.click(screen.getByTestId('strategic-map-fit'));
    expect(fake.fits).toHaveLength(3);
    expect(fake.made).toHaveLength(1);
  });

  it('fills the circle with the zone’s shade, and redraws it when the shade changes', async () => {
    const { show } = await open({ areaColor: '#336633' });
    expect(fake.circles[0].options).toMatchObject({ fillColor: '#336633', fillOpacity: 0.22, strokeColor: light.brand });
    show({ areaColor: undefined });
    expect(fake.circles[0].map).toBeNull();
    expect(fake.circles[1].options).toMatchObject({ fillColor: light.brand, fillOpacity: 0.06 });
  });

  it('moves the circle with the radius and drops everything on leaving', async () => {
    const { show, unmount } = await open();
    show({ radiusKm: 10 });
    expect(fake.circles.map(({ map, options }) => [map === null, options.radius])).toEqual([[true, 5000], [false, 10000]]);
    show({ radiusKm: null });
    expect(fake.circles[1].map).toBeNull();
    unmount();
    expect(fake.overlays[0].map).toBeNull();
  });
});
