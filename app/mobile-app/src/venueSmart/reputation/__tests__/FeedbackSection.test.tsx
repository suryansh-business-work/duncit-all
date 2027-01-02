import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueComplaintStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { COMPLAINT_ITEM, FEEDBACK_PAGE, SETTINGS } from '../__fixtures__/reputation';
import { FeedbackSection } from '../feedback/FeedbackSection';
import {
  VenueSmartReputationSuggestResolutionDocument,
  VenueSmartReputationUpdateComplaintDocument,
} from '../mutations';
import {
  VenueSmartReputationFeedbackDocument,
  VenueSmartReputationSettingsDocument,
} from '../queries';

const mockRequest = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));

const CARD = 'reputation-feedback-f1';
const UPDATED = {
  ...COMPLAINT_ITEM,
  complaint: {
    status: VenueComplaintStatus.InProgress,
    assignee: 'Arjun',
    notes: [...(COMPLAINT_ITEM.complaint?.notes ?? []), { text: 'Spoke to the chef', at: null }],
  },
};
const serve = (more: [unknown, unknown][] = [], page: typeof FEEDBACK_PAGE = FEEDBACK_PAGE) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [
          VenueSmartReputationFeedbackDocument,
          (vars: { page: number }) => ({ venueOwnerFeedback: { ...page, page: vars.page } }),
        ],
        [VenueSmartReputationSettingsDocument, { venueReputationSettings: SETTINGS }],
        ...more,
      ]),
    ),
  );
const asked = () =>
  mockRequest.mock.calls
    .filter(([doc]) => doc === VenueSmartReputationFeedbackDocument)
    .map(([, vars]) => vars);
const render = () => renderWithProviders(<FeedbackSection venueId="v1" />);
const press = async (testID: string) => {
  const target = screen.getByTestId(testID);
  await act(async () => {
    fireEvent.press(target);
  });
};

