import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { validate } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { CRM_LEAD_EXTERNAL_SURVEYS } from '@/components/external-surveys/queries';
import { leadExternalSurveysTab } from '@/components/external-surveys/leadExternalSurveysTab';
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

const item = (qid: string, type: string, answer: string, title = `Question ${qid}`) => ({
  __typename: 'ExternalSurveyAnswerItem',
  qid,
  title,
  type,
  answer,
});

const response = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'ExternalSurveyResponse',
  id,
  survey_title: 'Venue partner check-in',
  audience: 'VENUE',
  name: 'Asha Rao',
  email: 'asha@example.com',
  email_verified: true,
  completed_at: '2026-12-05T10:00:00.000Z',
  created_at: '2026-12-05T09:58:00.000Z',
  duration_seconds: 125,
  answered_count: 2,
  question_count: 3,
  items: [],
  ...over,
});

const mock = (entity: LeadVerificationEntity, leadId: string, answer: unknown[] | Error, delay = 0): MockedResponse => ({
  request: { query: CRM_LEAD_EXTERNAL_SURVEYS, variables: { entity_type: entity, lead_id: leadId } },
  delay,
  ...(answer instanceof Error ? { error: answer } : { result: { data: { crmLeadExternalSurveys: answer } } }),
});

const open = (entity: LeadVerificationEntity, leadId: string, mocks: MockedResponse[]) =>
  renderWithApollo(<>{leadExternalSurveysTab(entity, leadId, t).render()}</>, mocks);

describe('a lead’s External Surveys tab', () => {
  it('asks with a document the API has', () => {
    const schema = serverSchema();
    if (!schema) throw new Error('the server schema could not be read');
    expect(validate(schema, CRM_LEAD_EXTERNAL_SURVEYS).map((error) => error.message)).toEqual([]);
  });

  it('shows each verified response with the survey, when, how long, and every answer in words', async () => {
    open('VENUE_LEAD', 'v-1', [
      mock('VENUE_LEAD', 'v-1', [
        response('r-new', {
          items: [
            item('q1', 'YES_NO', 'YES', 'Do you host workshops?'),
            item('q2', 'MULTI_CHOICE', 'Yoga, Pottery'),
            item('q3', 'SHORT_TEXT', ''),
            item('q4', 'YES_NO', 'NO'),
            item('q5', 'DATE', '2026-12-20'),
            item('q6', 'DATE', 'next spring'),
          ],
        }),
        response('r-old', { survey_title: 'Host interest', audience: 'HOST', duration_seconds: null, completed_at: null, name: null, email: null }),
      ]),
    ]);
    const list = await screen.findByTestId('lead-external-surveys');
    // Newest first, as the API sends them; each summary is named by its survey for a screen reader.
    const summaries = within(list).getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded'));
    expect(summaries.map((b) => b.getAttribute('aria-labelledby') && document.getElementById(b.getAttribute('aria-labelledby') ?? '')?.textContent)).toEqual(['Venue partner check-in', 'Host interest']);
    expect(within(list).getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(screen.getByText('Venues')).toBeInTheDocument();
    expect(screen.getByText('Hosts')).toBeInTheDocument();
    expect(screen.getByTestId('external-survey-verified-r-new')).toHaveTextContent('Verified');
    const facts = screen.getByTestId('external-survey-facts-r-new');
    expect(facts).toHaveTextContent(/^Answered .+ · Took 2m · 2 of 3 answered$/);
    // No time taken known: that fact is left out rather than shown as zero.
    expect(screen.getByTestId('external-survey-facts-r-old')).not.toHaveTextContent('Took');
    expect(screen.getByTestId('external-survey-respondent-r-new')).toHaveTextContent('Answered as Asha Rao · asha@example.com');
    expect(screen.queryByTestId('external-survey-respondent-r-old')).not.toBeInTheDocument();
    expect(screen.getByText('Do you host workshops?')).toBeInTheDocument();
    expect(screen.getByTestId('external-survey-answer-q1')).toHaveTextContent('Yes');
    expect(screen.getByTestId('external-survey-answer-q2')).toHaveTextContent('Yoga, Pottery');
    expect(screen.getByTestId('external-survey-answer-q3')).toHaveTextContent('Not answered');
    expect(screen.getByTestId('external-survey-answer-q4')).toHaveTextContent('No');
    expect(screen.getByTestId('external-survey-answer-q5')).toHaveTextContent(/20/);
    // A day the formatter cannot read is shown as given rather than dropped.
    expect(screen.getByTestId('external-survey-answer-q6')).toHaveTextContent('next spring');
  });

  it('opens the newest response and keeps the older ones closed until asked', async () => {
    open('HOST_LEAD', 'h-1', [mock('HOST_LEAD', 'h-1', [response('r-1', { items: [item('a', 'SHORT_TEXT', 'Hi')] }), response('r-2')])]);
    await screen.findByTestId('lead-external-surveys');
    const [first, second] = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded'));
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    // A response whose survey lost its questions says so instead of an empty box.
    expect(screen.getByText('This survey has no questions to show any more.')).toBeInTheDocument();
  });

  it('marks a response whose email was not confirmed', async () => {
    open('ECOMM_LEAD', 'e-1', [mock('ECOMM_LEAD', 'e-1', [response('r-u', { email_verified: false })])]);
    expect(await screen.findByTestId('external-survey-verified-r-u')).toHaveTextContent('Not verified');
  });

  it('says plainly when the lead has no verified answers', async () => {
    open('CREATOR_LEAD', 'c-1', [mock('CREATOR_LEAD', 'c-1', [])]);
    expect(await screen.findByTestId('lead-external-surveys-empty')).toHaveTextContent('No verified survey answers for this lead’s emails yet.');
  });

  it('shows a spinner while the answers load', async () => {
    open('COMMUNITY_LEAD', 'm-1', [mock('COMMUNITY_LEAD', 'm-1', [], 50)]);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('lead-external-surveys-empty')).not.toBeInTheDocument();
    expect(await screen.findByTestId('lead-external-surveys-empty')).toBeInTheDocument();
  });

  it('shows why the answers could not be read and reads them again on Try again', async () => {
    open('VENUE_LEAD', 'v-2', [mock('VENUE_LEAD', 'v-2', new Error('Not allowed')), mock('VENUE_LEAD', 'v-2', [response('r-9')])]);
    expect(await screen.findByTestId('lead-external-surveys-error')).toHaveTextContent('Not allowed');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('external-survey-r-9')).toBeInTheDocument();
  });

  it('falls back to the local copy for a failure with no message', async () => {
    open('ECOMM_LEAD', 'e-2', [mock('ECOMM_LEAD', 'e-2', new Error(''))]);
    expect(await screen.findByTestId('lead-external-surveys-error')).toHaveTextContent('Could not load the survey answers.');
  });

  it('keeps the error on screen when Try again fails too', async () => {
    open('HOST_LEAD', 'h-3', [mock('HOST_LEAD', 'h-3', new Error('Down')), mock('HOST_LEAD', 'h-3', new Error('Still down'))]);
    await screen.findByTestId('lead-external-surveys-error');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Still down')).toBeInTheDocument();
  });

  it('is on every lead type’s detail page, right after Verification', () => {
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
      expect(values.indexOf('external-surveys')).toBe(values.indexOf('verification') + 1);
      expect(tabs.find((tab) => tab.value === 'external-surveys')?.label).toBe('externalSurveyRecords.tabLabel');
    }
  });
});
