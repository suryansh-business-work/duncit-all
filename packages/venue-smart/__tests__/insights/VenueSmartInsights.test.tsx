import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { VenueSmartInsights } from '../../src/insights';
import { makeHost, mountFloor, sentAs, serverError, STAY_PENDING, VENUE, type ScriptedResult, type SentOperation } from '../common/floor';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { appSettings, currency, floorStats, footfall, NOW, sales, TextDateField } from './insightFixtures';

const { FOOTFALL, REPORTS, TABLES, TABLE_MONITORING } = VENUE_SMART_FLAGS;

const mount = ({ answers = {}, flags = [REPORTS, FOOTFALL, TABLES], sent = [] }: { answers?: Record<string, ScriptedAnswer>; flags?: VenueSmartFlagKey[]; sent?: SentOperation[] } = {}) => {
  const host = makeHost();
  mountFloor(<VenueSmartInsights venueId={VENUE} {...host} DateField={TextDateField} />, {
    flags,
    sent,
    answers: { PublicAppSettings: appSettings, FoodMenuCurrency: currency, VenueSmartSalesReport: sales(), VenueSmartFootfall: footfall(), VenueSmartFloorStats: floorStats(), ...answers },
  });
  return host;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Reports tool: switched on and off', () => {
  it('shows the calm notice while Reports is off, and asks for no figures', async () => {
    const sent: SentOperation[] = [];
    mount({ flags: [FOOTFALL, TABLES], sent });
    expect(await screen.findByTestId('venue-smart-insights-off')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueSmartFootfall')).toHaveLength(0);
    expect(sentAs(sent, 'VenueSmartSalesReport')).toHaveLength(0);
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mount({ answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-insights-loading')).toBeInTheDocument();
  });

  it('shows sales alone while neither counting nor tables are on, and asks for nothing else', async () => {
    const sent: SentOperation[] = [];
    mount({ flags: [REPORTS], sent });
    expect(await screen.findByTestId('sales-total')).toHaveTextContent('Sales₹4,500');
    expect(screen.getByTestId('report-download')).toBeInTheDocument();
    expect(screen.queryByTestId('footfall')).toBeNull();
    expect(sent.map((op) => op.name)).not.toContain('VenueSmartFootfall');
    expect(screen.queryByTestId('floor')).toBeNull();
    expect(sent.map((op) => op.name)).not.toContain('VenueSmartFloorStats');
  });

  it('shows the tables card alone while only table monitoring is on', async () => {
    mount({ flags: [REPORTS, TABLE_MONITORING] });
    expect(await screen.findByTestId('floor-in-use')).toHaveTextContent('3 of 10');
    expect(screen.queryByTestId('footfall')).toBeNull();
  });
});

describe('Reports tool: sales', () => {
  it('reads today by its day and compares it with yesterday', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    await waitFor(() => expect(screen.getByTestId('sales-total')).toHaveTextContent('Sales₹4,500'));
    expect(screen.getByTestId('sales-orders')).toHaveTextContent('Paid orders12');
    expect(screen.getByTestId('sales-average')).toHaveTextContent('₹375');
    expect(screen.getByTestId('sales-trend')).toHaveTextContent('Up 12% on yesterday');
    expect(sentAs(sent, 'VenueSmartSalesReport')).toEqual([{ venue_id: VENUE, from: '2026-12-17', to: '2026-12-17', tz: 'Asia/Kolkata' }]);
  });

  it('compares a longer period with the days before it', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartSalesReport: sales({ vs_previous_pct: -8 }) } });
    fireEvent.click(await screen.findByTestId('period-THIS_WEEK'));
    await waitFor(() => expect(sentAs(sent, 'VenueSmartSalesReport').at(-1)).toMatchObject({ from: '2026-12-14', to: '2026-12-17' }));
    expect(await screen.findByTestId('sales-trend')).toHaveTextContent('Down 8% on the days before');
  });

  it('shows a failed sales read with Try again, with no report to download until it reads', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Sales are down');
    mount({ answers: { VenueSmartSalesReport: () => answer } });
    const alert = await screen.findByTestId('sales-error');
    expect(alert).toHaveTextContent('Sales are down');
    await screen.findByTestId('footfall-in');
    await screen.findByTestId('floor-visits');
    expect(screen.queryByTestId('report-download')).toBeNull();
    answer = sales();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('report-download')).toBeInTheDocument();
  });
});

