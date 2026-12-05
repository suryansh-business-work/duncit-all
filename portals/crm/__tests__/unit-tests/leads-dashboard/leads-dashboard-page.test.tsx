import '../helpers/agGridEnv';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import LeadsDashboardPage from '@/pages/leads-dashboard';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { optionMocks } from '../leads-funnel/fixtures';
import { dashboardFixture, dashboardMock, emptyDashboard } from './fixtures';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../helpers/pickerStub')).PickerStub,
}));

vi.mock('react-chartjs-2', () => {
  const stub = (kind: string) => (props: { 'aria-label'?: string; data: { labels: string[]; datasets: Array<{ label?: string; data: number[] }> } }) => (
    <canvas role="img" aria-label={props['aria-label']} data-chart={kind} data-labels={props.data.labels.join('|')} data-series={props.data.datasets.map((set) => `${set.label}:${set.data.join(',')}`).join('|')} />
  );
  return { Chart: stub('mixed'), Doughnut: stub('doughnut') };
});

vi.mock('@duncit/dashboard', () => ({
  DuncitDashboard: ({ dashboardId, widgets }: { dashboardId: string; widgets: Array<{ id: string; title?: string; content: ReactNode }> }) => (
    <div data-testid="dashboard" data-id={dashboardId}>
      {widgets.map((widget) => (
        <section key={widget.id} data-testid={`widget-${widget.id}`} aria-label={widget.title ?? widget.id}>
          {widget.content}
        </section>
      ))}
    </div>
  ),
}));

/** The same option lists as the funnel's, with the CRM's priorities so the priority filter shows. */
const options = (): MockedResponse[] =>
  optionMocks().map((mock, index) => {
    if (index > 0) return mock;
    const data = (mock.result as { data: { crmLeadConfig: Record<string, unknown> } }).data;
    return { ...mock, result: { data: { crmLeadConfig: { ...data.crmLeadConfig, priorities: ['High', 'Medium', 'Low'] } } } };
  });

const renderPage = (mocks: MockedResponse[], route = '/leads-dashboard') => renderWithApollo(<LeadsDashboardPage />, [...options(), ...mocks], { route });

beforeEach(() => {
  globalThis.localStorage.clear();
});

