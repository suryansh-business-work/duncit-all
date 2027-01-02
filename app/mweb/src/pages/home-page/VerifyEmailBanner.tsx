import { ButtonBase, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';

/** Home's nudge to verify the account email, on a surface card under the
 * stories. Tapping opens the profile's verification. Native twin:
 * components/home/VerifyEmailBanner. */
export default function VerifyEmailBanner({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const { t } = useTranslation();
  return (
    <ButtonBase
      data-testid="verify-email-banner"
      onClick={onOpen}
      sx={{ ...SURFACE_SX, width: '100%', justifyContent: 'flex-start', gap: 1.5, px: 2, py: 1.5, textAlign: 'left' }}
    >
      <MarkEmailUnreadIcon aria-hidden sx={{ fontSize: 20, color: 'accent.main' }} />
      <Typography component="span" sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600 }}>
        {t('mweb.home.verifyYourEmail')}
      </Typography>
      <ChevronRightIcon aria-hidden sx={{ fontSize: 20, color: 'text.secondary' }} />
    </ButtonBase>
  );
}
