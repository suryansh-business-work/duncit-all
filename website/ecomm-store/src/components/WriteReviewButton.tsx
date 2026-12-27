import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton } from '@duncit/buttons';

import { useStoreSession } from '../app/providers/SessionProvider';
import { SUBMIT_FEEDBACK } from '../graphql/product';
import { useStoreT } from '../i18n';
import { ReviewForm } from '../pages/product/review-form';
import { CircleButton } from './CircleButton';

/** "Write a review" of the store itself: signs the shopper in first, then opens the form. */
export function WriteReviewButton({ prominent = false }: Readonly<{ prominent?: boolean }>) {
  const { t } = useStoreT();
  const titleId = useId();
  const { signedIn, openSignIn } = useStoreSession();
  const [open, setOpen] = useState(false);
  const [submitFeedback] = useMutation(SUBMIT_FEEDBACK);
  return (
    <>
      <DuncitButton variant={prominent ? 'contained' : 'outlined'} size="large" onClick={signedIn ? () => setOpen(true) : openSignIn}>
        {t('ecommStore.home.writeReview')}
      </DuncitButton>
      <Dialog open={open && signedIn} onClose={() => setOpen(false)} aria-labelledby={titleId} fullWidth maxWidth="sm">
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pr: '12px' }}>
          <DialogTitle id={titleId}>{t('ecommStore.home.writeReview')}</DialogTitle>
          <CircleButton aria-label={t('ecommStore.reviews.close')} onClick={() => setOpen(false)}>
            <CloseIcon />
          </CircleButton>
        </Stack>
        <DialogContent>
          <Typography sx={{ mb: '16px' }}>{t('ecommStore.reviews.storeHint')}</Typography>
          <ReviewForm wordsRequired title={t('ecommStore.reviews.storeTitle')} onSave={({ rating, comment }) => submitFeedback({ variables: { input: { rating, comment } } })} />
        </DialogContent>
      </Dialog>
    </>
  );
}
