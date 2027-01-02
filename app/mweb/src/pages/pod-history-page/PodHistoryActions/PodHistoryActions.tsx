import { Alert, Stack } from '@mui/material';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import GroupsIcon from '@mui/icons-material/Groups';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { spacing } from '@duncit/auth-tokens';
import { useTranslation } from '../../../i18n/useTranslation';
import type { PodHistoryItem } from '../queries';
import ActionTile from './ActionTile';

interface Props {
  item: PodHistoryItem;
  isDeleted: boolean;
  podDetailsPath: string;
  supportPath: string;
  /** Set once the pod has happened: the photos of it. */
  photosPath?: string;
  ticketLoading: boolean;
  invoiceLoading: boolean;
  onDownloadTicket: () => void;
  onDownloadInvoice: () => void;
}

/**
 * The shortcuts under a booking. A removed pod keeps only its invoice and help;
 * the way out of a booking is LeaveRow's.
 */
export default function PodHistoryActions({
  item,
  isDeleted,
  podDetailsPath,
  supportPath,
  photosPath,
  ticketLoading,
  invoiceLoading,
  onDownloadTicket,
  onDownloadInvoice,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // The file holds the invoice only when something was paid (a free pod's is the ticket alone).
  const ticketName = item.payment_id ? t('mweb.ticket.download') : t('mweb.ticket.downloadTicketOnly');

  return (
    <>
      {isDeleted && (
        <Alert severity="info" data-testid="ph-deleted-notice">
          {t('mweb.podHistory.podRemovedNotice')}
        </Alert>
      )}
      <Stack direction="row" data-testid="pod-history-actions" sx={{ gap: `${spacing.sm}px`, alignItems: 'stretch' }}>
        {/* Shown-and-disabled rather than hidden, matching native: the same
            booking used to offer this control on one surface and not the other,
            which also made the tour one step shorter on mWeb. */}
        {!isDeleted && (
          <ActionTile
            testId="ph-ticket"
            tour="booking-ticket"
            icon={<FileDownloadIcon />}
            label={ticketLoading ? t('mweb.ticket.downloading') : t('mweb.podHistory.ticketShort')}
            ariaLabel={ticketLoading ? undefined : ticketName}
            disabled={item.status !== 'JOINED' || ticketLoading}
            onClick={onDownloadTicket}
          />
        )}
        {!isDeleted && photosPath && (
          <ActionTile
            testId="ph-photos"
            icon={<PhotoLibraryIcon />}
            label={t('mweb.podHistory.photos')}
            to={photosPath}
          />
        )}
        <ActionTile
          testId="ph-invoice"
          icon={<ReceiptLongIcon />}
          label={invoiceLoading ? t('mweb.podHistory.downloading') : t('mweb.podHistory.invoice')}
          disabled={!item.payment_id || invoiceLoading}
          onClick={onDownloadInvoice}
        />
        {!isDeleted && (
          <ActionTile
            testId="ph-pod-details"
            icon={<GroupsIcon />}
            label={t('mweb.podHistory.podPage')}
            to={podDetailsPath || '#'}
            disabled={!podDetailsPath}
          />
        )}
        <ActionTile
          testId="ph-support"
          icon={<SupportAgentIcon />}
          label={t('mweb.podHistory.supportShort')}
          to={supportPath}
        />
      </Stack>
    </>
  );
}
