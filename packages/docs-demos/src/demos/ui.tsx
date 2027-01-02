import { Paper } from '@mui/material';
import { createTheme } from '@mui/material/styles';
import {
  ErrorFallback,
  InfoRow,
  IntegrationLogo,
  PlatformIcons,
  PodSeatsCell,
  ScrollRail,
  categoryAxis,
  chartSeriesColor,
  chartTooltip,
  lineTrendDataset,
  lineTrendOptions,
  valueAxis,
} from '@duncit/ui';
import { formatMoney } from '@duncit/utils';
import { defineDemo, defineDemos } from '../types';
// Each rendered demo's component and mock shape live beside this file.
import { SeeMoreFoldDemo, StatCardsDemo, type FoldMock, type TilesMock } from './ui/StatCardsDemo';
import { payoutRowDemo } from './ui/PayoutRowDemo';
import { walletLedgerDemo } from './ui/WalletLedgerDemo';
import { RowsAndChipsDemo, type RowsMock } from './ui/RowsAndChipsDemo';
import { SpotsDemo, type SpotsMock } from './ui/SpotsDemo';
import { cartControlDemo } from './ui/CartControlDemo';
import { smartIncentiveDemo } from './ui/SmartIncentiveDemo';
import { LoaderDemo, type LoaderMock } from './ui/LoaderDemo';
import { MuiIconPickerDemo, type MuiIconPickerMock } from './ui/MuiIconPickerDemo';
import { CHRISTMAS_MOCK, OccasionDemo, type OccasionMock } from './ui/OccasionDemo';
import { guideKitDemo } from './ui/GuideKitDemo';
import { brandSocialDemo } from './ui/BrandSocialDemo';
import { floatingBarDemo } from './ui/FloatingBarDemo';
import { actionsMenuDemo } from './ui/ActionsMenuDemo';
import { DictationDemo, type DictationMock } from './ui/DictationDemo';

interface ErrorFallbackMock {
  reference: string;
  full_screen: boolean;
  report_fails: boolean;
}

interface ChartFrameMock {
  mode: 'light' | 'dark';
  host_payouts: number;
  max_ticks: number;
}

interface SeatsMock {
  seats_taken: number;
  bookings: number;
  no_of_spots: number;
}

interface IntegrationLogoMock {
  size: number;
}

interface PlatformIconsMock {
  platforms: string[];
}

interface RailMock {
  pods: { pod_id: string; title: string; price: number }[];
}

