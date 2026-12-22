import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CrmAppGlobalSearchAiDocument, CrmAppGlobalSearchDocument } from '@/graphql/globalSearch';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { AiAnswer } from '../global-search/AiAnswer';
import { GlobalSearchScreen } from '../global-search/GlobalSearchScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

/** The header search on a phone: the CRM menu's pages, the server's records, Ask AI. */
const request = gqlRequest as jest.Mock;
const WAIT = { timeout: 3000 };

const hit = (id: string, over: object = {}) => ({
  id,
  provider: 'crm.venueLead',
  portal: 'crm',
  title: `Lead ${id}`,
  subtitle: 'Lucknow',
  path: `/venue-leads/${id}/view`,
  url: `https://crm.example.test/venue-leads/${id}/view`,
  ...over,
});
const group = (over: object = {}) => ({
  provider: 'crm.venueLead',
  portal: 'crm',
  portal_name: 'CRM',
  entity_key: 'venueLead',
  entity_label: 'Venue lead',
  total: 1,
  hits: [hit('v1')],
  ...over,
});
const coverage = { searched: 4, skipped: 0, failed: 0 };
const plain = (groups: object[] = [group()], over: object = {}) => ({
  globalSearch: { text: 'x', groups, ...coverage, ...over },
});
const ai = (groups: object[] = [group()], over: object = {}) => ({
  globalSearchAi: {
    question: 'q',
    interpreted: ['venue', 'Lucknow'],
    summary: 'Two venue leads in Lucknow.',
    groups,
    ...coverage,
    ...over,
  },
});

const serve = (answer: unknown = plain(), aiAnswer: unknown = ai()) =>
  request.mockImplementation(async (doc: unknown) => {
    if (doc === CrmAppGlobalSearchDocument) return answer;
    if (doc === CrmAppGlobalSearchAiDocument) return aiAnswer;
    throw new Error('unexpected operation');
  });
const type = (value: string) => fireEvent.changeText(screen.getByTestId('search-input'), value);

beforeEach(() => {
  jest.clearAllMocks();
  serve();
});

describe('GlobalSearchScreen: search', () => {
  it('lists the first pages of the CRM menu with nothing typed and asks the server for nothing', async () => {
    renderWithTheme(<GlobalSearchScreen />);
    expect(await screen.findByTestId('search-pages')).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });

  it('says to type more when only one character is typed, and asks the server for nothing', async () => {
    renderWithTheme(<GlobalSearchScreen />);
    type('a');
    expect(await screen.findByText('Type at least 2 characters to search records.')).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });

  it("finds menu pages at every depth by their menu path and the server's records for the same words", async () => {
    renderWithTheme(<GlobalSearchScreen />);
    type('stages');
    expect(await screen.findByTestId('search-page-leadStages', {}, WAIT)).toBeTruthy();
    expect(await screen.findByTestId('search-hit-crm.venueLead:v1', {}, WAIT)).toBeTruthy();
    expect(request).toHaveBeenCalledWith(CrmAppGlobalSearchDocument, {
      query: 'stages',
      per_group: 5,
    });
  });

  it('opens a page of the menu where the menu opens it', async () => {
    renderWithTheme(<GlobalSearchScreen />);
    type('stages');
    fireEvent.press(await screen.findByTestId('search-page-leadStages', {}, WAIT));
    expect(mockNavigate).toHaveBeenCalledWith('LeadStages');
  });

  it('opens a CRM lead, an email template and the candidates list inside the app', async () => {
    serve(
      plain([
        group({ hits: [hit('v1')], total: 3 }),
        group({
          provider: 'crm.leadEmailTemplate',
          entity_key: 'leadEmailTemplate',
          entity_label: 'Email template',
          hits: [hit('t1', { provider: 'crm.leadEmailTemplate', path: '/email-templates/t1' })],
          total: 1,
        }),
        group({
          provider: 'crm.leadCandidate',
          entity_key: 'leadCandidate',
          entity_label: 'Lead candidate',
          hits: [hit('c1', { provider: 'crm.leadCandidate', path: '/lead-research' })],
          total: 1,
        }),
      ]),
    );
    renderWithTheme(<GlobalSearchScreen />);
    type('lucknow');
    fireEvent.press(await screen.findByTestId('search-hit-crm.venueLead:v1', {}, WAIT));
    expect(mockNavigate).toHaveBeenLastCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'v1' });
    fireEvent.press(screen.getByTestId('search-hit-crm.leadEmailTemplate:t1'));
    expect(mockNavigate).toHaveBeenLastCalledWith('EmailTemplateEditor', { id: 't1' });
    fireEvent.press(screen.getByTestId('search-hit-crm.leadCandidate:c1'));
    expect(mockNavigate).toHaveBeenLastCalledWith('LeadResearch');
    // The group that shows 1 of 3 says so.
    expect(screen.getByText('showing 1 of 3')).toBeTruthy();
  });

  it('lists a record that has no second line by its title alone', async () => {
    serve(plain([group({ hits: [hit('v9', { subtitle: null })] })]));
    renderWithTheme(<GlobalSearchScreen />);
    type('lucknow');
    expect(await screen.findByText('Lead v9', {}, WAIT)).toBeTruthy();
    expect(screen.queryByText('Lucknow')).toBeNull();
  });

  it("opens a record of another console at that console's address and names the console", async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    serve(
      plain([
        group({
          provider: 'ops.order',
          portal: 'ops',
          portal_name: 'Operations',
          entity_key: 'podShopOrder',
          entity_label: 'Shop order',
          hits: [
            hit('o1', {
              provider: 'ops.order',
              portal: 'ops',
              path: '/orders/o1',
              url: 'https://ops.example.test/orders/o1',
            }),
          ],
        }),
      ]),
    );
    renderWithTheme(<GlobalSearchScreen />);
    type('order');
    fireEvent.press(await screen.findByTestId('search-hit-ops.order:o1', {}, WAIT));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://ops.example.test/orders/o1'));
    expect(screen.getByText('Operations')).toBeTruthy();
    open.mockRestore();
  });

  it('says nothing was found, and that some sources did not answer', async () => {
    serve(plain([], { failed: 2 }));
    renderWithTheme(<GlobalSearchScreen />);
    type('zzqqxx');
    expect(await screen.findByText('Nothing found for "zzqqxx".', {}, WAIT)).toBeTruthy();
    expect(
      screen.getByText('2 sources did not answer, so some results may be missing.'),
    ).toBeTruthy();
  });

  it('shows the failure with a retry that asks again', async () => {
    request.mockRejectedValueOnce(new ApiError('Search is down', 500));
    renderWithTheme(<GlobalSearchScreen />);
    type('lucknow');
    expect(await screen.findByText('Search is down', {}, WAIT)).toBeTruthy();
    fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByTestId('search-hit-crm.venueLead:v1', {}, WAIT)).toBeTruthy();
  });

  it('clears the box with the clear button and goes back to the menu', async () => {
    renderWithTheme(<GlobalSearchScreen />);
    type('stages');
    await screen.findByTestId('search-hit-crm.venueLead:v1', {}, WAIT);
    fireEvent.press(screen.getByTestId('search-input-clear'));
    expect(screen.queryByTestId('search-hit-crm.venueLead:v1')).toBeNull();
  });
});

