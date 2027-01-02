import {
  BrandAnalyticsReport,
  SecurityLocationMap,
  PORTAL_PAGES,
  deriveSearchItems,
  formatGmtOffset,
  matchPages,
  trendBarPercents,
  trendPeak,
  withSeconds,
  zoneChoices,
  type BrandAnalytics,
} from '@duncit/shell';
import { defineDemo, defineDemos } from '../types';
import { askBotPanelDemo } from './shell/AskBotPanelDemo';
import { darkPatternAuditDemo } from './shell/DarkPatternAuditDemo';
import { floatingWindowDemo } from './shell/FloatingWindowDemo';
import { modelNoticeDemo } from './shell/ModelNoticeDemo';
import { learningAskDemo } from './shell/LearningAskDemo';
import { learningCommentsDemo } from './shell/LearningCommentsDemo';
import { learningPlayerDemo } from './shell/LearningPlayerDemo';
import { SCROLL_UP_HISTORY_MOCK, ScrollUpHistoryDemo, type ScrollUpHistoryMock } from './shell/ScrollUpHistoryDemo';
import { screenControlsDemo } from './shell/ScreenControlsDemo';

interface NavMock {
  /** A portal's sidebar, exactly as it is declared in its app-config. */
  nav: {
    label: string;
    to?: string;
    children?: { label: string; to?: string; children?: { label: string; to: string }[] }[];
  }[];
  query: string;
}

interface SecurityMapMock {
  /** A position as the browser's location API reports it. */
  latitude: number;
  longitude: number;
  /** The radius, in metres, the browser says the fix could be off by; null when unknown. */
  accuracyMeters: number | null;
}

interface ClockMock {
  /** The admin's `time_format`, exactly as Admin > Settings stores it. */
  timeFormat: string;
  alsoTry: string[];
  zoneSearch: string;
}

