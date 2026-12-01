import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { IMPORT_SOCIAL_FOLLOWERS, type ImportSocialFollowersInput, type SocialFollowerAccount, type SocialFollowerRead } from '../queries';
import FollowerFileForm from './follower-file.form';

interface Props {
  accounts: readonly SocialFollowerAccount[];
  /** The account whose card it was opened from. */
  accountId: string;
  onClose: () => void;
  onAdded: () => void;
}

/** Followers from a file. A refusal stays in the dialog, with the file still chosen. */
export default function ImportDialog({ accounts, accountId, onClose, onAdded }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [importMut, { loading }] = useMutation<{ importSocialFollowers: Pick<SocialFollowerRead, 'id' | 'found' | 'added'> | null }>(IMPORT_SOCIAL_FOLLOWERS);

  const submit = async (input: ImportSocialFollowersInput) => {
    setError(null);
    try {
      const { data } = await importMut({ variables: { input } });
      const read = data?.importSocialFollowers;
      notify(t('marketing.followers.fileAdded', { vars: { added: (read?.added ?? 0).toLocaleString(locale), found: (read?.found ?? 0).toLocaleString(locale) } }), 'success');
      onAdded();
      onClose();
    } catch (error_) {
      setError(parseApiError(error_));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="follower-file-dialog">
      <DialogTitle id={titleId}>{t('marketing.followers.fileTitle')}</DialogTitle>
      <DialogContent>
        <FollowerFileForm
          // YouTube's list is read from YouTube: a file has nothing to add to it.
          accounts={accounts.filter((account) => account.platform !== 'YOUTUBE')}
          accountId={accountId}
          busy={loading}
          serverError={error}
          onSubmit={submit}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