beforeEach(() => {
  mockRequest.mockReset();
  mockFlags = [{ key: VENUE_SMART_FLAGS.REPUTATION_AI, enabled: true }];
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Duncit feedback', () => {
  it('shows each feedback with its ratings, consent and complaint, a nameless one as Guest', async () => {
    serve();
    render();
    const card = await screen.findByTestId(CARD);
    expect(within(card).getByText('Ravi')).toBeTruthy();
    expect(within(card).getByLabelText('2 stars')).toBeTruthy();
    expect(within(card).getByText('Complaint')).toBeTruthy();
    expect(within(card).getByText('We waited 40 minutes')).toBeTruthy();
    expect(within(card).getByText('Service: 1 stars')).toBeTruthy();
    expect(within(card).getByText('Happy to be contacted')).toBeTruthy();
    expect(within(card).getByText('Complaint: Open')).toBeTruthy();
    expect(within(card).getByText('Assigned to: Meera')).toBeTruthy();
    expect(within(card).getByText(/.+ · called the guest$/)).toBeTruthy();
    expect(within(card).getByText('refund offered')).toBeTruthy();
    const plain = screen.getByTestId('reputation-feedback-f2');
    expect(within(plain).getByText('Guest')).toBeTruthy();
    expect(within(plain).getByLabelText('5 stars')).toBeTruthy();
    expect(within(plain).queryByText('Complaint')).toBeNull();
    expect(within(plain).getByText('Did not ask to be contacted')).toBeTruthy();
    expect(screen.queryByTestId('reputation-feedback-f2-complaint')).toBeNull();
    expect(screen.queryByTestId('reputation-feedback-f2-categories')).toBeNull();
    expect(screen.queryByTestId('reputation-complaint-f2-update')).toBeNull();
    const resolved = screen.getByTestId('reputation-feedback-f3-complaint');
    expect(within(resolved).getByText('Complaint: Resolved')).toBeTruthy();
    expect(within(resolved).queryByText(/^Assigned to/)).toBeNull();
    expect(within(resolved).queryByText('Notes')).toBeNull();
  });

  it('pages through the feedback, twenty at a time', async () => {
    serve();
    render();
    await screen.findByTestId(CARD);
    expect(screen.getByTestId('reputation-feedback-page')).toHaveTextContent('Page 1 of 3');
    expect(screen.getByTestId('reputation-feedback-previous')).toBeDisabled();
    fireEvent.press(screen.getByTestId('reputation-feedback-next'));
    await waitFor(() =>
      expect(screen.getByTestId('reputation-feedback-page')).toHaveTextContent('Page 2 of 3'),
    );
    fireEvent.press(screen.getByTestId('reputation-feedback-next'));
    await waitFor(() => expect(screen.getByTestId('reputation-feedback-next')).toBeDisabled());
    fireEvent.press(screen.getByTestId('reputation-feedback-previous'));
    await waitFor(() => expect(asked().at(-1)).toMatchObject({ page: 2 }));
  });

  it('filters by stars and complaint state, from the first page each time', async () => {
    serve();
    render();
    await screen.findByTestId(CARD);
    expect(asked()[0]).toEqual({ venue_id: 'v1', rating: null, complaint: null, page: 1 });
    fireEvent.press(screen.getByTestId('reputation-feedback-next'));
    await waitFor(() => expect(asked().at(-1)).toMatchObject({ page: 2 }));
    fireEvent.press(await screen.findByTestId('reputation-feedback-rating-1'));
    await waitFor(() => expect(asked().at(-1)).toMatchObject({ rating: 1, page: 1 }));
    fireEvent.press(
      await screen.findByTestId(`reputation-feedback-complaint-${VenueComplaintStatus.Open}`),
    );
    await waitFor(() =>
      expect(asked().at(-1)).toEqual({
        venue_id: 'v1',
        rating: 1,
        complaint: VenueComplaintStatus.Open,
        page: 1,
      }),
    );
    fireEvent.press(await screen.findByTestId('reputation-feedback-complaint-ALL'));
    await waitFor(() => expect(asked().at(-1)).toMatchObject({ complaint: null }));
  });

  it('says so when there is no feedback yet', async () => {
    serve([], { items: [], total: 0, page: 1, page_size: 20 });
    render();
    expect(await screen.findByTestId('reputation-feedback-empty')).toHaveTextContent(
      'No Duncit feedback yet.',
    );
    expect(screen.getByTestId('reputation-feedback-page')).toHaveTextContent('Page 1 of 1');
  });

  it('moves a complaint on, assigns it and adds a note for the team', async () => {
    serve([[VenueSmartReputationUpdateComplaintDocument, { updateVenueComplaint: UPDATED }]]);
    render();
    await screen.findByTestId(CARD);
    fireEvent.press(screen.getByTestId('reputation-complaint-f1-update'));
    const dialog = screen.getByTestId('reputation-complaint-dialog');
    expect(
      within(dialog).getByTestId(`reputation-complaint-status-${VenueComplaintStatus.Open}`).props[
        'aria-checked'
      ],
    ).toBe(true);
    expect(screen.getByTestId('field-assignee').props.value).toBe('Meera');
    fireEvent.press(
      screen.getByTestId(`reputation-complaint-status-${VenueComplaintStatus.InProgress}`),
    );
    fireEvent.changeText(screen.getByTestId('field-assignee'), ' Arjun ');
    fireEvent.changeText(screen.getByTestId('field-note'), 'Spoke to the chef');
    await press('reputation-complaint-save');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationUpdateComplaintDocument,
      {
        venue_id: 'v1',
        feedback_id: 'f1',
        input: {
          status: VenueComplaintStatus.InProgress,
          assignee: 'Arjun',
          note: 'Spoke to the chef',
        },
      },
      { auth: true },
    );
    expect(screen.queryByTestId('reputation-complaint-dialog')).toBeNull();
    const card = screen.getByTestId(CARD);
    expect(within(card).getByText('Complaint: In progress')).toBeTruthy();
    expect(within(card).getByText('Spoke to the chef')).toBeTruthy();
    expect(screen.getByTestId('reputation-complaint-f1-done')).toHaveTextContent(
      'Complaint updated.',
    );
  });

  it('sends no empty note, and refuses a name over 80 characters', async () => {
    serve([
      [VenueSmartReputationUpdateComplaintDocument, { updateVenueComplaint: COMPLAINT_ITEM }],
    ]);
    render();
    await screen.findByTestId(CARD);
    fireEvent.press(screen.getByTestId('reputation-complaint-f1-update'));
    fireEvent.changeText(screen.getByTestId('field-assignee'), 'a'.repeat(81));
    await press('reputation-complaint-save');
    expect(screen.getByTestId('assignee-error')).toHaveTextContent(
      'Keep the name under 80 characters',
    );
    fireEvent.changeText(screen.getByTestId('field-assignee'), 'Meera');
    await press('reputation-complaint-save');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationUpdateComplaintDocument,
      {
        venue_id: 'v1',
        feedback_id: 'f1',
        input: { status: VenueComplaintStatus.Open, assignee: 'Meera' },
      },
      { auth: true },
    );
  });

  it('keeps the dialog open with the reason when the update fails; Cancel closes it', async () => {
    serve([
      [
        VenueSmartReputationUpdateComplaintDocument,
        new Error('Keep the note under 1000 characters'),
      ],
    ]);
    render();
    await screen.findByTestId(CARD);
    fireEvent.press(screen.getByTestId('reputation-complaint-f1-update'));
    await press('reputation-complaint-save');
    expect(screen.getByTestId('reputation-complaint-dialog-error')).toHaveTextContent(
      'Keep the note under 1000 characters',
    );
    expect(screen.queryByTestId('reputation-complaint-f1-error')).toBeNull();
    fireEvent.press(screen.getByTestId('reputation-complaint-cancel'));
    expect(screen.queryByTestId('reputation-complaint-dialog')).toBeNull();
    expect(screen.queryByTestId('reputation-complaint-f1-error')).toBeNull();
    fireEvent.press(screen.getByTestId('reputation-complaint-f1-update'));
    expect(screen.queryByTestId('reputation-complaint-dialog-error')).toBeNull();
  });

  it('suggests next steps with AI while it is on, and says so when it could not', async () => {
    serve([
      [
        VenueSmartReputationSuggestResolutionDocument,
        { suggestVenueComplaintResolution: 'Call Ravi today and offer a coupon.' },
      ],
    ]);
    const view = render();
    await screen.findByTestId('reputation-complaint-f1-suggest');
    await press('reputation-complaint-f1-suggest');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationSuggestResolutionDocument,
      { venue_id: 'v1', feedback_id: 'f1' },
      { auth: true },
    );
    const suggestion = screen.getByTestId('reputation-complaint-f1-suggestion');
    expect(within(suggestion).getByText('Suggested next steps')).toBeTruthy();
    expect(within(suggestion).getByText('Call Ravi today and offer a coupon.')).toBeTruthy();
    view.unmount();
    serve([[VenueSmartReputationSuggestResolutionDocument, new Error('')]]);
    render();
    await screen.findByTestId('reputation-complaint-f1-suggest');
    await press('reputation-complaint-f1-suggest');
    expect(screen.getByTestId('reputation-complaint-f1-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
  });

  it('offers no AI steps while AI is off', async () => {
    mockFlags = undefined;
    serve();
    render();
    await screen.findByTestId('reputation-complaint-f1-update');
    expect(screen.queryByTestId('reputation-complaint-f1-suggest')).toBeNull();
  });
});
