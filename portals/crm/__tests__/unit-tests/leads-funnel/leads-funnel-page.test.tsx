import '../helpers/agGridEnv';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import LeadsFunnelPage from '@/pages/leads-funnel';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { emptyFunnel, funnelFixture, funnelMock, optionMocks } from './fixtures';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../helpers/pickerStub')).PickerStub,
}));

const ROUTE = { route: '/leads-funnel' };
const renderPage = (mocks: Parameters<typeof renderWithApollo>[1], route = ROUTE) => renderWithApollo(<LeadsFunnelPage />, [...optionMocks(), ...(mocks ?? [])], route);

beforeEach(() => {
  window.localStorage.clear();
});

describe('CRM Leads Funnel page', () => {
  it('draws every lead type folded into one funnel: totals, steps, conversion, bottleneck and the halves', async () => {
    renderPage([funnelMock({}, funnelFixture())]);

    expect(screen.getByRole('heading', { name: 'CRM Leads Funnel', level: 1 })).toBeInTheDocument();
    expect(await screen.findByTestId('funnel-chart')).toBeInTheDocument();

    expect(screen.getByTestId('funnel-tile-leads')).toHaveTextContent('120');
    expect(screen.getByTestId('funnel-tile-winRate')).toHaveTextContent('34%');
    expect(screen.getByTestId('funnel-tile-conversion')).toHaveTextContent('15%');
    expect(screen.getByTestId('funnel-tile-expectedWins')).toHaveTextContent('21.4');
    expect(screen.getByTestId('funnel-tile-avgDaysToWin')).toHaveTextContent('12 days');
    expect(screen.getByRole('button', { name: 'Won out of every lead that closed, won or lost.' })).toBeInTheDocument();

    const list = screen.getByRole('list', { name: 'Funnel of 4 stages' });
    const steps = within(list).getAllByRole('listitem');
    expect(steps).toHaveLength(4);
    expect(steps[0]).toHaveTextContent('New: 120 leads reached this stage, 30 are here now.');
    expect(screen.getByTestId('funnel-step-0-stale')).toHaveTextContent('4 stale');
    expect(screen.getByTestId('funnel-step-1-conversion')).toHaveTextContent('75% from the stage before');
    expect(screen.getByTestId('funnel-step-2-lost')).toHaveTextContent('7 lost here');
    expect(within(steps[2]).getByTestId('funnel-bottleneck')).toHaveTextContent('Bottleneck');
    expect(screen.getAllByTestId('funnel-bottleneck')).toHaveLength(1);
    expect(screen.getByTestId('funnel-phase-MARKETING-0')).toHaveTextContent('Marketing');
    expect(screen.getByTestId('funnel-phase-SALES-2')).toHaveTextContent('Sales');

    expect(screen.getByTestId('funnel-lost')).toHaveTextContent('Not interested');
    expect(screen.getByTestId('funnel-lost')).toHaveTextContent('35 leads');
    const byType = screen.getByTestId('funnel-by-type');
    expect(byType).toHaveTextContent('Host lead');
    expect(byType).toHaveTextContent('Not enough data');
    expect(screen.getByTestId('funnel-updated')).toHaveTextContent(/^Updated /);
    expect(screen.queryByTestId('funnel-truncated')).toBeNull();
    expect(screen.queryByTestId('funnel-unstaged')).toBeNull();
  });

  it('lists every stage in the stage-by-stage table with its numbers', async () => {
    renderPage([funnelMock({}, funnelFixture())]);
    const table = await screen.findByTestId('funnel-stage-table');
    expect(await within(table).findByText('Proposal')).toBeInTheDocument();
    expect(table).toHaveTextContent('44%');
    expect(table).toHaveTextContent('2.3');
    expect(table).toHaveTextContent('Marketing');
    expect(table).toHaveTextContent('60%');

    fireEvent.change(within(table).getByPlaceholderText(/^Search/), { target: { value: 'propo' } });
    await waitFor(() => expect(within(table).queryByText('Contacted')).toBeNull());
    expect(within(table).getByText('Proposal')).toBeInTheDocument();
  });

  it('asks for one lead type when its tab is picked, and leaves out the all-types summary', async () => {
    renderPage([funnelMock({}, funnelFixture()), funnelMock({ entity_type: 'HOST_LEAD' }, funnelFixture({ by_type: [] }))]);
    await screen.findByTestId('funnel-chart');

    fireEvent.click(screen.getByRole('tab', { name: 'Host lead' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/leads-funnel?selectedtab=HOST_LEAD');
    await waitFor(() => expect(screen.queryByTestId('funnel-by-type')).toBeNull());
    expect(await screen.findByTestId('funnel-chart')).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'All lead types',
      'Venue lead',
      'Host lead',
      'Ecomm lead',
      'Creator lead',
      'Community lead',
    ]);
  });

  it('sends the applied filters — dates as days, source, trimmed city and assignee — and clears them again', async () => {
    const filtered = { from: '2026-11-01', to: '2026-11-30', lead_source: 'Instagram', city: 'Pune', assigned_user_id: 'u-asha' };
    renderPage([funnelMock({}, funnelFixture(), 2), funnelMock(filtered, funnelFixture({ bottleneck: null }))]);
    await screen.findByTestId('funnel-chart');

    fireEvent.change(screen.getByLabelText('Created from'), { target: { value: '2026-11-01T00:00:00' } });
    fireEvent.change(screen.getByLabelText('Created to'), { target: { value: '2026-11-30T00:00:00' } });
    fireEvent.change(screen.getByTestId('funnel-filter-source'), { target: { value: 'Instagram' } });
    fireEvent.change(screen.getByTestId('funnel-filter-city'), { target: { value: '  Pune ' } });
    expect(screen.getByRole('combobox', { name: 'Assigned to' })).toHaveTextContent('Anyone');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Assigned to' }));
    // A teammate without a name is listed by email, and without either by id.
    const people = within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    expect(people).toEqual(['Anyone', 'Asha', 'ravi@duncit.com', 'u-unnamed']);
    fireEvent.click(screen.getByRole('option', { name: 'Asha' }));
    fireEvent.click(screen.getByTestId('funnel-filters-apply'));

    await waitFor(() => expect(screen.queryByTestId('funnel-bottleneck')).toBeNull());
    expect(screen.getByTestId('funnel-chart')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('funnel-filters-clear'));
    expect(await screen.findByTestId('funnel-bottleneck')).toBeInTheDocument();
  });

  it('says so when no lead matches, instead of drawing an empty funnel', async () => {
    renderPage([funnelMock({}, emptyFunnel())]);
    expect(await screen.findByTestId('funnel-empty')).toHaveTextContent('No leads match these filters yet.');
    expect(screen.queryByTestId('funnel-chart')).toBeNull();
  });

  it('says there are no lost leads, and gives no conversion where the stage before had nobody', async () => {
    const stages = funnelFixture().stages.map((s) => (s.name === 'Contacted' ? { ...s, conversion_from_previous: null } : s));
    renderPage([funnelMock({}, funnelFixture({ lost: [], stages }))]);
    await screen.findByTestId('funnel-chart');
    expect(screen.queryByTestId('funnel-lost')).toBeNull();
    expect(screen.getByText('No lost leads.')).toBeInTheDocument();
    expect(screen.getByTestId('funnel-step-1-conversion')).toHaveTextContent('Not enough data');
  });

  it('warns when the funnel is cut short or some statuses are no longer stages', async () => {
    const totals = { ...funnelFixture().totals, unstaged: 3 };
    renderPage([funnelMock({}, funnelFixture({ truncated: true, totals }))]);
    expect(await screen.findByTestId('funnel-truncated')).toHaveTextContent('only the newest leads of each type');
    expect(screen.getByTestId('funnel-unstaged')).toHaveTextContent('3 leads have a status that is no longer a stage');
  });

  it('shows the loading state first, then the server’s refusal with a retry that loads the funnel', async () => {
    renderPage([
      { request: funnelMock({}, funnelFixture()).request, result: { errors: [new GraphQLError('You cannot see these leads.')] } },
      funnelMock({}, funnelFixture()),
    ]);
    expect(screen.getByTestId('funnel-loading')).toHaveAttribute('aria-label', 'Loading the funnel');

    const alert = await screen.findByTestId('funnel-error');
    expect(alert).toHaveTextContent('The funnel could not be loaded.');
    expect(alert).toHaveTextContent('You cannot see these leads.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('funnel-chart')).toBeInTheDocument();
    expect(screen.queryByTestId('funnel-error')).toBeNull();
  });

  it('links to the stage settings and refreshes on demand', async () => {
    renderPage([funnelMock({}, funnelFixture(), 3)]);
    await screen.findByTestId('funnel-chart');

    fireEvent.click(screen.getByTestId('funnel-refresh'));
    await waitFor(() => expect(screen.getByTestId('funnel-refresh')).not.toBeDisabled());
    expect(screen.getByTestId('funnel-chart')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('funnel-settings-link'));
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/lead-stages');
  });
});
