import { CircularProgress, Tooltip } from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { DuncitRoundButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import PageBackHeader, { ROUND_HEADER_BUTTON_SX } from './PageBackHeader';

interface Props {
  /** At an external venue no slot is requested: the pod is with Duncit for review.
   * Undefined until the pod is loaded, and the header has no title till then. */
  external?: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}

/** Back · title · refresh. The venue decides elsewhere, so the refresh button is
 * the host's way to ask again without leaving the page. Native twin: the same
 * three controls on the PodPending stack screen's back bar (rule 27). */
export default function PodPendingHeader({ external, refreshing, onRefresh }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleKey = external ? 'mweb.hostVenue.pendingHeader' : 'mweb.podPending.title';

  return (
    <PageBackHeader
      title={external === undefined ? '' : t(titleKey)}
      backLabel={t('mweb.common.goBack')}
      action={
        <Tooltip title={t('mweb.podPending.refresh')}>
          <span>
            <DuncitRoundButton
              disabled={refreshing}
              aria-label={t('mweb.podPending.refresh')}
              data-testid="pod-pending-refresh"
              onClick={onRefresh}
              sx={ROUND_HEADER_BUTTON_SX}
            >
              {refreshing ? <CircularProgress size={18} /> : <RefreshRoundedIcon />}
            </DuncitRoundButton>
          </span>
        </Tooltip>
      }
    />
  );
}
