import type { NestedCatalogue } from '../catalogue';

/**
 * The Learning console's own namespace (learning.duncit.com): the staff
 * training videos of each console a person works in. The player's own words
 * (play, subtitles, speed, audio, the load failure and Try again) are mWeb's
 * `mweb.tutorials.*`, which the console ships beside this.
 */
export const LEARNING_BUNDLE: NestedCatalogue = {
  learning: {
    // A portal's name when the server sends none of its own.
    portals: {
      crm: 'CRM',
      finance: 'Finance',
      support: 'Support',
      marketing: 'Marketing',
      onboarding: 'Onboarding',
      admin: 'Admin',
      partners: 'Partners',
    },
    dashboard: {
      title: 'Learning',
      subtitle: 'Training videos for the consoles you work in.',
      portalsLabel: 'Your training by console',
      videoCount: 'Videos: {count}',
      loading: 'Loading your training',
      empty: 'There are no training videos for your consoles yet.',
      loadFailed: "We couldn't load your training.",
    },
    portal: {
      title: '{portal} training',
      subtitle: 'Pick a playlist, then watch in order: each video you finish is marked.',
      back: 'All training',
      searchLabel: 'Search videos',
      playlistsLabel: 'Playlists',
      allPlaylists: 'All videos',
      playlistLabel: 'Videos',
      progress: '{done} done, {remaining} left',
      nowPlaying: 'Now playing',
      loading: 'Loading videos',
      empty: 'There are no videos for this console yet.',
      emptySearch: 'No videos match "{search}".',
      showMore: 'Show more videos',
      chapters: 'Chapters',
    },
  },
};