describe('CRM Leads Dashboard page', () => {
  it('draws every widget of the shared layout with the server counts', async () => {
    renderPage([dashboardMock({}, dashboardFixture())]);

    expect(screen.getByRole('heading', { name: 'Leads Dashboard', level: 1 })).toBeInTheDocument();
    expect(await screen.findByTestId('dashboard')).toHaveAttribute('data-id', 'crm.leads');
    expect(screen.getAllByRole('region').map((section) => section.getAttribute('data-testid'))).toEqual(
      expect.arrayContaining(['widget-tiles', 'widget-trend', 'widget-owners', 'widget-whatsapp'])
    );

    expect(screen.getByTestId('dash-tile-grandTotal')).toHaveTextContent('46');
    expect(screen.getByTestId('dash-tile-crmTotal')).toHaveTextContent('40');
    expect(screen.getByTestId('dash-tile-whatsapp')).toHaveTextContent('6');
    expect(screen.getByTestId('dash-tile-conversion')).toHaveTextContent('20%');
    expect(screen.getByRole('button', { name: 'Every lead type plus the WhatsApp leads, added together.' })).toBeInTheDocument();

    expect(screen.getByTestId('dash-trend-bucket')).toHaveTextContent('A bar per week, from Monday');
    const trend = within(screen.getByTestId('widget-trend')).getByRole('img', { name: 'Leads added over time, 2 rows' });
    expect(trend).toHaveAttribute('data-series', 'Venue leads:10,15|Host leads:8,7|Won since:3,5');
    const byType = within(screen.getByTestId('widget-by-type')).getByRole('img');
    expect(byType).toHaveAttribute('data-labels', 'Venue leads|Host leads|WhatsApp leads');
    expect(within(screen.getByTestId('widget-quality')).getByRole('img')).toHaveAttribute('data-labels', '80–100|0–19|Not scored');
    expect(within(screen.getByTestId('widget-priorities')).getByRole('img')).toHaveAttribute('data-labels', 'High|Medium|Not set');

    expect(screen.getByTestId('dash-stages-New')).toHaveTextContent('20');
    expect(screen.getByTestId('dash-sources-__other')).toHaveTextContent('Others');
    expect(screen.getByTestId('dash-cities-Pune')).toHaveTextContent('30');
    expect(screen.getByTestId('dash-follow-ups-TODAY')).toHaveTextContent('Due today');
    expect(screen.getByTestId('dash-ages-D8_30')).toHaveTextContent('8–30 days');
    expect(screen.getByTestId('dash-contact-phone')).toHaveTextContent('30 of 40 (75%)');
    expect(screen.getByTestId('dash-whatsapp-replied')).toHaveTextContent('2 have replied');
    expect(screen.getByTestId('dash-whatsapp-NOT_INTERESTED')).toHaveTextContent('Not interested');
    expect(screen.getByTestId('dash-updated')).toHaveTextContent(/^Updated /);

    expect(await within(screen.getByTestId('widget-owners')).findByText('Asha Rao')).toBeInTheDocument();
    const types = screen.getByTestId('widget-types-table');
    expect(await within(types).findByText('Venue leads')).toBeInTheDocument();
    fireEvent.change(within(types).getByPlaceholderText(/^Search/), { target: { value: 'host' } });
    await waitFor(() => expect(within(types).queryByText('Venue leads')).toBeNull());
    expect(within(types).getByText('Host leads')).toBeInTheDocument();

    const owners = screen.getByTestId('widget-owners');
    fireEvent.change(within(owners).getByPlaceholderText(/^Search/), { target: { value: 'nobody' } });
    await waitFor(() => expect(within(owners).queryByText('Asha Rao')).toBeNull());
  });

  it('asks for one lead type with the priority picked, and explains why WhatsApp leads are left out', async () => {
    const hosts = dashboardFixture({ entity_type: 'HOST_LEAD', grand_total: 15, whatsapp: null, trend: [] });
    renderPage([dashboardMock({}, dashboardFixture()), dashboardMock({ entity_type: 'HOST_LEAD' }, hosts), dashboardMock({ entity_type: 'HOST_LEAD', priority: 'High' }, hosts)]);
    await screen.findByTestId('dashboard');

    fireEvent.click(screen.getByRole('tab', { name: 'Host lead' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/leads-dashboard?selectedtab=HOST_LEAD');
    expect(await screen.findByTestId('dash-whatsapp-left-out')).toHaveTextContent('WhatsApp leads are left out');
    expect(screen.queryByTestId('dash-tile-whatsapp')).toBeNull();
    expect(within(screen.getByTestId('widget-trend')).getByRole('img')).toHaveAttribute('data-series', 'Won since:');

    fireEvent.change(screen.getByTestId('funnel-filter-priority'), { target: { value: 'High' } });
    fireEvent.click(screen.getByTestId('funnel-filters-apply'));
    await waitFor(() => expect(screen.getByTestId('dash-tile-grandTotal')).toHaveTextContent('15'));
  });

  it('says so when no lead matches, instead of drawing empty charts', async () => {
    renderPage([dashboardMock({}, emptyDashboard())]);
    expect(await screen.findByTestId('dash-empty')).toHaveTextContent('No leads match these filters yet.');
    expect(screen.queryByTestId('dashboard')).toBeNull();
  });

  it('shows "no leads" inside a widget whose slices are all empty, and the owner note when nobody is assigned', async () => {
    const quiet = dashboardFixture({
      priorities: [],
      quality_bands: [{ __typename: 'CrmLeadsDashboardSlice', key: 'UNSCORED', count: 0 }],
      sources: [],
      owners: [],
    });
    renderPage([dashboardMock({}, quiet)]);
    await screen.findByTestId('dashboard');
    expect(within(screen.getByTestId('widget-priorities')).getByText('No leads match these filters yet.')).toBeInTheDocument();
    expect(within(screen.getByTestId('widget-quality')).queryByRole('img')).toBeNull();
    expect(within(screen.getByTestId('widget-sources')).getByText('No leads match these filters yet.')).toBeInTheDocument();
    expect(await within(screen.getByTestId('widget-owners')).findByText('No lead is assigned to anyone yet.')).toBeInTheDocument();
  });

  it('shows the failure with a retry that asks again, and refreshes on demand', async () => {
    renderPage([
      { request: dashboardMock({}, dashboardFixture()).request, result: { errors: [new GraphQLError('Mongo is down')] } },
      dashboardMock({}, dashboardFixture(), 2),
    ]);
    expect(await screen.findByTestId('dash-error')).toHaveTextContent('The dashboard could not be loaded.');
    expect(screen.getByTestId('dash-error')).toHaveTextContent('Mongo is down');

    fireEvent.click(screen.getByTestId('dash-retry'));
    expect(await screen.findByTestId('dashboard')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('dash-error')).toBeNull());

    fireEvent.click(screen.getByTestId('dash-refresh'));
    await waitFor(() => expect(screen.getByTestId('dash-refresh')).toBeEnabled());
    expect(screen.getByTestId('dashboard')).toBeInTheDocument();
  });

  it('holds a placeholder while the first answer is on its way', () => {
    renderPage([dashboardMock({}, dashboardFixture())]);
    expect(screen.getByTestId('dash-loading')).toBeInTheDocument();
  });
});
