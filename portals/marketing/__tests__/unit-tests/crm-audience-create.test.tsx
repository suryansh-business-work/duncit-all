import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import {
  ALL_VENUES,
  CRM_FIELDS,
  audienceListOwnersMock,
  createCrmAudienceListMock,
  crmAudienceFieldsMock,
  crmAudiencePreviewMock,
  makeCrmCounts,
} from '../mocks';

vi.mock('@duncit/table', () => import('./table-mock'));
const userMock = vi.hoisted(() => ({ user: null as { user_id: string } | null }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ user: userMock.user }) }));
const navigateMock = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigateMock.fn,
}));
const dialogsMock = vi.hoisted(() => ({ notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: dialogsMock.notifySuccess,
}));

import CreateCrmAudiencePage from '../../src/pages/crm-audience-page/CreateCrmAudiencePage';

/** Making a CRM audience: choose the leads, then name the list and how it updates. */

const IN_HOSTS = { lead_types: ['VENUE_LEAD', 'HOST_LEAD'], search: '', match: 'ALL', groups: [{ match: 'ALL', rules: [{ field: 'has_email', op: 'is_true', value: null, values: [] }] }] };
const LIST = { name: 'Pune venues', description: 'For the Diwali push', owner: 'Asha Rao', owner_user_id: 'me' };

const renderPage = (extra: MockedResponse[] = [], fields = crmAudienceFieldsMock()) =>
  renderWithProviders(<CreateCrmAudiencePage />, {
    mocks: [fields, audienceListOwnersMock, crmAudiencePreviewMock(ALL_VENUES), crmAudiencePreviewMock(IN_HOSTS), ...extra],
  });

const next = async () => {
  const button = screen.getByTestId('crm-audience-next');
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
};
const toStepTwo = async () => {
  await next();
  expect(await screen.findByText('Name this list')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText(/List owner/)).toHaveValue('Asha Rao'));
};
const nameIt = () => {
  fireEvent.change(screen.getByLabelText(/List name/), { target: { value: LIST.name } });
  fireEvent.change(screen.getByLabelText(/List description/), { target: { value: LIST.description } });
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save list' }));
const addEmailFilter = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
  fireEvent.mouseDown(screen.getByLabelText('Filter'));
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Has an email' }));
};

beforeEach(() => {
  userMock.user = { user_id: 'me' };
  navigateMock.fn.mockClear();
  dialogsMock.notifySuccess.mockClear();
});

