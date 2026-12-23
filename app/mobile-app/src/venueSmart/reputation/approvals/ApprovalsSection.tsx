import { useState } from 'react';
import { YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { VenueReplyStatus } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError, LoadStates } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import {
  VenueSmartReputationApproveReplyDocument,
  VenueSmartReputationRejectReplyDocument,
} from '../mutations';
import { DoneLine, HelpLine } from '../parts';
import { useReviewReplies, type ReviewReply } from '../useReputation';
import { ReplyCard } from './ReplyCard';

const STATUSES = Object.values(VenueReplyStatus);

/**
 * The replies waiting for the venue's approval (and those already posted or
 * discarded). Approving posts the reply on Google after a confirmation;
 * discarding sends nothing.
 */
export function ApprovalsSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<VenueReplyStatus>(VenueReplyStatus.PendingApproval);
  const [approving, setApproving] = useState<ReviewReply | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const replies = useReviewReplies(venueId, status);
  const action = useVenueSmartAction('decideReviewReply', t('venueReputation.common.failed'));
  const list = replies.data ?? [];

  /** The reply left this list: drop it and say what happened. */
  const decided = (reply: ReviewReply, message: string) => {
    replies.setData(list.filter((each) => each.id !== reply.id));
    setDone(message);
  };
  const approve = async (reply: ReviewReply) => {
    const answer = await action.run(() =>
      graphqlRequest(
        VenueSmartReputationApproveReplyDocument,
        { venue_id: venueId, reply_id: reply.id },
        { auth: true },
      ),
    );
    setApproving(null);
    if (answer) decided(reply, t('venueReputation.approvals.approved'));
  };
  const reject = async (reply: ReviewReply) => {
    const answer = await action.run(() =>
      graphqlRequest(
        VenueSmartReputationRejectReplyDocument,
        { venue_id: venueId, reply_id: reply.id },
        { auth: true },
      ),
    );
    if (answer) decided(reply, t('venueReputation.approvals.rejected'));
  };

  return (
    <YStack gap={12}>
      <StatementChoice<VenueReplyStatus>
        testID="reputation-approvals-status"
        label={t('venueReputation.approvals.show')}
        options={STATUSES.map((value) => ({
          value,
          label: t(`venueReputation.approvals.status.${value}`),
        }))}
        value={status}
        onChange={(next) => {
          setDone(null);
          setStatus(next);
        }}
      />
      <DoneLine message={done} testID="reputation-approvals-done" />
      <ActionError message={action.error} testID="reputation-approvals-error" />
      <LoadStates state={replies} testID="reputation-approvals">
        {list.length === 0 ? (
          <HelpLine
            testID="reputation-approvals-empty"
            text={t('venueReputation.approvals.empty')}
          />
        ) : null}
        {list.map((reply) => (
          <ReplyCard
            key={reply.id}
            reply={reply}
            busy={action.busy}
            onApprove={() => setApproving(reply)}
            onReject={() => fireAndForget(reject(reply))}
          />
        ))}
      </LoadStates>
      {approving ? (
        <ConfirmDialog
          open
          testID="reputation-approve-confirm"
          title={t('venueReputation.approvals.approveTitle')}
          message={t('venueReputation.approvals.approveText')}
          confirmLabel={t('venueReputation.approvals.approve')}
          cancelLabel={t('venueReputation.common.cancel')}
          busy={action.busy}
          onConfirm={() => fireAndForget(approve(approving))}
          onCancel={() => setApproving(null)}
        />
      ) : null}
    </YStack>
  );
}
