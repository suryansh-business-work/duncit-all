import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { LeadMeetingsPanelProps } from '@duncit/notetaker';
import { leadMeetingsTab } from '@/components/notetaker/leadMeetingsTab';
import type { EcommLead } from '@/api/crm.types';
import type { CommunityLead, CreatorLead } from '@/api/prospectLeads.types';
import { buildHostLeadTabs } from '@/pages/host-leads/HostLeadDetailPage/buildHostLeadTabs';
import { buildVenueLeadTabs } from '@/pages/venue-leads/VenueLeadDetailPage/buildVenueLeadTabs';
import { buildProspectLeadTabs } from '@/pages/prospect-leads/prospectLeadTabs';
import { buildEcommLeadTabs } from '@/pages/ecomm-leads/ecommLeadTabs';
import { hostLead, venueLead } from '../fixtures/leads';

// The panel has its own suite in @duncit/notetaker; here only what the CRM hands it matters.
vi.mock('@duncit/notetaker', () => ({
  LeadMeetingsPanel: (props: LeadMeetingsPanelProps) => <output data-testid="meetings">{JSON.stringify(props)}</output>,
}));

const t = (key: string) => key;
const prospect = { id: 'p-1', contacts: [] } as unknown as CommunityLead & CreatorLead;

describe('a lead’s Meetings tab', () => {
  it.each([
    ['HOST_LEAD', hostLead().id, hostLead().host_name, () => buildHostLeadTabs({ lead: hostLead(), t, followUpLabel: '', preferredDate: null })],
    ['VENUE_LEAD', venueLead().id, venueLead().venue_name, () => buildVenueLeadTabs({ lead: venueLead(), t, navigate: vi.fn(), followUpLabel: '' })],
    ['CREATOR_LEAD', 'p-1', 'Riya', () => buildProspectLeadTabs('CREATOR_LEAD', prospect, 'Riya', t)],
    ['COMMUNITY_LEAD', 'p-1', 'Board Gamers', () => buildProspectLeadTabs('COMMUNITY_LEAD', prospect, 'Board Gamers', t)],
    [
      'ECOMM_LEAD',
      'ec-1',
      'Brand X',
      () => buildEcommLeadTabs({ id: 'ec-1', seller_name: 'Brand X', contacts: [], services_offered: [] } as unknown as EcommLead, t),
    ],
  ])('is on every kind of lead, right after Communications and before the chats, as in the CRM app: %s', (entityType, entityId, label, build) => {
    const tabs = build();
    const at = tabs.findIndex((tab) => tab.value === 'meetings');
    expect(tabs[at - 1].value).toBe('communications');
    expect(tabs[at + 1].value).toBe('chats');
    expect(tabs[at].label).toBe('notetaker.linked.tab');
    render(<>{tabs[at].render()}</>);
    expect(JSON.parse(screen.getByTestId('meetings').textContent ?? '')).toEqual({ entityType, entityId, label });
  });

  it('names the meetings after the lead it is about', () => {
    render(<>{leadMeetingsTab('VENUE_LEAD', 'v-1', 'Clay Cafe', t).render()}</>);
    expect(JSON.parse(screen.getByTestId('meetings').textContent ?? '')).toEqual({ entityType: 'VENUE_LEAD', entityId: 'v-1', label: 'Clay Cafe' });
  });
});
