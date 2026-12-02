import type { ClickstreamCopy } from './common/ClickstreamPage';

/** Each Clickstream & Behaviour page's heading, subtitle and note — written out literally for the localization gate. */
export const CLICKSTREAM_COPY = {
  overview: {
    title: 'analytics.clickstream.overview.title',
    subtitle: 'analytics.clickstream.overview.subtitle',
    note: 'analytics.clickstream.overview.note',
  },
  activity: {
    title: 'analytics.clickstream.activity.title',
    subtitle: 'analytics.clickstream.activity.subtitle',
    note: 'analytics.clickstream.activity.note',
  },
  heatmaps: {
    title: 'analytics.clickstream.heatmaps.title',
    subtitle: 'analytics.clickstream.heatmaps.subtitle',
    note: 'analytics.clickstream.heatmaps.note',
  },
  sessions: {
    title: 'analytics.clickstream.sessions.title',
    subtitle: 'analytics.clickstream.sessions.subtitle',
    note: 'analytics.clickstream.sessions.note',
  },
  intelligence: {
    title: 'analytics.clickstream.intelligence.title',
    subtitle: 'analytics.clickstream.intelligence.subtitle',
    note: 'analytics.clickstream.intelligence.note',
  },
  data: {
    title: 'analytics.clickstream.data.title',
    subtitle: 'analytics.clickstream.data.subtitle',
    note: 'analytics.clickstream.data.note',
  },
  configuration: {
    title: 'analytics.clickstream.configuration.title',
    subtitle: 'analytics.clickstream.configuration.subtitle',
    note: 'analytics.clickstream.configuration.note',
  },
  scheduler: {
    title: 'analytics.clickstream.scheduler.title',
    subtitle: 'analytics.clickstream.scheduler.subtitle',
    note: 'analytics.clickstream.scheduler.note',
  },
} satisfies Record<string, ClickstreamCopy>;

/** Where each page lives. */
export const CLICKSTREAM_PATHS = {
  overview: '/clickstream/overview',
  activity: '/clickstream/activity',
  heatmaps: '/clickstream/heatmaps',
  sessions: '/clickstream/sessions',
  intelligence: '/clickstream/intelligence',
  data: '/clickstream/data',
  configuration: '/clickstream/configuration',
  scheduler: '/clickstream/scheduler',
} as const;
