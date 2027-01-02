import CalculateRoundedIcon from '@mui/icons-material/CalculateRounded';
import { DuncitIconButton } from '@duncit/buttons';
import type { AutoPodLabels } from '@duncit/utils';

export interface AutoPodEarningsButtonProps {
  labels: AutoPodLabels;
  onClick: () => void;
}

/**
 * "View Potential Earnings" — the one control that opens a card's calculator,
 * written once so the venue's queue and the host's cannot drift on its wording
 * or its place beside the card's earnings line.
 */
export function AutoPodEarningsButton({ labels, onClick }: Readonly<AutoPodEarningsButtonProps>) {
  return (
    <DuncitIconButton
      aria-label={labels.viewEarningsCta}
      onClick={onClick}
      color="primary"
      data-testid="auto-pod-view-earnings"
    >
      <CalculateRoundedIcon />
    </DuncitIconButton>
  );
}
