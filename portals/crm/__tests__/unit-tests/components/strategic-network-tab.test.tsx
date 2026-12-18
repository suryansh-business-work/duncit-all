import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import type { NetworkOptions } from '@duncit/strategic-network';
import { strategicNetworkTab } from '@/components/strategic-network/strategicNetworkTab';
import type { CommunityLead, CreatorLead } from '@/api/prospectLeads.types';
import { buildHostLeadTabs } from '@/pages/host-leads/HostLeadDetailPage/buildHostLeadTabs';
import { buildVenueLeadTabs } from '@/pages/venue-leads/VenueLeadDetailPage/buildVenueLeadTabs';
import { buildProspectLeadTabs } from '@/pages/prospect-leads/prospectLeadTabs';
import { hostLead, venueLead } from '../fixtures/leads';
import { renderWithApollo } from '../helpers/renderWithApollo';

type Details = Parameters<NonNullable<NetworkOptions['contactActions']>>[0];
const seen = vi.hoisted(() => ({ props: [] as object[], details: {} as object }));

// The network has its own suite in the package; here only what the CRM hands it matters.
vi.mock('@duncit/strategic-network', () => ({
  LeadStrategicNetwork: ({ contactActions, ...props }: NetworkOptions & { type: string; leadId: string }) => {
    seen.props.push(props);
    return <section aria-label="network">{contactActions?.(seen.details as Details)}</section>;
  },
}));
vi.mock('@/components/LeadContactActions', () => ({ default: (props: object) => <output data-testid="actions">{JSON.stringify(props)}</output> }));

const t = (key: string) => key;
const entity = { id: 'e-1', entity_type: 'VENUE', name: 'Clay Cafe', crm_lead_id: 'v-9' };
const contact = (over: object) => ({ email: '', phone: '', whatsapp: '', ...over });

beforeEach(() => {
  seen.props = [];
  seen.details = { entity, contacts: [] };
});

describe('a lead’s Strategic Network tab', () => {
  it.each([
    ['HOST', () => buildHostLeadTabs({ lead: hostLead(), t, followUpLabel: '', preferredDate: null })],
    ['VENUE', () => buildVenueLeadTabs({ lead: venueLead(), t, navigate: vi.fn(), followUpLabel: '' })],
    ['COMMUNITY', () => buildProspectLeadTabs('COMMUNITY_LEAD', { id: 'cm-1', contacts: [] } as unknown as CommunityLead, 'Board Gamers', t)],
  ])('follows the quality tab of a %s lead and reads that lead', (type, build) => {
    const tabs = build();
    const at = tabs.findIndex((tab) => tab.value === 'strategic-network');
    expect(tabs[at - 1].value).toBe('quality');
    expect(tabs[at].label).toBe('strategic.networkTab');
    renderWithApollo(<>{tabs[at].render()}</>);
    expect(seen.props[0]).toMatchObject({ type, tableId: 'crm.strategic-network' });
  });

  it('is not on a creator lead: creators are not part of the network', () => {
    const tabs = buildProspectLeadTabs('CREATOR_LEAD', { id: 'cr-1', contacts: [] } as unknown as CreatorLead, 'Riya', t);
    expect(tabs.map((tab) => tab.value)).not.toContain('strategic-network');
  });

  it.each([
    ['HOST', 'HOST_LEAD'],
    ['VENUE', 'VENUE_LEAD'],
    ['COMMUNITY', 'COMMUNITY_LEAD'],
  ])('contacts a %s through its own CRM lead, with the first detail of each kind', (entity_type, leadType) => {
    seen.details = {
      entity: { ...entity, entity_type },
      contacts: [contact({ email: 'hello@example.com' }), contact({ phone: '+910000000001', email: 'other@example.com' }), contact({ whatsapp: '+910000000002' })],
    };
    renderWithApollo(<>{strategicNetworkTab('HOST', 'h-1', t).render()}</>);
    expect(JSON.parse(screen.getByTestId('actions').textContent ?? '')).toEqual({
      entity: leadType,
      leadId: 'v-9',
      displayName: 'Clay Cafe',
      email: 'hello@example.com',
      mobile: '+910000000001',
      whatsapp: '+910000000002',
    });
  });

  it('offers no contact buttons without a CRM lead to log them on', () => {
    seen.details = { entity: { ...entity, crm_lead_id: null }, contacts: [contact({ phone: '+910000000001' })] };
    renderWithApollo(<>{strategicNetworkTab('HOST', 'h-1', t).render()}</>);
    expect(screen.getByRole('region', { name: 'network' })).toBeEmptyDOMElement();
  });
});
