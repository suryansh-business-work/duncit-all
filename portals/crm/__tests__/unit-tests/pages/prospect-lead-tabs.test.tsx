import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { formatDate, formatDateTime } from '@duncit/app-settings';
import type { CreatorLead } from '@/api/prospectLeads.types';
import { buildProspectLeadTabs } from '@/pages/prospect-leads/prospectLeadTabs';
import { renderWithApollo } from '../helpers/renderWithApollo';

// Each tab's content has its own suite; here it only shows what it was given.
const stub = vi.hoisted(() => (name: string) => ({ default: (props: object) => <div data-testid={name}>{JSON.stringify(props)}</div> }));
vi.mock('@/components/contacts-tab', () => stub('contacts-tab'));
vi.mock('@/components/CommsLogsSection', () => stub('comms'));
vi.mock('@/components/ManualLogsTab', () => stub('manual-logs'));
vi.mock('@/components/DynamicValuesView', () => stub('dynamic'));
vi.mock('@/components/social-chats/SocialChatsSection', () => stub('chats'));

const lead = (over: Partial<CreatorLead> = {}): CreatorLead => ({
  id: 'cr-1',
  creator_name: 'Riya Runs',
  handle: '@riyaruns',
  primary_platform: 'Instagram',
  niches: [],
  followers_count: null,
  engagement_rate: null,
  profile_links: [],
  collaboration_types: [],
  rate_card: '',
  super_category_id: null,
  super_category: null,
  city: 'Pune',
  area: 'Baner',
  contacts: [],
  website: 'https://riya.example',
  instagram_link: '',
  social_links: [],
  services_offered: [],
  tags: [],
  profile_photo_url: '',
  dynamic_values_json: '{"a":1}',
  lead_source: 'Referral',
  assigned_to: 'Asha',
  lead_status: 'New',
  priority: 'High',
  next_follow_up_date: '2026-12-05T00:00:00.000Z',
  notes: 'Prefers barter.',
  activity_log: [],
  created_at: '2026-11-01T10:00:00.000Z',
  updated_at: '2026-11-02T10:00:00.000Z',
  ...over,
});

const tabsOf = (one: CreatorLead) => buildProspectLeadTabs('CREATOR_LEAD', one, 'Riya Runs', (key: string) => key);
const open = (value: string, one = lead()) => {
  const tab = tabsOf(one).find((candidate) => candidate.value === value);
  renderWithApollo(<>{tab?.render()}</>);
};

describe('buildProspectLeadTabs', () => {
  it('ends with the lead’s own chats', () => {
    const values = tabsOf(lead()).map((tab) => tab.value);
    expect(values.slice(0, 5)).toEqual(['overview', 'quality', 'nearby', 'contacts', 'social']);
    expect(values.slice(-3)).toEqual(['communications', 'meetings', 'chats']);
    open('chats');
    expect(screen.getByTestId('chats')).toHaveTextContent('{"subject":"CREATOR_LEAD","id":"cr-1"}');
  });

  it.each([
    ['contacts', 'contacts-tab', '{"entity":"CREATOR_LEAD","leadId":"cr-1","leadName":"Riya Runs","contacts":[]}'],
    ['custom-fields', 'dynamic', '{"entity":"CREATOR_LEAD","json":"{\\"a\\":1}"}'],
    ['manual-logs', 'manual-logs', '{"entityType":"CREATOR_LEAD","entityId":"cr-1","activities":[]}'],
    ['communications', 'comms', '{"entityType":"CREATOR_LEAD","entityId":"cr-1"}'],
  ])('scopes the %s tab to this lead', (value, testId, props) => {
    open(value);
    expect(screen.getByTestId(testId)).toHaveTextContent(props);
  });

  it('shows where the lead is, its website, its dates and its notes on the overview', () => {
    open('overview');
    for (const text of ['Pune', 'Baner', 'Referral', 'Asha', 'Prefers barter.', formatDate('2026-12-05T00:00:00.000Z')]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByText(formatDateTime('2026-11-01T10:00:00.000Z'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /riya\.example/ })).toHaveAttribute('href', 'https://riya.example');
  });

  it('shows a dash for everything the overview does not know', () => {
    open(
      'overview',
      lead({ city: '', area: '', website: '', lead_source: '', assigned_to: '', next_follow_up_date: null, notes: '', created_at: '', updated_at: '' }),
    );
    expect(screen.queryByText('Pune')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText('Prefers barter.')).toBeNull();
    // City, area, website, source, assignee, follow-up, created and updated at least.
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(8);
  });

  it('offers a Services tab even for a lead saved before services existed', () => {
    const old = { ...lead(), services_offered: undefined } as unknown as CreatorLead;
    expect(tabsOf(old).find((tab) => tab.value === 'services')).toBeDefined();
  });
});
