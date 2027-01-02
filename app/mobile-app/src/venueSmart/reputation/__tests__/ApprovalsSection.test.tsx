import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueReplyStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { REPLY_FAILED, REPLY_PENDING } from '../__fixtures__/reputation';
import { ApprovalsSection } from '../approvals/ApprovalsSection';
import {
  VenueSmartReputationApproveReplyDocument,
  VenueSmartReputationRejectReplyDocument,
} from '../mutations';
import { VenueSmartReputationRepliesDocument } from '../queries';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => undefined }));

const PUBLISHED = { ...REPLY_PENDING, id: 'r3', status: VenueReplyStatus.Published };
const repliesFor = (vars: { status: VenueReplyStatus }) => ({
  venueReviewReplies: {
    [VenueReplyStatus.PendingApproval]: [REPLY_PENDING, REPLY_FAILED],
    [VenueReplyStatus.Published]: [PUBLISHED],
    [VenueReplyStatus.Rejected]: [],
  }[vars.status],
});
const serve = (more: [unknown, unknown][] = []) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([[VenueSmartReputationRepliesDocument, repliesFor], ...more]),
    ),
  );
const render = () => renderWithProviders(<ApprovalsSection venueId="v1" />);
const press = async (testID: string) => {
  const target = screen.getByTestId(testID);
  await act(async () => {
    fireEvent.press(target);
  });
};

beforeEach(() => {
  mockRequest.mockReset();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Approvals', () => {
  it('lists the replies waiting, how each was written and what Google said last time', async () => {
    serve();
    render();
    expect(await screen.findByText(REPLY_PENDING.text)).toBeTruthy();
    expect(screen.getByTestId('reputation-reply-r1-meta')).toHaveTextContent(
      /^Waiting for approval · .+/,
    );
    expect(screen.getByTestId('reputation-reply-r1-ai')).toHaveTextContent('Drafted with AI');
    expect(screen.queryByTestId('reputation-reply-r2-ai')).toBeNull();
    expect(screen.getByTestId('reputation-reply-r2-meta')).toHaveTextContent(
      /^Waiting for approval$/,
    );
    expect(screen.getByTestId('reputation-reply-r2-publish-error')).toHaveTextContent(
      'Google did not accept it: Quota exceeded',
    );
    expect(screen.queryByTestId('reputation-reply-r1-publish-error')).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationRepliesDocument,
      { venue_id: 'v1', status: VenueReplyStatus.PendingApproval },
      { auth: true },
    );
  });

  it('posts a reply on Google only after a confirmation, then drops it from the list', async () => {
    serve([[VenueSmartReputationApproveReplyDocument, { approveVenueReviewReply: { id: 'r1' } }]]);
    render();
    fireEvent.press(await screen.findByTestId('reputation-reply-r1-approve'));
    expect(screen.getByText('Post this reply on Google?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('reputation-approve-confirm-cancel'));
    expect(screen.queryByText('Post this reply on Google?')).toBeNull();
    expect(mockRequest).not.toHaveBeenCalledWith(
      VenueSmartReputationApproveReplyDocument,
      expect.anything(),
      expect.anything(),
    );
    fireEvent.press(screen.getByTestId('reputation-reply-r1-approve'));
    expect(screen.getByText('It will be public on Google under your business name.')).toBeTruthy();
    await press('reputation-approve-confirm-confirm');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationApproveReplyDocument,
      { venue_id: 'v1', reply_id: 'r1' },
      { auth: true },
    );
    expect(screen.queryByTestId('reputation-reply-r1')).toBeNull();
    expect(screen.getByTestId('reputation-reply-r2')).toBeTruthy();
    expect(screen.getByTestId('reputation-approvals-done')).toHaveTextContent(
      'Reply posted on Google.',
    );
  });

  it('keeps the reply and says why when Google refuses it', async () => {
    serve([
      [
        VenueSmartReputationApproveReplyDocument,
        new Error('Google did not accept it: Quota exceeded'),
      ],
    ]);
    render();
    fireEvent.press(await screen.findByTestId('reputation-reply-r1-approve'));
    await press('reputation-approve-confirm-confirm');
    expect(screen.queryByText('Post this reply on Google?')).toBeNull();
    expect(screen.getByTestId('reputation-approvals-error')).toHaveTextContent(
      'Google did not accept it: Quota exceeded',
    );
    expect(screen.getByTestId('reputation-reply-r1')).toBeTruthy();
  });

  it('discards a reply without sending anything to Google', async () => {
    serve([[VenueSmartReputationRejectReplyDocument, { rejectVenueReviewReply: { id: 'r2' } }]]);
    render();
    await screen.findByTestId('reputation-reply-r2-reject');
    await press('reputation-reply-r2-reject');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationRejectReplyDocument,
      { venue_id: 'v1', reply_id: 'r2' },
      { auth: true },
    );
    expect(screen.queryByTestId('reputation-reply-r2')).toBeNull();
    expect(screen.getByTestId('reputation-approvals-done')).toHaveTextContent('Reply discarded.');
  });

  it('keeps the reply when discarding fails', async () => {
    serve([[VenueSmartReputationRejectReplyDocument, new Error('')]]);
    render();
    await screen.findByTestId('reputation-reply-r2-reject');
    await press('reputation-reply-r2-reject');
    expect(screen.getByTestId('reputation-approvals-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
    expect(screen.getByTestId('reputation-reply-r2')).toBeTruthy();
  });

  it('shows posted and discarded replies on request, with nothing left to decide', async () => {
    serve([[VenueSmartReputationRejectReplyDocument, { rejectVenueReviewReply: { id: 'r2' } }]]);
    render();
    await screen.findByTestId('reputation-reply-r2-reject');
    await press('reputation-reply-r2-reject');
    fireEvent.press(
      screen.getByTestId(`reputation-approvals-status-${VenueReplyStatus.Published}`),
    );
    expect(screen.queryByTestId('reputation-approvals-done')).toBeNull();
    expect(await screen.findByTestId('reputation-reply-r3')).toBeTruthy();
    expect(screen.getByTestId('reputation-reply-r3-meta')).toHaveTextContent(/^Posted on Google/);
    expect(screen.queryByTestId('reputation-reply-r3-approve')).toBeNull();
    fireEvent.press(screen.getByTestId(`reputation-approvals-status-${VenueReplyStatus.Rejected}`));
    await waitFor(() =>
      expect(screen.getByTestId('reputation-approvals-empty')).toHaveTextContent(
        'No replies are waiting for approval.',
      ),
    );
  });
});
