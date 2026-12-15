import { useCallback, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Tooltip } from '@mui/material';
import RestoreFromTrashIcon from '@mui/icons-material/RestoreFromTrash';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import RevokeForm from './revoke.form';
import { blockedMessage, blockingReason } from './revoke.messages';
import { POD_REVOKE_PREVIEW, REVOKE_POD_CANCELLATION, type PodRevokePreview } from './queries';
import type { RevokeValues } from './revoke.types';

interface Props {
  podId: string;
  podTitle: string;
}

/**
 * Reopens a cancelled pod — same id, link, likes and comments.
 *
 * Admin only: the server refuses everyone else, this button is only the way in.
 * Whether it may go ahead is the SERVER's answer (the same plan the mutation
 * runs on), re-asked with every replacement slot the admin picks, so the
 * dialog never shows a green light the mutation would then refuse.
 */
export default function RevokeCancellationAction({ podId, podTitle }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState('');
  const previewQuery = useQuery<{ podRevokePreview: PodRevokePreview }>(POD_REVOKE_PREVIEW, {
    variables: { id: podId, slot: slot || null },
    fetchPolicy: 'cache-and-network',
  });
  // The header chips and the timeline read the pod and its audit trail through
  // their OWN queries, and the reopen adds a RESTORE entry to the second one —
  // so the page is refreshed by name rather than by what the mutation returns.
  const [revoke, revokeState] = useMutation(REVOKE_POD_CANCELLATION, {
    refetchQueries: ['AdminPodDetail', 'AdminPodAuditTrail', 'AdminPodRevokePreview'],
    awaitRefetchQueries: true,
  });

  const preview = previewQuery.data?.podRevokePreview ?? previewQuery.previousData?.podRevokePreview ?? null;
  const reason = blockingReason(preview);
  // An empty title is how MUI is told to render no tooltip at all.
  const hint = preview && reason ? blockedMessage(preview, reason, t) : '';
  const onSlotChange = useCallback((next: string) => setSlot(next), []);

  const close = () => {
    setOpen(false);
    setSlot('');
  };

  const onSubmit = async ({ venue_slot_id }: RevokeValues) => {
    try {
      await revoke({ variables: { id: podId, slot: venue_slot_id || null } });
      close();
      notifySuccess(t('admin.pods.revokeCancellationDone'));
    } catch (e) {
      notifyError((e as Error).message);
    }
  };

  return (
    <>
      {/* The span carries the hover: a disabled MUI button fires no pointer
          events, so a tooltip on the button itself would never open. */}
      <Tooltip title={hint}>
        <span>
          <DuncitButton
            variant="outlined"
            color="warning"
            startIcon={<RestoreFromTrashIcon />}
            disabled={!preview || !!reason}
            onClick={() => setOpen(true)}
          >
            {t('admin.pods.revokeCancellation')}
          </DuncitButton>
        </span>
      </Tooltip>
      <RevokeForm
        open={open}
        podTitle={podTitle}
        preview={preview}
        checking={previewQuery.loading}
        saving={revokeState.loading}
        onClose={close}
        onSlotChange={onSlotChange}
        onSubmit={onSubmit}
      />
    </>
  );
}