// Each flow mounts the builder, its preview and the second step; the longer ones take seconds on a busy runner.
describe('CreateCrmAudiencePage', { timeout: 30_000 }, () => {
  it('cannot go on before it knows what can be filtered by', async () => {
    renderPage();
    expect(screen.getByTestId('crm-audience-next')).toBeDisabled();
    expect(await screen.findByText('Pick the lead types, then narrow them down. The preview updates as you go.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('crm-audience-next')).toBeEnabled());
  });

  it('says why when the filters could not be read, and stays put', async () => {
    renderPage([], crmAudienceFieldsMock(CRM_FIELDS, 'Access Denied'));
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
    expect(screen.getByTestId('crm-audience-next')).toBeDisabled();
  });

  it('previews every venue lead to begin with', async () => {
    renderPage();
    expect(await screen.findByText('1,284 leads')).toBeInTheDocument();
  });

  it('does not go on with an unfinished filter, and says which', async () => {
    renderPage();
    await screen.findByText('1,284 leads');
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    await next();
    expect(await screen.findByText('Pick a filter')).toBeInTheDocument();
    expect(screen.queryByText('Name this list')).not.toBeInTheDocument();
  });

  it('keeps the chosen leads on the way to the second step and back', async () => {
    renderPage();
    await screen.findByText('1,284 leads');
    fireEvent.click(screen.getByTestId('crm-lead-type-HOST_LEAD'));
    await toStepTwo();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByText('Name this list')).not.toBeInTheDocument();
    expect(screen.getByTestId('crm-lead-type-HOST_LEAD')).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves the leads chosen, the owner picked and how the list updates', async () => {
    renderPage([createCrmAudienceListMock({ ...LIST, mode: 'GROWING', definition: IN_HOSTS })]);
    await screen.findByText('1,284 leads');
    fireEvent.click(screen.getByTestId('crm-lead-type-HOST_LEAD'));
    addEmailFilter();
    await toStepTwo();
    nameIt();
    fireEvent.click(screen.getByRole('radio', { name: /^Live, add only/ }));
    save();
    await waitFor(() => expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('“Pune venues” saved'));
    expect(navigateMock.fn).toHaveBeenCalledWith('/audience/crm');
  });

  it('saves what is searched for with the leads, and previews it', async () => {
    const searched = { ...ALL_VENUES, search: 'Baner cafe' };
    renderPage([
      crmAudiencePreviewMock(searched, makeCrmCounts({ total: 12, by_type: [{ lead_type: 'VENUE_LEAD', count: 12 }] })),
      createCrmAudienceListMock({ ...LIST, mode: 'LIVE', definition: searched }),
    ]);
    await screen.findByText('1,284 leads');
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: ' Baner cafe ' } });
    expect(await screen.findByText('12 leads', undefined, { timeout: 3000 })).toBeInTheDocument();
    await toStepTwo();
    nameIt();
    save();
    await waitFor(() => expect(navigateMock.fn).toHaveBeenCalledWith('/audience/crm'));
  });

  it('with nothing changed saves every venue lead, live', async () => {
    renderPage([createCrmAudienceListMock({ ...LIST, mode: 'LIVE', definition: ALL_VENUES })]);
    await toStepTwo();
    nameIt();
    save();
    await waitFor(() => expect(navigateMock.fn).toHaveBeenCalledWith('/audience/crm'));
  });

  it('refuses a list with no name before asking the server', async () => {
    renderPage();
    await toStepTwo();
    save();
    expect(await screen.findByText('Give the list a name')).toBeInTheDocument();
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps everything typed when the save fails, with the server’s reason', async () => {
    renderPage([createCrmAudienceListMock({ ...LIST, mode: 'LIVE', definition: ALL_VENUES }, 'Group 1, filter 1: that filter no longer exists')]);
    await toStepTwo();
    nameIt();
    save();
    expect(await screen.findByText('Group 1, filter 1: that filter no longer exists')).toBeInTheDocument();
    expect(screen.getByLabelText(/List name/)).toHaveValue('Pune venues');
    expect(navigateMock.fn).not.toHaveBeenCalled();
  });

  it('asks nobody to own a list who cannot open the portal', async () => {
    userMock.user = null;
    renderPage();
    await next();
    expect(await screen.findByText('Name this list')).toBeInTheDocument();
    expect(screen.getByLabelText(/List owner/)).toHaveValue('');
  });

  it('leaves it to the server to refuse an owner it could not name', async () => {
    const input = { ...LIST, owner: '', mode: 'LIVE', definition: ALL_VENUES };
    renderWithProviders(<CreateCrmAudiencePage />, {
      mocks: [crmAudienceFieldsMock(), crmAudiencePreviewMock(ALL_VENUES), createCrmAudienceListMock(input, 'List owner is required')],
    });
    await next();
    expect(await screen.findByText('Name this list')).toBeInTheDocument();
    nameIt();
    save();
    expect(await screen.findByText('List owner is required')).toBeInTheDocument();
    expect(navigateMock.fn).not.toHaveBeenCalled();
  });

  describe('leaving', () => {
    const back = () => fireEvent.click(screen.getByRole('button', { name: 'Back to Audiences' }));

    it('goes straight back when nothing was changed', async () => {
      renderPage();
      await screen.findByText('1,284 leads');
      back();
      expect(navigateMock.fn).toHaveBeenCalledWith('/audience/crm');
    });

    it('warns before throwing the filters away, and lets you stay', async () => {
      renderPage();
      await screen.findByText('1,284 leads');
      fireEvent.click(screen.getByTestId('crm-lead-type-HOST_LEAD'));
      back();
      expect(await screen.findByText('Leaving now discards these filters and no list is created.')).toBeInTheDocument();
      expect(navigateMock.fn).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByText(/Leaving now discards/)).not.toBeInTheDocument());

      back();
      fireEvent.click(await screen.findByRole('button', { name: 'Discard filters' }));
      expect(navigateMock.fn).toHaveBeenCalledWith('/audience/crm');
    });
  });
});
