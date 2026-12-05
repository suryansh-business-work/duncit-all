import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CONFIG_LISTS } from '@/features/leads/editor/fields';
import * as docs from '@/graphql/leadEditor';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { LeadEditorScreen } from '../lead/LeadEditorScreen';
import { NewLeadPicker } from '../leads/NewLeadPicker';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  dispatch: jest.fn(),
  push: jest.fn(),
  setParams: jest.fn(),
  setOptions: jest.fn(),
};
let mockRouteParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockRouteParams }),
  StackActions: {
    replace: (name: string, params: unknown) => ({ type: 'REPLACE', payload: { name, params } }),
  },
}));

const request = gqlRequest as jest.Mock;

const LISTS = {
  crmLeadConfig: {
    ...Object.fromEntries(CONFIG_LISTS.map((list) => [list, ['One', 'Two']])),
    venue_lead_statuses: ['New', 'Contacted'],
    host_lead_statuses: ['New', 'Onboarded'],
    ecomm_lead_statuses: ['New', 'Sampling'],
    creator_lead_statuses: ['New', 'Pitched'],
    community_lead_statuses: ['New', 'Joined'],
    priorities: ['Low', 'Medium', 'High'],
  },
  categories: [
    { id: 'c1', name: 'Pets', is_active: true, sort_order: 2 },
    { id: 'c2', name: 'Retired', is_active: false, sort_order: 1 },
    { id: 'c3', name: 'Art', is_active: true, sort_order: 1 },
  ],
};
const USERS = { crmAssignableUsers: [{ id: 'u1', name: 'Asha', email: 'asha@duncit.com' }] };
const HOST = {
  id: 'h1',
  host_name: 'Run Club',
  super_category_id: 'c1',
  city: 'Pune',
  area: '',
  website: '',
  lead_status: 'New',
  priority: 'High',
  assigned_user_id: null,
  assigned_to: '',
  next_follow_up_date: null,
  preferred_event_date: '2026-12-24T00:00:00.000Z',
  community_size: 120,
  past_attendees: null,
  instagram_link: '',
  community_link: '',
  notes: 'Met at the park',
  contacts: [
    { name: 'Rohit', role: 'Founder', mobile_number: '9811000001', whatsapp_number: '', email: '' },
  ],
  services_offered: [],
};

type Handler = (vars: Record<string, unknown>) => unknown;

/** Answers each operation by its document, as the API would. */
function serve(overrides: Map<unknown, Handler> = new Map()) {
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppLeadEditorListsDocument) return LISTS;
    if (doc === docs.CrmAppAssignableUsersDocument) return USERS;
    if (doc === docs.CrmAppLeadEditDocument) return { host: HOST };
    if (doc === docs.CrmAppLeadDuplicatesDocument) return { crmLeadDuplicates: [] };
    if (doc === docs.CrmAppLeadServiceOptionsDocument) return { crmServicesOffered: [] };
    // What a card reads when it opens: the locations, categories and custom fields.
    return { locations: [], categories: [], crmDynamicFields: [] };
  });
}

const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const openSection = (id: string) => fireEvent.press(screen.getByTestId(`lead-section-${id}`));

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = { kind: 'ECOMM_LEAD' };
  serve();
});

