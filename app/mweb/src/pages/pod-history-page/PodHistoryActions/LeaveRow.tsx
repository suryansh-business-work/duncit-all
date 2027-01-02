import { Box, Stack, Typography } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import ReplayIcon from '@mui/icons-material/Replay';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../../i18n/useTranslation';
import BackoutButton from './BackoutButton';
import CancelSpotButton from './CancelSpotButton';

export interface LeaveRowProps {
  joined: boolean;
  canBackout: boolean;
  backoutMaxed: boolean;
  backingOut: boolean;
  onBackout: () => void;
  canCancelSpot: boolean;
  cancelSpotMaxed: boolean;
  cancellingSpot: boolean;
  onCancelSpot?: () => void;
  canRejoin: boolean;
  rejoining: boolean;
  onRejoin: () => void;
  showRefundState: boolean;
  refundLabel: string;
  onShowRefundStatus: () => void;
}

/** "Can't make it?" with the way out, and what follows one: the way back in and
 * where the refund stands. Native twin: LeaveRow. */
export default function LeaveRow(props: Readonly<LeaveRowProps>) {
  const { t } = useTranslation();
  const { joined, canBackout, canCancelSpot, canRejoin, showRefundState } = props;
  if (!canBackout && !canCancelSpot && !canRejoin && !showRefundState) return null;

  return (
    <Stack sx={{ gap: `${spacing.md}px` }}>
      {(canBackout || canCancelSpot) && (
        <Stack direction="row" sx={{ gap: `${spacing.lg}px`, alignItems: 'center' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 15 }}>{t('mweb.podHistory.cantMakeIt')}</Typography>
            {canBackout && (
              <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
                {t('mweb.podHistory.cantMakeItBody')}
              </Typography>
            )}
          </Box>
          {canBackout && (
            <BackoutButton
              disabled={!joined || props.backingOut}
              maxed={props.backoutMaxed}
              label={props.backingOut ? t('mweb.podHistory.backingOut') : t('mweb.podHistory.backoutPod')}
              onBackout={props.onBackout}
            />
          )}
          {canCancelSpot && (
            <CancelSpotButton
              disabled={!joined || props.cancellingSpot}
              maxed={props.cancelSpotMaxed}
              label={props.cancellingSpot ? t('mweb.podHistory.cancellingSpot') : t('mweb.podHistory.cancelSpot')}
              onCancelSpot={props.onCancelSpot}
            />
          )}
        </Stack>
      )}
      {canRejoin && (
        <DuncitButton
          onClick={props.onRejoin}
          disabled={props.rejoining}
          color="success"
          variant="contained"
          startIcon={<ReplayIcon />}
          data-testid="ph-rejoin"
        >
          {props.rejoining ? t('mweb.podHistory.rejoining') : t('mweb.podHistory.rejoinPod')}
        </DuncitButton>
      )}
      {showRefundState && (
        <DuncitButton
          variant="outlined"
          startIcon={<ReceiptLongIcon />}
          onClick={props.onShowRefundStatus}
          data-testid="ph-refund"
        >
          {t('mweb.podHistory.refundChip', {
            vars: { status: props.refundLabel },
          })}
        </DuncitButton>
      )}
    </Stack>
  );
}