describe('Reports tool: the download', () => {
  /** Presses Download report and gives back the saved file: its name and its text. */
  const save = async () => {
    const made = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(this: HTMLAnchorElement) {
      names.push(this.download);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Download report' }));
    const blob = made.mock.calls[0]?.[0] as Blob;
    return { names, type: blob.type, text: await blob.text() };
  };

  it('saves the shown figures as a spreadsheet named by the day, asking the server nothing more', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    await waitFor(() => expect(screen.getByTestId('sales-total')).toHaveTextContent('₹4,500'));
    await screen.findByTestId('report-download');
    const asked = sent.length;
    const file = await save();
    expect(file.names).toEqual(['venue-report-2026-12-17.csv']);
    expect(file.type).toContain('text/csv');
    expect(file.text).toContain('Report for 17 Dec 2026');
    for (const words of ['₹4,500', 'UPI,₹', 'Came in,9', 'Visits,7']) expect(file.text.replaceAll('"', '')).toContain(words);
    // A way of paying nobody used is left out.
    expect(file.text).not.toContain('Card');
    expect(sent).toHaveLength(asked);
  });

  it('names a longer period by both days and leaves out what is switched off', async () => {
    mount({ flags: [REPORTS] });
    fireEvent.click(await screen.findByTestId('period-THIS_WEEK'));
    const file = await save();
    expect(file.names).toEqual(['venue-report-2026-12-14-2026-12-17.csv']);
    expect(file.text).toContain('Report for 14 Dec 2026 to 17 Dec 2026');
    expect(file.text).not.toContain('Came in');
    expect(file.text).not.toContain('Visits');
  });

  it.each([
    ['visitors', { VenueSmartFootfall: STAY_PENDING }, 'floor-visits'],
    ['tables', { VenueSmartFloorStats: STAY_PENDING }, 'footfall-in'],
  ])('waits for the %s before it can be saved', async (_what, answers, ready) => {
    mount({ answers });
    await screen.findByTestId(ready);
    await screen.findByTestId('sales-total');
    expect(screen.queryByTestId('report-download')).toBeNull();
  });
});

describe('Reports tool: the figures', () => {
  it('opens on today and reads both cards for the venue over that day in Indian time', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    expect(await screen.findByTestId('footfall-in')).toHaveTextContent('Came in9');
    expect(screen.getByTestId('footfall-out')).toHaveTextContent('Went out4');
    expect(screen.getByTestId('footfall-inside')).toHaveTextContent('Inside now5');
    expect(screen.getByTestId('footfall-peak')).toHaveTextContent(/^Busiest hour: .*11:00.*, 6 came in$/);
    expect(screen.getByTestId('period-TODAY')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('period-range')).toHaveTextContent('17 Dec 2026 – 17 Dec 2026');
    const window = { venue_id: VENUE, from: '2026-12-16T18:30:00.000Z', to: '2026-12-17T18:29:59.999Z' };
    expect(sentAs(sent, 'VenueSmartFootfall')).toEqual([{ ...window, tz: 'Asia/Kolkata' }]);
    expect(await screen.findByTestId('floor-visits')).toHaveTextContent('Visits7');
    expect(screen.getByTestId('floor-stay')).toHaveTextContent('Average stay42 min');
    expect(sentAs(sent, 'VenueSmartFloorStats')).toEqual([window]);
    // Owner reads never carry a device session.
    expect(JSON.stringify(sent)).not.toMatch(/deviceSession/);
  });

  it('draws one bar per hour from the first busy hour to the last, quiet hours included', async () => {
    mount();
    const chart = await screen.findByRole('list', { name: 'People coming in, by hour of the day' });
    const bars = within(chart).getAllByRole('listitem');
    expect(bars.map((bar) => bar.getAttribute('aria-label'))).toEqual(['9:00, 3 came in', '10:00, 0 came in', '11:00, 6 came in']);
  });

  it('says no one came, draws no bars, and warns of each camera gap', async () => {
    mount({
      answers: {
        VenueSmartFootfall: footfall({
          total_in: 0,
          total_out: 0,
          inside_now: 0,
          hourly: [],
          peak_hour: null,
          gaps: [{ from: '2026-12-17T04:30:00.000Z', to: '2026-12-17T05:30:00.000Z' }],
        }),
      },
    });
    expect(await screen.findByTestId('footfall-peak')).toHaveTextContent('No visitors counted in this period.');
    expect(screen.queryByTestId('footfall-chart')).toBeNull();
    expect(screen.getByTestId('footfall-gaps')).toHaveTextContent(/^Counts may be short between .*10:00.* and .*11:00.*\. The camera was offline\.$/);
  });

  it('says no stays have ended yet when there is no average', async () => {
    mount({ answers: { VenueSmartFloorStats: floorStats({ average_stay_minutes: null, visits: 0 }) } });
    expect(await screen.findByTestId('floor-stay')).toHaveTextContent('Average stayNone yet');
    expect(screen.getByTestId('floor-visits')).toHaveTextContent('Visits0');
  });

  it('shows a failed visitor read with Try again, and the switched-off notice for FEATURE_DISABLED', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Counts are down');
    mount({ answers: { VenueSmartFootfall: () => answer } });
    const alert = await screen.findByTestId('footfall-error');
    expect(alert).toHaveTextContent('Counts are down');
    answer = serverError('FEATURE_DISABLED', 'off');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('footfall-off')).toBeInTheDocument();
  });

  it('shows a failed tables read with Try again, and the figures once it reads', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Tables are down');
    mount({ answers: { VenueSmartFloorStats: () => answer } });
    const alert = await screen.findByTestId('floor-error');
    expect(alert).toHaveTextContent('Tables are down');
    answer = floorStats();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('floor-in-use')).toHaveTextContent('3 of 10');
  });

  it('waits on a spinner in each card while its figures are coming', async () => {
    mount({ answers: { VenueSmartFootfall: STAY_PENDING, VenueSmartFloorStats: STAY_PENDING } });
    expect(await screen.findByTestId('footfall-loading')).toBeInTheDocument();
    expect(screen.getByTestId('floor-loading')).toBeInTheDocument();
  });
});

