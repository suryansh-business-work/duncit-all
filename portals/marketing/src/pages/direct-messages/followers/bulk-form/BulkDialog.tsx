import { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, LinearProgress } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { QUEUE_SOCIAL_FOLLOWER_MESSAGES, SOCIAL_FOLLOWER_BULK_PREVIEW, type SocialFollowerBulkPreview } from '../queries';
import BulkMessageForm from './bulk-message.form';
import type { BulkMessageValues } from './bulk-message.types';

interface Props {
  /** The followers ticked in the list. */
  ids: readonly string[];
  onClose: () => void;
  onQueued: () => void;
}

/** One message to several followers: who it reaches is asked first, and again by the server when it is queued and before each message goes. */
export default function BulkDialog({ ids, onClose, onQueued }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const { data, error: previewError } = useQuery<{ socialFollowerBulkPreview: SocialFollowerBulkPreview }>(SOCIAL_FOLLOWER_BULK_PREVIEW, {
    variables: { follower_ids: ids },
    fetchPolicy: 'network-only',
  });
  const [queueMut, { loading }] = useMutation<{ queueSocialFollowerMessages: { batch_id: string; sendable: number } | null }>(QUEUE_SOCIAL_FOLLOWER_MESSAGES);

  const submit = async ({ text }: BulkMessageValues) => {
    setError(null);
    try {
      const { data: queued } = await queueMut({ variables: { input: { follower_ids: ids, text } } });
      notify(t('marketing.followers.bulkQueued', { vars: { count: queued?.queueSocialFollowerMessages?.sendable ?? 0 } }), 'success');
      onQueued();
      onClose();
    } catch (error_) {
      setError(parseApiError(error_));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="follower-bulk-dialog">
      <DialogTitle id={titleId}>{t('marketing.followers.bulkTitle', { count: ids.length })}</DialogTitle>
      <DialogContent>
        {previewError && <Alert severity="error">{parseApiError(previewError)}</Alert>}
        {!data && !previewError && <LinearProgress aria-label={t('marketing.followers.bulkChecking')} />}
        {data && <BulkMessageForm preview={data.socialFollowerBulkPreview} busy={loading} serverError={error} onSubmit={submit} onCancel={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
