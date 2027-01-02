import { useQuery } from '@apollo/client/react';
import HistoryIcon from '@mui/icons-material/History';
import SendIcon from '@mui/icons-material/Send';
import SyncIcon from '@mui/icons-material/Sync';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useTranslation } from '@duncit/app-settings';
import { clubWaLogCaption, clubWaStatusCaption, type ClubWaView } from '@duncit/forms/schemas';
import { CLUB_WHATSAPP_LOG_TOTAL, CLUB_WHATSAPP_STATUS } from '../queries';
import HubList, { type HubRow } from './HubList';

interface Props {
  clubId: string;
  /** The update to followers opens only once the club's settings are read. */
  canWrite: boolean;
  onOpen: (view: ClubWaView) => void;
}

/** The hub's other doors: the preview, what is waiting, the update to followers and the log. */
export default function HubLinks({ clubId, canWrite, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const status = useQuery(CLUB_WHATSAPP_STATUS, { variables: { clubId }, fetchPolicy: 'cache-and-network' }).data?.clubWhatsappAutomationStatus;
  const log = useQuery(CLUB_WHATSAPP_LOG_TOTAL, { variables: { clubId, query: { page: 1, page_size: 1 } }, fetchPolicy: 'cache-and-network' }).data?.clubWhatsappCommunications;

  const write: HubRow = { view: 'write', icon: <SendIcon />, label: t('directory.clubs.whatsapp.message.title'), caption: t('directory.clubs.whatsapp.hub.onceADay') };
  const rows: HubRow[] = [
    { view: 'preview', icon: <VisibilityIcon />, label: t('directory.clubs.whatsapp.previewTitle'), caption: t('directory.clubs.whatsapp.sendTest') },
    { view: 'status', icon: <SyncIcon />, label: t('directory.clubs.whatsapp.statusTitle'), caption: status && clubWaStatusCaption(t, status) },
    ...(canWrite ? [write] : []),
    { view: 'log', icon: <HistoryIcon />, label: t('directory.clubs.whatsapp.logTitle'), caption: log && clubWaLogCaption(t, log.total) },
  ];
  return <HubList rows={rows} onOpen={onOpen} />;
}