describe('new lead', () => {
  it('names the screen after the kind and offers only active categories', async () => {
    renderWithTheme(<LeadEditorScreen />);
    expect(await screen.findByTestId('lead-super_category_id-c1')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-super_category_id-c2')).toBeNull();
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'New Ecomm lead' });
    expect(callsTo(docs.CrmAppLeadEditDocument)).toHaveLength(0);
  });

  it('blocks the save with the portal’s messages until the required fields are filled', async () => {
    renderWithTheme(<LeadEditorScreen />);
    fireEvent.press(await screen.findByTestId('lead-save'));
    expect(await screen.findByTestId('lead-issue-seller_name')).toHaveTextContent(
      'Seller Name: Seller name is required',
    );
    expect(screen.getByTestId('lead-issue-super_category_id')).toHaveTextContent(
      'Super Category: Super category is required',
    );
    expect(callsTo(docs.CrmAppCreateEcommLeadDocument)).toHaveLength(0);
  });

  it('creates the lead with what was filled in, then opens its card in place of the editor', async () => {
    serve(
      new Map([[docs.CrmAppCreateEcommLeadDocument, () => ({ createEcommLead: { id: 'e9' } })]]),
    );
    renderWithTheme(<LeadEditorScreen />);
    fireEvent.press(await screen.findByTestId('lead-super_category_id-c1'));
    fireEvent.changeText(screen.getByTestId('lead-seller_name'), ' Paws Co ');
    openSection('presence');
    fireEvent.changeText(screen.getByTestId('lead-gst_number'), '27ABCDE1234F1Z5');
    fireEvent.press(screen.getByTestId('lead-gst_applicable'));
    openSection('tracking');
    fireEvent.press(screen.getByTestId('lead-assignee'));
    fireEvent.press(await screen.findByTestId('lead-assignee-u1'));
    fireEvent.press(screen.getByTestId('lead-priority-High'));
    fireEvent.press(screen.getByTestId('follow-up-3'));
    fireEvent.press(screen.getByTestId('lead-save'));

    await waitFor(() =>
      expect(mockNav.dispatch).toHaveBeenCalledWith({
        type: 'REPLACE',
        payload: { name: 'LeadDetail', params: { kind: 'ECOMM_LEAD', id: 'e9' } },
      }),
    );
    const [[, { input }]] = callsTo(docs.CrmAppCreateEcommLeadDocument);
    expect(input).toMatchObject({
      seller_name: 'Paws Co',
      super_category_id: 'c1',
      gst_number: '27ABCDE1234F1Z5',
      gst_applicable: true,
      assigned_user_id: 'u1',
      assigned_to: 'Asha',
      priority: 'High',
      lead_status: 'New',
      contacts: [],
    });
    expect(typeof input.next_follow_up_date).toBe('string');
  });

  it('shows the server’s refusal and stays on the form', async () => {
    serve(
      new Map([
        [
          docs.CrmAppCreateEcommLeadDocument,
          () => {
            throw new Error('This phone number already belongs to another lead');
          },
        ],
      ]),
    );
    renderWithTheme(<LeadEditorScreen />);
    fireEvent.press(await screen.findByTestId('lead-super_category_id-c1'));
    fireEvent.changeText(screen.getByTestId('lead-seller_name'), 'Paws Co');
    fireEvent.press(screen.getByTestId('lead-save'));
    expect(
      await screen.findByText('This phone number already belongs to another lead'),
    ).toBeOnTheScreen();
    expect(mockNav.dispatch).not.toHaveBeenCalled();
  });

  it('creates and stays, so the next save updates that lead instead of making a second one', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppCreateEcommLeadDocument, () => ({ createEcommLead: { id: 'e9' } })],
        [docs.CrmAppUpdateEcommLeadDocument, () => ({ updateEcommLead: { id: 'e9' } })],
      ]),
    );
    renderWithTheme(<LeadEditorScreen />);
    fireEvent.press(await screen.findByTestId('lead-super_category_id-c1'));
    fireEvent.changeText(screen.getByTestId('lead-seller_name'), 'Paws Co');
    fireEvent.press(screen.getByTestId('lead-save-continue'));
    expect(await screen.findByTestId('lead-saved-notice')).toHaveTextContent(
      /Lead created\. You can keep adding details\./,
    );
    expect(mockNav.dispatch).not.toHaveBeenCalled();
    expect(mockNav.setParams).toHaveBeenCalledWith({ id: 'e9' });
    expect(mockNav.setOptions).toHaveBeenLastCalledWith({ title: 'Edit lead' });
    expect(screen.getByDisplayValue('Paws Co')).toBeOnTheScreen();
    // It is the same form: the lead it made is not read again.
    expect(callsTo(docs.CrmAppLeadEditDocument)).toHaveLength(0);

    fireEvent.changeText(screen.getByTestId('lead-seller_name'), 'Paws & Co');
    fireEvent.press(screen.getByTestId('lead-save-continue'));
    await waitFor(() => expect(callsTo(docs.CrmAppUpdateEcommLeadDocument)).toHaveLength(1));
    expect(callsTo(docs.CrmAppUpdateEcommLeadDocument)[0][1]).toMatchObject({
      id: 'e9',
      input: { seller_name: 'Paws & Co' },
    });
    expect(await screen.findByText(/Lead updated\. Keep editing/)).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('lead-save'));
    await waitFor(() =>
      expect(mockNav.dispatch).toHaveBeenCalledWith({
        type: 'REPLACE',
        payload: { name: 'LeadDetail', params: { kind: 'ECOMM_LEAD', id: 'e9' } },
      }),
    );
    expect(callsTo(docs.CrmAppCreateEcommLeadDocument)).toHaveLength(1);
    expect(callsTo(docs.CrmAppUpdateEcommLeadDocument)).toHaveLength(2);
  });

  it('takes a new route id as the same open form, not as another lead to load', async () => {
    const { rerender } = renderWithTheme(<LeadEditorScreen />);
    fireEvent.changeText(await screen.findByTestId('lead-seller_name'), 'Paws Co');
    mockRouteParams = { kind: 'ECOMM_LEAD', id: 'e9' };
    rerender(<LeadEditorScreen />);
    expect(screen.getByDisplayValue('Paws Co')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppLeadEditDocument)).toHaveLength(0);
  });
});

