import { useMutation } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { SET_MY_BRAND_ACTIVE, type EcommBrandRow } from './queries';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  target: EcommBrandRow | null;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** Confirm + run the temporary deactivate/reactivate of an own brand. While
 * paused the brand and every one of its products are hidden from the shop;
 * placed orders are unaffected. Reports the outcome through onDone. */
export default function BrandPauseDialog({ target, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const [setBrandActive, activeState] = useMutation<any>(SET_MY_BRAND_ACTIVE);
  const activating = target ? target.is_active === false : false;
  const name = target?.brand_name || t('partners.ecommBrandPage.thisBrand');

  const confirm = async () => {
    if (!target) return;
    try {
      await setBrandActive({ variables: { brand_doc_id: target.id, active: activating } });
      onDone(t('partners.ecommBrandPage.visibilityUpdated'));
    } catch (toggleError) {
      onDone(parseApiError(toggleError));
    }
    onClose();
  };

  return (
    <Dialog open={Boolean(target)} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t(activating ? 'partners.ecommBrandPage.reactivateTitle' : 'partners.ecommBrandPage.pauseTitle')}</DialogTitle>
      <DialogContent>
        <Typography>
          {t(activating ? 'partners.ecommBrandPage.reactivateBody' : 'partners.ecommBrandPage.pauseBody', { vars: { name } })}
        </Typography>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton
          color={activating ? 'success' : 'warning'}
          variant="contained"
          disabled={activeState.loading}
          onClick={confirm}
        >
          {t(activating ? 'partners.ecommBrandPage.reactivateAction' : 'partners.ecommBrandPage.pauseAction')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
