import { useMutation } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { listingPauseDialog } from '@duncit/forms/schemas';
import type { ListingNotice } from './listings.types';
import { SET_LISTING_ACTIVE, type ProductListingRow } from './queries';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  target: ProductListingRow | null;
  onClose: () => void;
  onDone: (outcome: ListingNotice) => void;
}

/** Confirm + run the temporary deactivate/reactivate of an own listing. While
 * paused the product is hidden from the shop everywhere; placed orders are
 * unaffected. Reports the outcome (success or API error) through onDone. */
export default function ListingPauseDialog({ target, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const [setListingActive, activeState] = useMutation<any>(SET_LISTING_ACTIVE);
  const copy = target ? listingPauseDialog(t, target) : null;

  const confirm = async () => {
    if (!target || !copy) return;
    try {
      await setListingActive({ variables: { product_doc_id: target.id, active: copy.activating } });
      onDone({ tone: 'success', text: t('partners.listProductsPage.visibilityUpdated') });
    } catch (toggleError) {
      onDone({ tone: 'error', text: parseApiError(toggleError) });
    }
    onClose();
  };

  return (
    <Dialog open={Boolean(target)} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{copy?.title}</DialogTitle>
      <DialogContent>
        <Typography>{copy?.message}</Typography>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton
          color={copy?.activating ? 'success' : 'warning'}
          variant="contained"
          disabled={activeState.loading}
          onClick={confirm}
        >
          {copy?.confirmLabel}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
