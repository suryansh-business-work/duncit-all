import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import StopIcon from '@mui/icons-material/Stop';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import type { CommissionOffer, OfferStatus } from '../queries';

interface Props {
  offer: CommissionOffer;
  busy: boolean;
  onMove: (status: OfferStatus, done: string) => unknown;
  onDelete: () => unknown;
}

/**
 * What can be done with the campaign next. Publishing tells every member at
 * once and ending cannot be undone, so both ask first.
 */
export default function OfferActions({ offer, busy, onMove, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const cancelLabel = t('loyalty.commissionOffers.cancel');
  if (offer.status === 'ENDED') return null;

  const publish = async () => {
    const ok = await confirm({
      title: t('loyalty.commissionOffers.publishTitle'),
      message: t('loyalty.commissionOffers.publishBody', { vars: { count: offer.members_count } }),
      confirmLabel: t('loyalty.commissionOffers.publishCta'),
      cancelLabel,
    });
    if (ok) onMove('ACTIVE', t('loyalty.commissionOffers.published'));
  };
  const end = async () => {
    const ok = await confirm({
      title: t('loyalty.commissionOffers.endTitle'),
      message: t('loyalty.commissionOffers.endBody'),
      confirmLabel: t('loyalty.commissionOffers.endCta'),
      cancelLabel,
      destructive: true,
    });
    if (ok) onMove('ENDED', t('loyalty.commissionOffers.endedDone'));
  };
  const remove = async () => {
    const ok = await confirm({
      title: t('loyalty.commissionOffers.deleteTitle'),
      message: t('loyalty.commissionOffers.deleteBody'),
      confirmLabel: t('loyalty.commissionOffers.deleteCta'),
      cancelLabel,
      destructive: true,
    });
    if (ok) onDelete();
  };

  if (offer.status === 'DRAFT') {
    return (
      <>
        <DuncitButton variant="outlined" color="error" startIcon={<DeleteIcon />} disabled={busy} onClick={remove} data-testid="offer-delete">
          {t('loyalty.commissionOffers.deleteCta')}
        </DuncitButton>
        <DuncitButton variant="contained" startIcon={<PlayArrowIcon />} disabled={busy} onClick={publish} data-testid="offer-publish">
          {t('loyalty.commissionOffers.publishCta')}
        </DuncitButton>
      </>
    );
  }
  return (
    <>
      {offer.status === 'ACTIVE' ? (
        <DuncitButton
          variant="outlined"
          startIcon={<PauseIcon />}
          disabled={busy}
          onClick={() => onMove('PAUSED', t('loyalty.commissionOffers.pausedDone'))}
          data-testid="offer-pause"
        >
          {t('loyalty.commissionOffers.pauseCta')}
        </DuncitButton>
      ) : (
        <DuncitButton
          variant="contained"
          startIcon={<PlayArrowIcon />}
          disabled={busy}
          onClick={() => onMove('ACTIVE', t('loyalty.commissionOffers.resumedDone'))}
          data-testid="offer-resume"
        >
          {t('loyalty.commissionOffers.resumeCta')}
        </DuncitButton>
      )}
      <DuncitButton variant="outlined" color="error" startIcon={<StopIcon />} disabled={busy} onClick={end} data-testid="offer-end">
        {t('loyalty.commissionOffers.endCta')}
      </DuncitButton>
    </>
  );
}
