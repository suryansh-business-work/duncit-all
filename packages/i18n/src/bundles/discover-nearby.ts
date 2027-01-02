import type { NestedCatalogue } from '../catalogue';

/**
 * Discover pods near you: the Home entry, the radar while it looks, the map
 * of live pods around the member, its filter and the pod drawer a pin opens.
 *
 * Rendered by mWeb AND the native app — same keys, same words (rule 27).
 * NOT keyed: pod titles, places and distances — those are data.
 */
export const DISCOVER_NEARBY_BUNDLE: NestedCatalogue = {
  discoverNearby: {
    entryTitle: 'Discover pods near you',
    entryHint: 'See live pods on a map around you',
    seeOnMap: 'See on Map',
    title: 'Pods near you',
    podList: 'Pods on the map',
    back: 'Back',
    searching: 'Searching nearby pods…',
    searchingHint: 'Looking within {radius} km of you',
    foundOne: '1 pod within {radius} km',
    foundMany: '{count} pods within {radius} km',
    empty: 'No live pods within {radius} km. Try a wider distance.',
    // Location permission refused or unavailable: the map falls back to the city picked in the header.
    cityFallback: 'Location is off, so the map is centred on {city}.',
    noLocationTitle: 'Location needed',
    noLocation: 'Turn on location, or pick a city, to see pods near you.',
    mapErrorTitle: 'The map did not load',
    mapError: 'The map could not load. Check your connection and try again.',
    loadErrorTitle: 'Could not load pods',
    loadError: 'Could not load the pods near you. Try again.',
    // The server does not know nearbyPods yet: the app is newer than the server it talks to.
    unavailableTitle: 'Coming soon',
    unavailable: 'Discover pods near you is still rolling out. Please check back soon.',
    retry: 'Try again',
    youAreHere: 'You are here',
    pinOne: '{title}, {distance} km away',
    pinMany: '{count} pods, {distance} km away',
    distance: '{distance} km away',
    drawerTitle: 'Pods at this place',
    viewFull: 'View full pod',
    close: 'Close',
    filterButton: 'Filter nearby pods',
    filter: {
      title: 'Nearby filters',
      radius: 'Distance',
      radiusValue: '{radius} km',
      count: 'Pods to show',
      countValue: '{count} pods',
      radiusRange: 'Pick a distance from {min} to {max} km',
      countRange: 'Pick from {min} to {max} pods',
      apply: 'Show pods',
      reset: 'Reset',
    },
    layer: {
      label: 'Map style',
      theme: 'Theme',
      light: 'Light',
      contrast: 'Contrast',
    },
  },
};