describe('AiAnswer', () => {
  it('shows only the summary when the AI searched for no words', () => {
    renderWithTheme(<AiAnswer summary="Short answer." interpreted={[]} />);
    expect(screen.getByText('Short answer.')).toBeTruthy();
    expect(screen.queryByText('Searched for')).toBeNull();
  });

  it('shows only the words searched for when there is no summary', () => {
    renderWithTheme(<AiAnswer summary={null} interpreted={['venue']} />);
    expect(screen.getByText('Searched for')).toBeTruthy();
    expect(screen.getByText('venue')).toBeTruthy();
    expect(screen.queryByTestId('search-ai-summary')).toBeNull();
  });

  it('shows nothing when it has neither', () => {
    renderWithTheme(<AiAnswer summary={null} interpreted={[]} />);
    expect(screen.queryByTestId('search-ai-answer')).toBeNull();
  });
});

describe('GlobalSearchScreen: Ask AI', () => {
  const toAi = async () => {
    renderWithTheme(<GlobalSearchScreen />);
    fireEvent.press(await screen.findByTestId('search-mode-ai'));
  };

  it('explains how it works and lists no pages until a question is sent', async () => {
    await toAi();
    expect(await screen.findByText(/Ask a question and press Enter/)).toBeTruthy();
    expect(screen.queryByTestId('search-pages')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it("sends the question on the keyboard's search key, then shows the summary, what it searched for and the records", async () => {
    await toAi();
    type('venue leads in Lucknow');
    expect(request).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent(screen.getByTestId('search-input'), 'submitEditing');
    });
    expect(await screen.findByText('Two venue leads in Lucknow.', {}, WAIT)).toBeTruthy();
    expect(screen.getByText('venue')).toBeTruthy();
    expect(screen.getByTestId('search-hit-crm.venueLead:v1')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(CrmAppGlobalSearchAiDocument, {
      question: 'venue leads in Lucknow',
      per_group: 5,
    });
  });

  it('shows an answer without a summary or search words as just its records', async () => {
    serve(plain(), ai([group()], { summary: null, interpreted: [] }));
    await toAi();
    type('leads');
    await act(async () => {
      fireEvent(screen.getByTestId('search-input'), 'submitEditing');
    });
    expect(await screen.findByTestId('search-hit-crm.venueLead:v1', {}, WAIT)).toBeTruthy();
    expect(screen.queryByTestId('search-ai-answer')).toBeNull();
  });

  it('says the AI found nothing', async () => {
    serve(plain(), ai([], { summary: null, interpreted: [] }));
    await toAi();
    type('purple unicorns');
    await act(async () => {
      fireEvent(screen.getByTestId('search-input'), 'submitEditing');
    });
    expect(
      await screen.findByText('The AI found nothing for that question.', {}, WAIT),
    ).toBeTruthy();
  });

  it('shows the AI failure in words', async () => {
    request.mockRejectedValueOnce(new ApiError('AI limit reached', 403));
    await toAi();
    type('venues');
    await act(async () => {
      fireEvent(screen.getByTestId('search-input'), 'submitEditing');
    });
    expect(await screen.findByText('AI limit reached', {}, WAIT)).toBeTruthy();
  });
});