export default defineDemos('ui', [
  defineDemo<TilesMock>({
    id: 'stat-cards',
    title: 'StatCard — the three layouts a dashboard uses',
    note: 'One tile per layout, with the numbers a real dashboard shows. Edit the mock to see the percent ring move.',
    mock: { disk_used_gb: 205, disk_total_gb: 250, pods_completed: 1284, host_payouts: 482150 },
    render: (mock) => <StatCardsDemo mock={mock} />,
  }),

  defineDemo<FoldMock>({
    id: 'see-more-fold',
    title: 'SeeMoreFold — four key tiles, the rest under "See more"',
    note: 'The venue, host and club dashboards lead with four figures and fold the rest. Move a tile from more_tiles to key_tiles to see it leave the fold; the toggle says whether it is open to a screen reader too.',
    mock: {
      key_tiles: [
        { label: 'Potential earning', value: '₹86,500' },
        { label: 'Booked earning', value: '₹31,200' },
        { label: 'Upcoming slots', value: '18' },
        { label: 'Pending requests', value: '3' },
      ],
      more_tiles: [
        { label: 'Booked slots', value: '7' },
        { label: 'Total capacity', value: '140' },
      ],
    },
    render: (mock) => <SeeMoreFoldDemo mock={mock} />,
  }),

  payoutRowDemo,

  walletLedgerDemo,

  defineDemo<RowsMock>({
    id: 'rows-and-chips',
    title: 'PageHeader, InfoRow, StatusChip and ChipList',
    note:
      'StatusChip resolves its colour from a shared status map, so PENDING is the same amber in Finance as it is in Admin. Empty the perks list and ChipList draws the dash instead — that is the row an Auto Pod summary shows for anything not written yet.',
    mock: {
      pod_id: 'DUN-POD-4821',
      venue: 'Play Arena, HSR Layout',
      spots: '7 of 8 taken',
      total: 3150,
      perks: ['Water', 'Parking', 'Rackets provided'],
      statuses: ['ACTIVE', 'PENDING', 'CANCELLED', 'COMPLETED', 'REFUNDED'],
    },
    render: (mock) => <RowsAndChipsDemo mock={mock} />,
  }),

  defineDemo<SpotsMock>({
    id: 'spots-stepper',
    title: 'SpotsStepper — sizing a pod, at creation and after it is live',
    note:
      'Drop venue_capacity to the floor and the slider becomes a plain stepper — there is nothing left to choose. Raise seats_taken past no_of_spots and the thumb cannot go back below the seats already sold.',
    mock: { no_of_spots: 12, min_pax: 4, venue_capacity: 30, seats_taken: 9 },
    render: (mock) => <SpotsDemo mock={mock} />,
  }),

  cartControlDemo,

  smartIncentiveDemo,

  defineDemo<SeatsMock>({
    id: 'pod-seats-cell',
    title: 'PodSeatsCell — a pod sold out by three people who bought 1, 7 and 2 seats',
    note:
      'Set seats_taken to 3 (what pod_attendees.length used to report) and the hint flips to "one seat each" — that is exactly the reading that made a full pod look empty in every pods table. Drop no_of_spots to 0 and the "/ N" disappears: 0 spots means uncapped, not full.',
    mock: { seats_taken: 10, bookings: 3, no_of_spots: 10 },
    render: (mock) => (
      <PodSeatsCell seats={mock.seats_taken} bookings={mock.bookings} total={mock.no_of_spots} />
    ),
  }),

  defineDemo<IntegrationLogoMock>({
    id: 'integration-logo',
    title: 'IntegrationLogo — the Razorpay and ShipRocket tiles on a brand Integration step',
    note:
      'Both tiles are monochrome and take the theme text colour, so they sit right in light and dark. Change size to see the glyph scale with the tile.',
    mock: { size: 40 },
    render: (mock) => (
      <Paper sx={{ p: 2, display: 'flex', gap: 2 }}>
        <IntegrationLogo vendor="RAZORPAY" label="Razorpay" size={mock.size} />
        <IntegrationLogo vendor="SHIPROCKET" label="ShipRocket" size={mock.size} />
      </Paper>
    ),
  }),

  defineDemo<PlatformIconsMock>({
    id: 'platform-icons',
    title: 'PlatformIcons — where an account uses Duncit from',
    note:
      'Top row: the "used" variant a table cell shows, only the platforms used. Bottom row: the "all" variant on User Details, every platform with the unused ones dimmed. Empty the list to see "None recorded yet".',
    mock: { platforms: ['ANDROID', 'WEB'] },
    render: (mock) => (
      <Paper sx={{ p: 2, display: 'grid', gap: 2 }}>
        <PlatformIcons platforms={mock.platforms} testId="demo-platforms-used" />
        <PlatformIcons platforms={mock.platforms} variant="all" testId="demo-platforms-all" />
      </Paper>
    ),
  }),

  actionsMenuDemo,

  defineDemo<RailMock>({
    id: 'scroll-rail',
    title: 'ScrollRail — a club page "Previous" rail with left/right arrows',
    note: 'The arrows appear only when the row overflows, and each one fades at its own edge. Delete pods from the mock until they all fit and both arrows disappear.',
    mock: {
      pods: [
        { pod_id: 'DUN-POD-4821', title: 'Sunday Pickleball, HSR Layout', price: 199 },
        { pod_id: 'DUN-POD-4790', title: 'Board Game Night', price: 249 },
        { pod_id: 'DUN-POD-4756', title: 'The Duncit House Party', price: 500 },
        { pod_id: 'DUN-POD-4702', title: 'Sunrise Trek, Nandi Hills', price: 350 },
        { pod_id: 'DUN-POD-4688', title: 'Pottery Workshop', price: 799 },
      ],
    },
    render: (mock) => (
      <ScrollRail testId="demo-scroll-rail" gap={1.5}>
        {mock.pods.map((pod) => (
          <Paper key={pod.pod_id} variant="outlined" sx={{ width: 180, p: 1.5, borderRadius: 2 }}>
            <InfoRow label={pod.pod_id} value={pod.title} />
            <InfoRow variant="split" label="Price" value={formatMoney(pod.price)} />
          </Paper>
        ))}
      </ScrollRail>
    ),
  }),

  defineDemo<MuiIconPickerMock>({
    id: 'mui-icon-picker',
    title: 'MuiIconPicker — a category icon picked from the whole MUI list',
    note:
      'Click the field: the list opens with a preview of every icon. Type "soccer" or "music note" and it narrows, exact name first. Pick one and the hint names it with the glyph in front; paste an emoji and that is kept as typed. Change icon in the mock to start from another value.',
    mock: { icon: 'SportsSoccer', label: 'Icon', hint: 'Pick a Material icon, or paste an emoji.' },
    render: (mock) => <MuiIconPickerDemo mock={mock} />,
  }),

  defineDemo<OccasionMock>({
    id: 'occasion-effects',
    title: 'OccasionEffects — a festive look from Marketing → Occasions',
    note:
      'Christmas as it ships: layered snow with depth, Santa crossing with a sparkle trail, fairy lights and a frosty glow. Swap the flyer artwork for WITCH_BROOM, the garland for SPIDER_WEB or MARIGOLD, switch fireworks on, or set still to freeze one frame.',
    mock: CHRISTMAS_MOCK,
    render: (mock) => <OccasionDemo mock={mock} />,
  }),

  defineDemo<ChartFrameMock>({
    id: 'chart-frame',
    title: 'chartTooltip, valueAxis, categoryAxis, lineTrend* — the frame every console chart shares',
    note:
      'Switch mode to dark and every colour follows the theme. host_payouts runs through the value axis tick formatter exactly as a ₹ axis prints it; max_ticks is how many day labels the category axis keeps before thinning. loneLine is how a single trend line is drawn, filled in the first series colour; legendForSeveral is whether a legend appears once lines can cross.',
    mock: { mode: 'light', host_payouts: 482150, max_ticks: 10 },
    compute: (mock) => {
      const theme = createTheme({ palette: { mode: mock.mode } });
      return {
        tooltip: chartTooltip(theme),
        valueTick: valueAxis(theme, formatMoney).ticks.callback(mock.host_payouts),
        categoryAxis: categoryAxis(theme, mock.max_ticks),
        firstSeriesColor: chartSeriesColor(theme, 0),
        loneLine: lineTrendDataset(theme, 0, true),
        legendForSeveral: lineTrendOptions(theme, false).plugins.legend.display,
      };
    },
  }),

  defineDemo<LoaderMock>({
    id: 'loader',
    title: 'Loader — the four shapes a wait actually takes',
    note:
      'Press Refresh venues. The overlay keeps the rows readable underneath, which is what makes a refetch feel like a refresh rather than a reload — swap `variant` to block and watch the same wait blank the panel instead. `serverMs` is the round trip; under about 180ms the top bar never appears at all, because a bar that flashes reads as a glitch rather than as progress. In a real app the same bar is `RequestProgressBar`, driven by `trackingFetch` on the Apollo HttpLink — the portals mount it through the shell, the pet store mounts it itself.',
    mock: { variant: 'overlay', serverMs: 1400, rows: ['Play Arena, HSR Layout', 'Smashtress, Raj Nagar Extension', 'The Turf Club, Indiranagar'] },
    render: (mock) => <LoaderDemo mock={mock} />,
  }),
  defineDemo<ErrorFallbackMock>({
    id: 'error-fallback',
    title: 'ErrorFallback — what DuncitErrorBoundary shows in place of a crashed page',
    note:
      'The boundary renders exactly this when what it wraps throws. Retry re-renders the page (a root boundary reloads the app); Report an Issue writes a REPORTED row the Tech portal lists under Error Boundaries and, for a signed-in mWeb member, files a support feedback ticket. Set report_fails to true to see the failed-send message; reference is the crash id a person can quote to support. Flip full_screen for the app-level variant.',
    mock: { reference: 'mg3k2x9a-1', full_screen: false, report_fails: false },
    render: (mock) => (
      <ErrorFallback
        reference={mock.reference}
        fullScreen={mock.full_screen}
        onRetry={() => undefined}
        onReport={() => (mock.report_fails ? Promise.reject(new Error('offline')) : Promise.resolve())}
      />
    ),
  }),
  defineDemo<DictationMock>({
    id: 'dictation',
    title: 'DictationMicButton + DictationBar — words as you speak, Live or Live + accuracy check',
    note:
      'Press the up arrow beside the mic to pick the mode; the choice is remembered on the device (useDictationMode). Live takes the words the browser or phone writes while you speak. Live + accuracy check also reads the recording on the server (self-hosted Whisper) on stop, and its words replace the live ones. Set live_supported to false for Firefox, where the words come from the server on stop; set reading to true to see the bar while the server reads, the live words still in sight.',
    mock: { mode: 'LIVE', live_supported: true, heard: 'aaj shaam ke pickleball pods dikhao', reading: false },
    render: (mock) => <DictationDemo mock={mock} />,
  }),
  guideKitDemo,
  brandSocialDemo,
  floatingBarDemo,
]);
