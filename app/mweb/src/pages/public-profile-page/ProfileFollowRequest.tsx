import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { ANSWER_FOLLOW_REQUEST, REJECT_FOLLOW_REQUEST } from '../hosts-venues-page/queries';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** This person's OPEN ask to follow the viewer. */
  requestId: string;
  /** Re-read the profile once answered; the server is the authority. */
  onChanged: () => Promise<unknown>;
}

const BUTTON_SX = { flex: 1, minHeight: 44, borderRadius: 999 } as const;

/** An open ask to follow the viewer, on its own card above the profile.
 * Answering here and in the inbox act on the same FollowRequest. Native twin:
 * public-profile/ProfileFollowRequest. */
export default function ProfileFollowRequest({ requestId, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [accept] = useMutation(ANSWER_FOLLOW_REQUEST);
  const [reject] = useMutation(REJECT_FOLLOW_REQUEST);
  const [busy, setBusy] = useState(false);

  const answer = async (mutate: typeof accept) => {
    setBusy(true);
    try {
      await mutate({ variables: { request_id: requestId } });
      await onChanged();
    } finally {
      setBusy(false);
    }
  };
  const run = (mutate: typeof accept) => () =>
    fireAndForget(answer(mutate), logs.mWeb, 'ProfileFollowRequest', 'answer');

  return (
    <Stack data-testid="profile-follow-actions-inbound" spacing={1.5} sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {t('mweb.follow.wantsToFollowYou')}
      </Typography>
      <Stack direction="row" spacing={1}>
        <DuncitButton
          data-testid="profile-follow-request-deny"
          disabled={busy}
          onClick={run(reject)}
          sx={{ ...BUTTON_SX, bgcolor: 'var(--duncit-soft)', color: 'text.primary' }}
        >
          {t('mweb.follow.reject')}
        </DuncitButton>
        <DuncitButton
          data-testid="profile-follow-request-accept"
          variant="contained"
          disabled={busy}
          onClick={run(accept)}
          sx={BUTTON_SX}
        >
          {t('mweb.follow.accept')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
