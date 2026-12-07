import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Lead } from '@/features/leads/useLead';
import type { LeadKind } from '@/features/leads/leadKinds';
import { CrmAppLeadExternalSurveysDocument } from '@/graphql/externalSurveys';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { leadPaneFor, leadTabLabel, leadTabsFor } from '../lead/leadTabs';
import { ExternalSurveysTab } from '../lead/tabs/ExternalSurveysTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** Lead › External Surveys: verified answers given with an email of the lead, as the CRM portal's tab shows them. */

const request = gqlRequest as jest.Mock;
const LEAD: Lead = {
  id: 'v1',
  name: 'Brew Lab',
  city: 'Pune',
  lead_status: 'New',
  priority: 'Medium',
  assigned_to: null,
  next_follow_up_date: null,
  contacts: [],
  activity_log: [],
};

const item = (qid: string, type: string, answer: string, title = `Question ${qid}`) => ({
  qid,
  title,
  type,
  answer,
});

const response = (id: string, over: Record<string, unknown> = {}) => ({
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

const answer = (rows: unknown[]) => request.mockResolvedValue({ crmLeadExternalSurveys: rows });

const renderTab = (kind: LeadKind = 'VENUE_LEAD', id = 'v1') =>
  renderWithTheme(<ExternalSurveysTab kind={kind} id={id} lead={LEAD} onChanged={jest.fn()} />);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ExternalSurveysTab', () => {
  it('asks for the lead’s own answers by its kind and id', async () => {
    answer([]);
    renderTab('COMMUNITY_LEAD', 'm-4');
    await screen.findByText('No verified survey answers for this lead’s emails yet.');
    expect(request).toHaveBeenCalledWith(CrmAppLeadExternalSurveysDocument, {
      entity_type: 'COMMUNITY_LEAD',
      lead_id: 'm-4',
    });
  });

  it('shows the newest response open with every answer in words, and the older one closed', async () => {
    answer([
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
      response('r-old', {
        survey_title: 'Host interest',
        audience: 'HOST',
        duration_seconds: null,
        completed_at: null,
        name: null,
        email: null,
        email_verified: false,
      }),
    ]);
    renderTab();
    expect(await screen.findByTestId('lead-external-surveys')).toBeOnTheScreen();
    expect(screen.getByText('Venues')).toBeOnTheScreen();
    expect(screen.getByText('Hosts')).toBeOnTheScreen();
    expect(screen.getByTestId('external-survey-verified-r-new')).toHaveTextContent('Verified');
    expect(screen.getByTestId('external-survey-verified-r-old')).toHaveTextContent('Not verified');
    expect(screen.getByTestId('external-survey-facts-r-new')).toHaveTextContent(
      /^Answered .+ · Took 2m · 2 of 3 answered$/,
    );
    // No time taken known: that fact is left out rather than shown as zero.
    expect(screen.getByTestId('external-survey-facts-r-old')).not.toHaveTextContent(/Took/);
    expect(screen.getByTestId('external-survey-respondent-r-new')).toHaveTextContent(
      'Answered as Asha Rao · asha@example.com',
    );
    expect(screen.getByText('Do you host workshops?')).toBeOnTheScreen();
    expect(screen.getByTestId('external-survey-answer-q1')).toHaveTextContent('Yes');
    expect(screen.getByTestId('external-survey-answer-q2')).toHaveTextContent('Yoga, Pottery');
    expect(screen.getByTestId('external-survey-answer-q3')).toHaveTextContent('Not answered');
    expect(screen.getByTestId('external-survey-answer-q4')).toHaveTextContent('No');
    expect(screen.getByTestId('external-survey-answer-q5')).toHaveTextContent(/20/);
    // A day the formatter cannot read is shown as given rather than dropped.
    expect(screen.getByTestId('external-survey-answer-q6')).toHaveTextContent('next spring');

    const older = screen.getByTestId('external-survey-r-old-toggle');
    expect(screen.getByTestId('external-survey-r-new-toggle')).toHaveProp('aria-expanded', true);
    expect(older).toHaveProp('aria-expanded', false);
    expect(screen.queryByText('This survey has no questions to show any more.')).toBeNull();
    await act(async () => {
      fireEvent.press(older);
    });
    expect(screen.getByTestId('external-survey-r-old-toggle')).toHaveProp('aria-expanded', true);
    // Nobody named and no email: no "answered as" line; a survey that lost its questions says so.
    expect(screen.queryByTestId('external-survey-respondent-r-old')).toBeNull();
    expect(screen.getByText('This survey has no questions to show any more.')).toBeOnTheScreen();
  });

  it('says what failed and reads again on Try again', async () => {
    request.mockRejectedValueOnce(new Error('Not allowed'));
    renderTab();
    const retry = await screen.findByTestId('state-retry');
    expect(screen.getByText('Not allowed')).toBeOnTheScreen();
    answer([response('r-9')]);
    await act(async () => {
      fireEvent.press(retry);
    });
    expect(await screen.findByTestId('external-survey-r-9')).toBeOnTheScreen();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('shows that it is loading until the answers arrive', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    request.mockReturnValue(new Promise((done) => (resolve = done)));
    renderTab();
    expect(screen.getByText('Loading…')).toBeOnTheScreen();
    await act(async () => {
      resolve({ crmLeadExternalSurveys: [] });
    });
    expect(
      screen.getByText('No verified survey answers for this lead’s emails yet.'),
    ).toBeOnTheScreen();
  });
});

describe('the External Surveys tab on every lead page', () => {
  const kinds: LeadKind[] = [
    'VENUE_LEAD',
    'HOST_LEAD',
    'ECOMM_LEAD',
    'CREATOR_LEAD',
    'COMMUNITY_LEAD',
  ];

  it.each(kinds)('sits right after Verification on a %s, as in the portal', (kind) => {
    const tabs = leadTabsFor(kind);
    expect(tabs.indexOf('external-surveys')).toBe(tabs.indexOf('verification') + 1);
    expect(leadPaneFor(kind, 'external-surveys')).toBe(ExternalSurveysTab);
  });

  it('is labelled as the portal labels it', () => {
    expect(leadTabLabel('external-surveys', (key) => key, LEAD)).toBe(
      'externalSurveyRecords.tabLabel',
    );
  });
});