export default defineDemos('shell', [
  defineDemo<NavMock>({
    id: 'search',
    title: 'The header search is the sidebar, flattened — every level, every console',
    note:
      "Nothing declares a search index. Add a page to nav and it is findable at any depth, here and from every other console (their menus are a generated list). Records, such as a CRM lead, are found by the server through each console's own list, as the signed-in person.",
    mock: {
      query: 'log',
      nav: [
        { label: 'Dashboard', to: '/' },
        {
          label: 'Telemetry',
          children: [
            { label: 'Dashboard', to: '/telemetry' },
            { label: 'Logs', to: '/telemetry/logs' },
            { label: 'Log settings', to: '/telemetry/logs-settings' },
            { label: 'Retention', children: [{ label: 'Log retention rules', to: '/telemetry/retention/rules' }] },
          ],
        },
        {
          label: 'Emails',
          children: [
            { label: 'Templates', to: '/emails/templates' },
            { label: 'Logs', to: '/emails/logs' },
          ],
        },
        { label: 'Package Documentation', to: '/packages-docs' },
      ],
    },
    compute: (mock) => {
      const items = deriveSearchItems(mock.nav);
      const term = mock.query.trim().toLowerCase();
      return {
        'Pages the search knows': items.length,
        'Every entry': items.map((item) =>
          item.section ? `${item.section} › ${item.label} (${item.to})` : `${item.label} (${item.to})`
        ),
        [`Matches for "${mock.query}"`]: items
          .filter((item) => item.label.toLowerCase().includes(term))
          .map((item) => `${item.section ?? ''} ${item.label}`.trim()),
        [`Best matches for "${mock.query}" (deep, ranked)`]: matchPages(
          items.map((item) => ({ ...item, path: item.to })),
          mock.query,
          5
        ).map((item) => (item.section ? `${item.section} › ${item.label}` : item.label)),
        'Pages of every other console the search can offer': PORTAL_PAGES.length,
        'A parent with no `to`':
          'contributes its children and nothing of its own — a section header is not a page.',
      };
    },
  }),
  defineDemo<ClockMock>({
    id: 'taskbar-clock',
    title: 'The taskbar clock reads the admin pattern, seconds and all',
    note:
      'Seconds go where the MINUTES are, not on the end — appending to a 12-hour pattern gives "07:04 PM:22". Change timeFormat below and watch both forms move together. The zone rows below are what the tray lists: offset first, then the id, then whatever this machine calls the zone.',
    mock: {
      timeFormat: 'hh:mm a',
      alsoTry: ['HH:mm', 'HH:mm:ss', 'h a'],
      zoneSearch: 'Kolkata',
    },
    compute: (mock) => {
      const zones = zoneChoices();
      const term = mock.zoneSearch.trim().toLowerCase();
      return {
        'The admin pattern': mock.timeFormat,
        'Counting seconds': withSeconds(mock.timeFormat),
        'Every other pattern': mock.alsoTry.map((pattern) => `${pattern} → ${withSeconds(pattern)}`),
        'Zones this browser knows': zones.length,
        'Earliest and latest offset': `${formatGmtOffset(zones[0]?.offset ?? 0)} → ${formatGmtOffset(
          zones[zones.length - 1]?.offset ?? 0
        )}`,
        [`Zones matching "${mock.zoneSearch}"`]: zones
          .filter((zone) => zone.value.toLowerCase().includes(term))
          .map((zone) => `(${zone.gmt}) ${zone.value} · ${zone.name}`),
        'Why a fraction, not a pixel':
          'the Agent tab stores how far DOWN its edge it sits (0 to 1), so a tab placed on a 4K monitor is still reachable on a laptop. On a phone there is no tab: the taskbar (or the compact header menu) offers the Agent.',
      };
    },
  }),
  defineDemo<BrandAnalytics>({
    id: 'brand-analytics',
    title: "A brand's sales, exactly as brandAnalytics answers",
    note:
      'The body BrandAnalyticsPanel shows under its 7 / 30 / 90-day selector. Set orders to 0 for the empty-window line, or empty top_products to see the table give way. BrandLogsPanel reads a live table query, so it has no sandbox here.',
    mock: {
      days: 7,
      since: '2026-09-28T00:00:00.000Z',
      orders: 46,
      units_sold: 71,
      gross_revenue: 58450,
      net_earnings: 49682,
      average_order_value: 1271,
      product_views: 3120,
      product_clicks: 488,
      total_products: 12,
      live_products: 9,
      trend: [
        { date: '2026-09-28', orders: 4, gross_revenue: 5100 },
        { date: '2026-09-29', orders: 7, gross_revenue: 8800 },
        { date: '2026-09-30', orders: 5, gross_revenue: 6350 },
        { date: '2026-10-01', orders: 9, gross_revenue: 11400 },
        { date: '2026-10-02', orders: 6, gross_revenue: 7600 },
        { date: '2026-10-03', orders: 11, gross_revenue: 13900 },
        { date: '2026-10-04', orders: 4, gross_revenue: 5300 },
      ],
      top_products: [
        {
          product_id: '66f1a0c2e4b0a1d2c3e4f501',
          name: 'Chicken Jerky Treats',
          units_sold: 24,
          gross_revenue: 21600,
          net_earnings: 18360,
        },
        {
          product_id: '66f1a0c2e4b0a1d2c3e4f502',
          name: 'Rope Tug Toy',
          units_sold: 18,
          gross_revenue: 8100,
          net_earnings: 6885,
        },
        {
          product_id: '66f1a0c2e4b0a1d2c3e4f503',
          name: 'Orthopedic Pet Bed',
          units_sold: 6,
          gross_revenue: 17400,
          net_earnings: 14790,
        },
      ],
    },
    render: (mock) => <BrandAnalyticsReport analytics={mock} />,
    compute: (mock) => ({
      'Busiest day (orders)': trendPeak(mock.trend),
      'Bar heights (% of the busiest day)': trendBarPercents(mock.trend),
    }),
  }),
  defineDemo<SecurityMapMock>({
    id: 'security-location-map',
    title: 'The map on the Security Verification screen pins a position and writes the accuracy beside it',
    note:
      'SecurityLocationMap, as the screen and the Tech portal\'s Login verifications detail view both render it. Drag the map to look around; change accuracyMeters to see the zoom follow it (50 m or better zooms right in, 5 km or worse zooms out), or set it to null for a position with no accuracy known.',
    mock: { latitude: 12.9716, longitude: 77.5946, accuracyMeters: 18.5 },
    render: (mock) => (
      <SecurityLocationMap
        latitude={mock.latitude}
        longitude={mock.longitude}
        accuracyMeters={mock.accuracyMeters}
        title="Map of your current location"
      />
    ),
  }),
  defineDemo<ScrollUpHistoryMock>({
    id: 'scroll-up-history',
    title: 'A chat thread opens on its newest page and loads older lines as you read up',
    note:
      'useScrollUpHistory — what staff chat and the support console share. Scroll to the top: the page before the oldest line is fetched, put in front, and the line you were reading stays where it was. Set totalLines below pageSize and the whole conversation fits on the first page.',
    mock: SCROLL_UP_HISTORY_MOCK,
    render: (mock) => <ScrollUpHistoryDemo {...mock} />,
  }),
  askBotPanelDemo,
  darkPatternAuditDemo,
  floatingWindowDemo,
  modelNoticeDemo,
  learningPlayerDemo,
  learningAskDemo,
  learningCommentsDemo,
  screenControlsDemo,
]);
