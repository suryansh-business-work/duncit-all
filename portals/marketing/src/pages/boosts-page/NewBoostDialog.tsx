import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { Alert, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import type { SocialBoostSetup, SocialBoostablePost } from '@duncit/gql-types';
import { parseApiError } from '@duncit/utils';
import { BoostPostForm, toBoostInput, type BoostFormValues } from '../../forms/boost-post';
import { CREATE_SOCIAL_BOOST, SOCIAL_BOOSTABLE_POSTS } from './queries';

interface Props {
  setup: SocialBoostSetup;
  onClose: () => void;
  /** The paused ad is made: its details open, where it is started. */
  onCreated: (id: string) => void;
  /** A refusal is kept as a failed boost, so the list has a new row either way. */
  onFailed: () => void;
}

export default function NewBoostDialog({ setup, onClose, onCreated, onFailed }: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  // One key per boost asked for: kept while no answer came back, so asking again cannot make a second ad.
  const requestId = useRef<string>(crypto.randomUUID());
  const posts = useQuery<{ socialBoostablePosts: SocialBoostablePost[] }>(SOCIAL_BOOSTABLE_POSTS, { fetchPolicy: 'network-only' });
  const [create, { loading }] = useMutation<{ createSocialBoost: { id: string } }>(CREATE_SOCIAL_BOOST);

  const submit = async (values: BoostFormValues) => {
    setError(null);
    try {
      const { data } = await create({ variables: { input: toBoostInput(values, requestId.current) } });
      notifySuccess(t('marketing.boosts.created'));
      onCreated(data!.createSocialBoost.id);
    } catch (failure) {
      if (CombinedGraphQLErrors.is(failure)) requestId.current = crypto.randomUUID();
      setError(parseApiError(failure));
      onFailed();
    }
  };

  const list = posts.data?.socialBoostablePosts;
  return (
    <Dialog open onClose={loading ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('marketing.boosts.boost')}</DialogTitle>
      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {posts.loading && <CircularProgress aria-label={t('marketing.boosts.boost')} />}
        {posts.error && <Alert severity="error">{parseApiError(posts.error)}</Alert>}
        {list?.length === 0 && <Alert severity="info">{t('marketing.boosts.noPosts')}</Alert>}
        {list && list.length > 0 && (
          <BoostPostForm posts={list} currency={setup.currency} dailyCap={setup.daily_cap} submitting={loading} onSubmit={submit} />
        )}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={loading}>
          {t('shell.common.close')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
