import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { clearComposeDrafts } from '@/forms/lead-email';
import * as docs from '@/graphql/leadTabs';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { LeadDetailScreen } from '../lead/LeadDetailScreen';

/**
 * The lead page's Email actions fill a template from the lead on whichever tab
 * the page was opened, not only after its Overview has been on screen.
 */

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
let mockRouteParams: Record<string, unknown> = {};
let mockFocus: () => void = () => undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), setOptions: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: (fn: () => void) => {
    mockFocus = fn;
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]);
  },
}));

const request = gqlRequest as jest.Mock;
const venue = {
  id: 'v1',
  name: 'Smash Arena',
  city: 'Pune',
  services_offered: [],
  social_links: [],
  linked_hosts: [],
  activity_log: [],
  contacts: [{ name: 'Rohit', role: 'Owner', mobile_number: null, email: 'rohit@cafe.in' }],
};
const template = {
  template_id: 't1',
  name: 'Venue intro',
  subject: 'Visit {{ website }}',
  target: 'VENUE',
  mjml: '<mj-text>Hi</mj-text>',
  is_active: true,
  variables: [],
  attachments: [],
};

let website = 'smash.in';
/** The overview read: the lead again, with the fields its templates name. */
let overview: () => Promise<unknown>;

const overviewReads = () =>
  request.mock.calls.filter(([doc]) => doc === docs.CrmAppLeadOverviewDocument).length;

beforeEach(() => {
  jest.clearAllMocks();
  clearComposeDrafts();
  website = 'smash.in';
  overview = async () => ({ venue: { ...venue, website, area: 'Baner' } });
  request.mockImplementation(async (doc: unknown) => {
    if (doc === docs.CrmAppLeadOverviewDocument) return overview();
    if (doc === docs.CrmAppComposeProvidersDocument) return { commsProviderOptions: [] };
    if (doc === docs.CrmAppComposeTemplatesDocument) return { crmEmailTemplates: [template] };
    if (doc === docs.CrmAppContactEmailStatusesDocument) return { crmEmailStatuses: [] };
    if (doc === docs.CrmAppComposeRenderDocument)
      return { renderCrmEmailTemplate: { html: '<p>Hi</p>', errors: [] } };
    return { venue };
  });
});

const open = (tab: string) => {
  mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1', tab };
  renderWithTheme(<LeadDetailScreen />);
};

async function pickTemplate(opener: string) {
  fireEvent.press(await screen.findByTestId(opener));
  fireEvent.press(await screen.findByTestId('compose-mode-template'));
  fireEvent.press(await screen.findByTestId('compose-template-t1'));
}

const websiteValue = () => screen.getByTestId('compose-var-website').props.value;

describe('LeadDetailScreen email templates', () => {
  it('fills them on a page opened past the Overview, from the bottom bar', async () => {
    open('contacts');
    await pickTemplate('lead-action-email');
    expect(websiteValue()).toBe('smash.in');
    expect(overviewReads()).toBe(1);
  });

  it('fills them from the Contacts tab’s Email too', async () => {
    open('contacts');
    await pickTemplate('lead-contact-0-compose');
    expect(websiteValue()).toBe('smash.in');
  });

  it('reads the lead again when the page comes back from an edit', async () => {
    open('contacts');
    await screen.findByTestId('lead-action-email');
    website = 'smasharena.in';
    await act(async () => mockFocus());
    await pickTemplate('lead-action-email');
    expect(websiteValue()).toBe('smasharena.in');
  });

  it('never reads for a kind whose templates take nothing from the lead', async () => {
    request.mockImplementation(async (doc: unknown) =>
      doc === docs.CrmAppContactEmailStatusesDocument ? { crmEmailStatuses: [] } : { ecomm: venue },
    );
    mockRouteParams = { kind: 'ECOMM_LEAD', id: 'v1', tab: 'contacts' };
    renderWithTheme(<LeadDetailScreen />);
    await screen.findByTestId('lead-action-email');
    await act(async () => mockFocus());
    expect(overviewReads()).toBe(0);
  });

  it('still writes the email when that read fails, and logs why', async () => {
    const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
    overview = async () => {
      throw new Error('offline');
    };
    open('contacts');
    await pickTemplate('lead-action-email');
    expect(websiteValue()).toBe('');
    expect(warn).toHaveBeenCalledWith(
      'crm-app/useLeadTemplateValues',
      'read',
      expect.objectContaining({ error: expect.any(String) }),
    );
  });
});