describe('lead stages per type', () => {
  it.each([
    ['ECOMM_LEAD', 'lead-seller_name', 'Sampling'],
    ['CREATOR_LEAD', 'lead-creator_name', 'Pitched'],
    ['COMMUNITY_LEAD', 'lead-community_name', 'Joined'],
  ])('offers a %s its own stages, not the host ones', async (kind, nameField, stage) => {
    mockRouteParams = { kind };
    renderWithTheme(<LeadEditorScreen />);
    await screen.findByTestId(nameField);
    openSection('tracking');
    expect(screen.getByTestId(`lead-lead_status-${stage}`)).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-lead_status-Onboarded')).toBeNull();
  });
});

describe('editing', () => {
  beforeEach(() => {
    mockRouteParams = { kind: 'HOST_LEAD', id: 'h1' };
  });

  it('loads the lead, saves only the changed card back, and returns to it', async () => {
    serve(new Map([[docs.CrmAppUpdateHostLeadDocument, () => ({ updateHostLead: { id: 'h1' } })]]));
    renderWithTheme(<LeadEditorScreen />);
    expect(await screen.findByDisplayValue('Run Club')).toBeOnTheScreen();
    openSection('reach');
    expect(screen.getByDisplayValue('120')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppLeadEditDocument)[0][1]).toMatchObject({
      id: 'h1',
      host: true,
      venue: false,
    });
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Edit lead' });

    openSection('tracking');
    fireEvent.press(screen.getByTestId('lead-lead_status-Onboarded'));
    fireEvent.press(screen.getByTestId('lead-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    expect(mockNav.dispatch).not.toHaveBeenCalled();
    const [[, vars]] = callsTo(docs.CrmAppUpdateHostLeadDocument);
    expect(vars).toMatchObject({
      id: 'h1',
      input: {
        host_name: 'Run Club',
        lead_status: 'Onboarded',
        community_size: 120,
        preferred_event_date: '2026-12-24T00:00:00.000Z',
        notes: 'Met at the park',
      },
    });
  });

  it('updates and stays on the form, saying so', async () => {
    serve(new Map([[docs.CrmAppUpdateHostLeadDocument, () => ({ updateHostLead: { id: 'h1' } })]]));
    renderWithTheme(<LeadEditorScreen />);
    fireEvent.changeText(await screen.findByTestId('lead-host_name'), 'Run Club Pune');
    fireEvent.press(screen.getByTestId('lead-save-continue'));
    expect(await screen.findByText(/Lead updated\. Keep editing/)).toBeOnTheScreen();
    expect(mockNav.goBack).not.toHaveBeenCalled();
    expect(mockNav.setParams).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Run Club Pune')).toBeOnTheScreen();
  });

  it('says so when the lead is not there', async () => {
    serve(new Map([[docs.CrmAppLeadEditDocument, () => ({ host: null })]]));
    renderWithTheme(<LeadEditorScreen />);
    expect(await screen.findByText('This lead was not found.')).toBeOnTheScreen();
  });

  it('offers a retry when the lists could not be loaded', async () => {
    serve(
      new Map([
        [
          docs.CrmAppLeadEditorListsDocument,
          () => {
            throw new Error('offline');
          },
        ],
      ]),
    );
    renderWithTheme(<LeadEditorScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    serve();
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByDisplayValue('Run Club')).toBeOnTheScreen();
  });

  it('refuses a link with an unknown lead kind', () => {
    mockRouteParams = { kind: 'PLANET', id: 'x' };
    renderWithTheme(<LeadEditorScreen />);
    expect(screen.getByText('This lead was not found.')).toBeOnTheScreen();
  });
});

describe('duplicate check', () => {
  it('warns, once typing pauses, which lead already has the number', async () => {
    jest.useFakeTimers();
    try {
      serve(
        new Map([
          [
            docs.CrmAppLeadDuplicatesDocument,
            () => ({
              crmLeadDuplicates: [
                {
                  field: 'PHONE',
                  value: '9811000002',
                  entity_type: 'VENUE_LEAD',
                  lead_id: 'v1',
                  lead_name: 'Smash Arena',
                  city: 'Pune',
                },
                {
                  field: 'EMAIL',
                  value: 'a@b.in',
                  entity_type: 'HOST_LEAD',
                  lead_id: 'h7',
                  lead_name: '',
                  city: '',
                },
              ],
            }),
          ],
        ]),
      );
      renderWithTheme(<LeadEditorScreen />);
      fireEvent.press(await screen.findByTestId('lead-section-contacts'));
      fireEvent.changeText(screen.getByTestId('contact-0-mobile'), '9811000002');
      expect(callsTo(docs.CrmAppLeadDuplicatesDocument)).toHaveLength(0);
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(
        await screen.findByText(
          'Phone number 9811000002 is already on Venue lead "Smash Arena" · Pune',
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByText('Email a@b.in is already on Host lead "Unnamed lead"'),
      ).toBeOnTheScreen();
      fireEvent.press(screen.getByTestId('lead-duplicate-PHONE-v1'));
      expect(mockNav.push).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'v1' });
      expect(callsTo(docs.CrmAppLeadDuplicatesDocument)[0][1]).toEqual({
        input: {
          entity_type: 'ECOMM_LEAD',
          lead_id: null,
          contacts: [{ mobile_number: '9811000002', email: '' }],
          website: '',
        },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('says the check could not run, without blocking the form', async () => {
    jest.useFakeTimers();
    try {
      serve(
        new Map([
          [
            docs.CrmAppLeadDuplicatesDocument,
            () => {
              throw new Error('offline');
            },
          ],
        ]),
      );
      renderWithTheme(<LeadEditorScreen />);
      fireEvent.press(await screen.findByTestId('lead-section-contacts'));
      fireEvent.changeText(screen.getByTestId('contact-0-email'), 'mira@paws.in');
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(await screen.findByTestId('lead-duplicates-failed')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('NewLeadPicker', () => {
  it('asks for the kind in a bottom sheet, then hands it on and closes', () => {
    const onPick = jest.fn();
    renderWithTheme(<NewLeadPicker onPick={onPick} />);
    expect(screen.queryByTestId('leads-new-kind-HOST_LEAD')).toBeNull();
    fireEvent.press(screen.getByTestId('leads-new'));
    fireEvent.press(screen.getByTestId('leads-new-kind-HOST_LEAD'));
    expect(onPick).toHaveBeenCalledWith('HOST_LEAD');
    expect(screen.queryByTestId('leads-new-kind-HOST_LEAD')).toBeNull();
  });

  it('closes without a kind on Cancel', () => {
    const onPick = jest.fn();
    renderWithTheme(<NewLeadPicker onPick={onPick} />);
    fireEvent.press(screen.getByTestId('leads-new'));
    fireEvent.press(screen.getByTestId('leads-new-kind-cancel'));
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByTestId('leads-new-kind-VENUE_LEAD')).toBeNull();
  });
});
