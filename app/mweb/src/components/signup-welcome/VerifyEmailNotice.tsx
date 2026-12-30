import { useState } from 'react';
import CloseIcon from '@mui/icons-material/Close';
import { Alert, Dialog, DialogContent, DialogTitle, IconButton, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import EmailVerificationForm from '../../pages/profile-page/email-verification-form';

/**
 * A new account made with an email address: it is in, and this asks it to
 * verify the address when it likes. Nothing waits for it. RN twin:
 * app/mobile-app/src/components/signup-welcome/VerifyEmailNotice.
 */
export default function VerifyEmailNotice({ email }: Readonly<{ email: string }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Alert severity="success" data-testid="verify-email-done" role="status">
        {t('mweb.common.emailVerified')}
      </Alert>
    );
  }

  const verified = () => {
    setOpen(false);
    setDone(true);
  };

  return (
    <Stack
      data-testid="verify-email-notice"
      spacing={1}
      sx={{ p: 2, borderRadius: `${radii.lg}px`, bgcolor: 'action.hover', alignItems: 'flex-start' }}
    >
      <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
        {t('mweb.quickAuth.verifyNoticeTitle')}
      </Typography>
      <Typography variant="body2">{t('mweb.quickAuth.verifyNoticeBody', { vars: { email } })}</Typography>
      <DuncitButton data-testid="verify-email-action" variant="outlined" onClick={() => setOpen(true)}>
        {t('mweb.quickAuth.verifyNoticeAction')}
      </DuncitButton>
      <Dialog
        data-testid="verify-email-dialog"
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="xs"
        aria-labelledby="verify-email-dialog-title"
      >
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pr: 1 }}>
          <DialogTitle id="verify-email-dialog-title">{t('mweb.quickAuth.verifyNoticeTitle')}</DialogTitle>
          <IconButton aria-label={t('mweb.auth.close')} onClick={() => setOpen(false)}>
            <CloseIcon />
          </IconButton>
        </Stack>
        <DialogContent dividers>
          <EmailVerificationForm email={email} verified={false} onVerified={verified} autoSend />
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
