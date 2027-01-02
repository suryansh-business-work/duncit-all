import { bookingPrivacyCopy, payTotalNote } from '@duncit/i18n';
import { Link, Stack, Typography } from '@mui/material';
import { useBrandingAssets } from '../../hooks/useBrandingAssets';
import { useTranslation } from '../../i18n/useTranslation';
import GrievanceContact from './GrievanceContact';

/** The last lines above a pod booking's Pay button. Twin of the app's. */
export default function CheckoutDisclosures({ gstCharged }: Readonly<{ gstCharged: boolean }>) {
  const { t } = useTranslation();
  const { privacyUrl } = useBrandingAssets();
  const privacy = bookingPrivacyCopy(t);
  return (
    <Stack spacing={1} data-testid="pay-disclosures">
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="pay-privacy">
        {privacy.text}{' '}
        <Link href={privacyUrl} target="_blank" rel="noopener" data-testid="pay-privacy-link">
          {privacy.link}
        </Link>
      </Typography>
      <GrievanceContact withLink />
      <Typography variant="body2" sx={{ fontWeight: 600 }} data-testid="pay-total-note">
        {payTotalNote(t, gstCharged)}
      </Typography>
    </Stack>
  );
}
