import { Stack, Typography } from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import RateReviewIcon from '@mui/icons-material/RateReviewOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** Google's own review page for the venue, or null while the venue has not added it. */
  googleReviewUrl: string | null | undefined;
  /** Signed out, the Duncit button says it asks to sign in first. */
  signedIn: boolean;
  onGoogle: (url: string) => void;
  onFeedback: () => void;
}

/**
 * The two choices a review QR offers, the same to every scanner: Google's own
 * review page and Duncit feedback. Nobody is steered to one or kept from the
 * other, and no Google rating is shown here.
 */
export default function ReviewChoices({ googleReviewUrl, signedIn, onGoogle, onFeedback }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} data-testid="review-choices">
      <Stack spacing={0.75}>
        <DuncitButton
          variant="contained"
          fullWidth
          startIcon={<GoogleIcon />}
          disabled={!googleReviewUrl}
          onClick={googleReviewUrl ? () => onGoogle(googleReviewUrl) : undefined}
          aria-describedby="review-google-hint"
          data-testid="review-google"
        >
          {t('venueFeedback.landing.google')}
        </DuncitButton>
        <Typography id="review-google-hint" variant="caption" sx={{ color: 'text.secondary' }} data-testid="review-google-hint">
          {t(googleReviewUrl ? 'venueFeedback.landing.googleHint' : 'venueFeedback.landing.noGoogle')}
        </Typography>
      </Stack>
      <Stack spacing={0.75}>
        <DuncitButton
          variant="outlined"
          fullWidth
          startIcon={<RateReviewIcon />}
          onClick={onFeedback}
          aria-describedby="review-feedback-hint"
          data-testid="review-feedback"
        >
          {t('venueFeedback.landing.duncit')}
        </DuncitButton>
        <Typography id="review-feedback-hint" variant="caption" sx={{ color: 'text.secondary' }} data-testid="review-feedback-hint">
          {t(signedIn ? 'venueFeedback.landing.duncitHint' : 'venueFeedback.landing.signIn')}
        </Typography>
      </Stack>
    </Stack>
  );
}
