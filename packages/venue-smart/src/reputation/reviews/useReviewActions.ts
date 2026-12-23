import { useMutation } from '@apollo/client/react';
import type { VenueReplyStyle } from '@duncit/gql-types';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { useSmartAction } from '../../common/useSmartAction';
import { useReputationCopy } from '../copy';
import { DELETE_GOOGLE_REPLY, DRAFT_REPLY, SAVE_REPLY } from '../reputation.documents';

/** A reply change makes the reviews (their "waiting for approval") and the approval queue stale. */
const REPLY_REFRESH = ['VenueReputationGoogleReviews', 'VenueReputationReplies'];

export interface ReviewActions {
  busy: boolean;
  error: string;
  /** AI drafts a reply in this tone into the approval queue. */
  draft: (style: VenueReplyStyle) => Promise<void>;
  /** Saves the owner's own text into the approval queue; resolves true when it went through. */
  save: (text: string) => Promise<boolean>;
  /** Takes the venue's reply off the review on Google, after a confirmation. */
  remove: () => Promise<void>;
}

/** What the owner can do to one Google review's reply. Nothing reaches Google until the reply is approved. */
export function useReviewActions(venueId: string, reviewName: string): ReviewActions {
  const { t } = useReputationCopy();
  const confirm = useConfirm();
  const [draftReply] = useMutation(DRAFT_REPLY, { refetchQueries: REPLY_REFRESH });
  const [saveReply] = useMutation(SAVE_REPLY, { refetchQueries: REPLY_REFRESH });
  const [deleteReply] = useMutation(DELETE_GOOGLE_REPLY, { refetchQueries: REPLY_REFRESH });
  const action = useSmartAction(t, 'venueReputation.common.failed', 'reputation.reply');
  const queued = (done: unknown) => {
    if (done) notifySuccess(t('venueReputation.reviews.sentForApproval'));
    return Boolean(done);
  };
  return {
    busy: action.busy,
    error: action.error,
    draft: async (style) => {
      queued(await action.run(() => draftReply({ variables: { venue_id: venueId, review_name: reviewName, style } })));
    },
    save: async (text) => queued(await action.run(() => saveReply({ variables: { venue_id: venueId, review_name: reviewName, text } }))),
    remove: async () => {
      const ok = await confirm({
        title: t('venueReputation.reviews.deleteTitle'),
        message: t('venueReputation.reviews.deleteText'),
        confirmLabel: t('venueReputation.reviews.deleteReply'),
        cancelLabel: t('venueReputation.common.cancel'),
        destructive: true,
      });
      if (ok && (await action.run(() => deleteReply({ variables: { venue_id: venueId, review_name: reviewName } })))) notifySuccess(t('venueReputation.reviews.deleted'));
    },
  };
}
