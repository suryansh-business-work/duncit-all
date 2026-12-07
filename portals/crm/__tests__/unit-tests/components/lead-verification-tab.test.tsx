import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { validate } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { CRM_LEAD_VERIFICATIONS } from '@/components/lead-verification-tab/queries';
import { leadVerificationTab } from '@/components/lead-verification-tab/leadVerificationTab';
import type { LeadVerificationEntity } from '@/components/lead-verification-tab/LeadVerificationList';
import type { CommunityLead, CreatorLead } from '@/api/prospectLeads.types';
import { buildEcommLeadTabs } from '@/pages/ecomm-leads/ecommLeadTabs';
import { buildHostLeadTabs } from '@/pages/host-leads/HostLeadDetailPage/buildHostLeadTabs';
import { buildVenueLeadTabs } from '@/pages/venue-leads/VenueLeadDetailPage/buildVenueLeadTabs';
import { buildProspectLeadTabs } from '@/pages/prospect-leads/prospectLeadTabs';
import { ecommLead, hostLead, venueLead } from '../fixtures/leads';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { serverSchema } from '../schema-mock';

const t = (key: string, options?: { vars?: Record<string, unknown> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

const verification = (type: string, over: Record<string, unknown> = {}) => ({
  __typename: 'Verification',
  type,
  status: 'PENDING',
  document_url: null,
  reject_reason: null,
  contact_number: null,
  address: null,
  aadhaar_last4: null,
  pan_number: null,
  bank: null,
  bank_check: null,
  vendor_check: null,
  ...over,
});

const mock = (entity: LeadVerificationEntity, leadId: string, answer: Record<string, unknown> | Error): MockedResponse => ({
  request: { query: CRM_LEAD_VERIFICATIONS, variables: { entity_type: entity, lead_id: leadId } },
  ...(answer instanceof Error
    ? { error: answer }
    : { result: { data: { crmLeadVerifications: { __typename: 'LeadVerifications', ...answer } } } }),
});

const open = (entity: LeadVerificationEntity, leadId: string, mocks: MockedResponse[]) =>
  renderWithApollo(<>{leadVerificationTab(entity, leadId, t).render()}</>, mocks);

describe('a lead’s Verification tab', () => {
  it('asks with a document the API has', () => {
    const schema = serverSchema();
    if (!schema) throw new Error('the server schema could not be read');
    expect(validate(schema, CRM_LEAD_VERIFICATIONS).map((error) => error.message)).toEqual([]);
  });

  it('shows the matched account’s rows with the masked number and the vendor’s finding', async () => {
    open('HOST_LEAD', 'h-1', [
      mock('HOST_LEAD', 'h-1', {
        user_id: 'u-1',
        full_name: 'Asha Rao',
        verifications: [
          verification('PAN', { pan_number: '••••••234F', vendor_check: { __typename: 'VerificationVendorCheck', state: 'MISMATCH', registered_name: 'A RAO' } }),
          verification('AADHAAR', { status: 'APPROVED', aadhaar_last4: '5246' }),
          verification('EMAIL', { status: 'VERIFIED_BY_APP' }),
          verification('PHONE', { status: 'NOT_SUBMITTED', contact_number: '+91 ******5678' }),
        ],
      }),
    ]);
    expect(await screen.findByTestId('lead-verification-list')).toHaveTextContent('Duncit account: Asha Rao');
    expect(screen.getByTestId('lead-verification-PAN-on-file')).toHaveTextContent('PAN on file: ••••••234F');
    expect(screen.getByTestId('verification-PAN-record-name')).toHaveTextContent('Name on record: A RAO');
    expect(screen.getByTestId('lead-verification-AADHAAR-on-file')).toHaveTextContent('XXXX XXXX 5246');
    expect(screen.queryByTestId('lead-verification-EMAIL-on-file')).not.toBeInTheDocument();
    expect(screen.getByTestId('lead-verification-PHONE-on-file')).toHaveTextContent('Number on file: +91 ******5678');
    // Green and closed once verified, yellow and open while not: the shared accordion.
    expect(screen.getByTestId('verification-PHONE')).toHaveAttribute('data-state', 'unverified');
    expect(screen.getByTestId('verification-EMAIL')).toHaveAttribute('data-state', 'verified');
  });

  it('names an account with no name yet, and says when it has no verifications', async () => {
    open('VENUE_LEAD', 'v-1', [mock('VENUE_LEAD', 'v-1', { user_id: 'u-2', full_name: null, verifications: [] })]);
    expect(await screen.findByText('Duncit account: no name yet')).toBeInTheDocument();
    expect(screen.getByText('This account has no verifications yet.')).toBeInTheDocument();
  });

  it('says plainly when no Duncit account matches the lead', async () => {
    open('CREATOR_LEAD', 'c-1', [mock('CREATOR_LEAD', 'c-1', { user_id: null, full_name: null, verifications: [] })]);
    expect(await screen.findByTestId('lead-verification-no-account')).toHaveTextContent('No Duncit account matches this lead’s phone or email yet, so there is nothing verified.');
  });

  it('shows why the verifications could not be read, with the local copy when there is no message', async () => {
    open('ECOMM_LEAD', 'e-1', [mock('ECOMM_LEAD', 'e-1', new Error('Not allowed'))]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not allowed');
  });

  it('falls back to the local copy for a failure with no message', async () => {
    open('ECOMM_LEAD', 'e-2', [mock('ECOMM_LEAD', 'e-2', new Error(''))]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the verifications.');
  });

  it('is on every lead type’s detail page, right after Logos & Images', () => {
    const tf = (key: string) => key;
    const prospect = { id: 'p1', contacts: [], social_links: [], services_offered: [], activity_log: [], dynamic_values_json: '{}' } as unknown as CreatorLead & CommunityLead;
    const pages = [
      buildVenueLeadTabs({ lead: venueLead(), t: tf, navigate: () => undefined, followUpLabel: '' }),
      buildHostLeadTabs({ lead: hostLead(), t: tf, followUpLabel: '', preferredDate: null }),
      buildEcommLeadTabs(ecommLead(), tf),
      buildProspectLeadTabs('CREATOR_LEAD', prospect, 'Riya', tf),
      buildProspectLeadTabs('COMMUNITY_LEAD', prospect, 'Trail Runners', tf),
    ];
    for (const tabs of pages) {
      const values = tabs.map((tab) => tab.value);
      expect(values.indexOf('verification')).toBe(values.indexOf('media') + 1);
    }
  });
});