describe('Reports tool: the period', () => {
  it('reads this week from Monday when This week is picked', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    fireEvent.click(await screen.findByTestId('period-THIS_WEEK'));
    expect(screen.getByTestId('period-THIS_WEEK')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('period-TODAY')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('period-range')).toHaveTextContent('14 Dec 2026 – 17 Dec 2026');
    await waitFor(() => expect(sentAs(sent, 'VenueSmartFootfall').at(-1)).toMatchObject({ from: '2026-12-13T18:30:00.000Z' }));
    expect(screen.queryByTestId('period-change')).toBeNull();
  });

  it('asks for two days for Custom, starting from the days showing, and reads them once applied', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    fireEvent.click(await screen.findByTestId('period-CUSTOM'));
    const dialog = screen.getByTestId('period-custom');
    expect(within(dialog).getByText('Pick your dates')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('From')).toHaveValue('2026-12-17');
    fireEvent.change(within(dialog).getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-12-10' } });
    fireEvent.click(within(dialog).getByTestId('period-custom-apply'));
    await waitFor(() => expect(screen.queryByTestId('period-custom')).toBeNull());
    expect(screen.getByTestId('period-CUSTOM')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('period-range')).toHaveTextContent('01 Dec 2026 – 10 Dec 2026');
    await waitFor(() => expect(sentAs(sent, 'VenueSmartFootfall').at(-1)).toMatchObject({ from: '2026-11-30T18:30:00.000Z', to: '2026-12-10T18:29:59.999Z' }));

    // Change dates opens on the custom days already picked.
    fireEvent.click(screen.getByTestId('period-change'));
    expect(within(screen.getByTestId('period-custom')).getByLabelText('To')).toHaveValue('2026-12-10');
  });

  it('refuses days the wrong way round and days in the future, and keeps the old period', async () => {
    mount();
    fireEvent.click(await screen.findByTestId('period-CUSTOM'));
    const dialog = screen.getByTestId('period-custom');
    fireEvent.change(within(dialog).getByLabelText('From'), { target: { value: '2026-12-10' } });
    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-12-01' } });
    fireEvent.click(within(dialog).getByTestId('period-custom-apply'));
    expect(await within(dialog).findByText('The end date must be on or after the start date')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-12-20' } });
    fireEvent.click(within(dialog).getByTestId('period-custom-apply'));
    expect(await within(dialog).findByText('A statement cannot include future dates')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('period-custom-cancel'));
    await waitFor(() => expect(screen.queryByTestId('period-custom')).toBeNull());
    expect(screen.getByTestId('period-TODAY')).toHaveAttribute('aria-pressed', 'true');
  });

  it('refuses a period longer than three months before asking the server', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    fireEvent.click(await screen.findByTestId('period-CUSTOM'));
    const dialog = screen.getByTestId('period-custom');
    fireEvent.change(within(dialog).getByLabelText('From'), { target: { value: '2026-06-01' } });
    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-12-01' } });
    fireEvent.click(within(dialog).getByTestId('period-custom-apply'));
    expect(await screen.findByTestId('insights-too-long')).toHaveTextContent('Reports cover up to 3 months at a time. Pick a shorter period.');
    expect(screen.queryByTestId('footfall')).toBeNull();
    expect(screen.queryByTestId('floor')).toBeNull();
    expect(screen.queryByTestId('sales')).toBeNull();
    expect(screen.queryByTestId('report-download')).toBeNull();
    expect(sent.some((op) => op.name === 'VenueSmartFootfall' && op.variables.from === '2026-05-31T18:30:00.000Z')).toBe(false);
  });
});
