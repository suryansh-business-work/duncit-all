import { CircularProgress, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { OTP_LENGTH } from './OtpBoxes';

interface Props {
  /** "To +91… on WhatsApp." — who the code is on its way to. */
  body: string;
}

const PLACEHOLDERS = Array.from({ length: OTP_LENGTH }, (_, position) => position);

/** The wait between asking for a code and the box that takes it. */
export default function SendingCode({ body }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid="sending-code" spacing={2} role="status" aria-busy="true">
      <Stack spacing={0.5}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 800 }}>
          {t('mweb.quickAuth.sendingTitle')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {body}
        </Typography>
      </Stack>
      <Stack aria-hidden direction="row" spacing={1}>
        {PLACEHOLDERS.map((position) => (
          <Skeleton key={position} variant="rounded" height={56} sx={{ flex: 1 }} />
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress size={18} aria-label={t('mweb.a11y.loading')} />
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('mweb.quickAuth.sendingHint')}
        </Typography>
      </Stack>
    </Stack>
  );
}
