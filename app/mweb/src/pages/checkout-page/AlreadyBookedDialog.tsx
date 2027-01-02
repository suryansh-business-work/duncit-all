import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  onClose: () => void;
  onHistory: () => void;
}

/** Turns the ALREADY_BOOKED conflict into a useful next step instead of a raw
 * GraphQL error on the payment form. */
export default function AlreadyBookedDialog({ open, onClose, onHistory }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog
      testId="already-booked-dialog"
      maxWidth="xs"
      open={open}
      title={t('mweb.checkout.alreadyBookedTitle')}
      onClose={onClose}
    >
      <Stack spacing={1.25} sx={{ pb: 1 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', pb: 0.75 }}>
          {t('mweb.checkout.alreadyBookedMessage')}
        </Typography>
        <DuncitButton
          variant="contained"
          fullWidth
          onClick={onHistory}
          data-testid="already-booked-history"
          sx={{ minHeight: 48 }}
        >
          {t('mweb.checkout.alreadyBookedHistory')}
        </DuncitButton>
        <DuncitButton
          fullWidth
          onClick={onClose}
          data-testid="already-booked-stay"
          sx={{
            minHeight: 48,
            borderRadius: 999,
            color: 'text.primary',
            bgcolor: 'var(--duncit-soft)',
          }}
        >
          {t('mweb.checkout.alreadyBookedStay')}
        </DuncitButton>
      </Stack>
    </ResponsiveDialog>
  );
}
