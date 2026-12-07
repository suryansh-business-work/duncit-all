import EditIcon from '@mui/icons-material/Edit';
import InboxIcon from '@mui/icons-material/Inbox';
import InsightsIcon from '@mui/icons-material/Insights';
import ShareIcon from '@mui/icons-material/Share';
import LinkIcon from '@mui/icons-material/Link';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import PublishIcon from '@mui/icons-material/Publish';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import EditNoteIcon from '@mui/icons-material/EditNote';
import DeleteIcon from '@mui/icons-material/Delete';
import type { RowMenuItem } from '@duncit/table';
import type { Translate } from '../labels';
import type { ExternalSurveyRow } from '../queries';
import type { SurveyHandlers } from './useSurveyActions';

const K = 'externalSurveys.list';

/** The status moves a survey in this state can make: publish a draft, close a live one, reopen or redraft a closed one. */
function statusItems(row: ExternalSurveyRow, actions: SurveyHandlers, t: Translate): RowMenuItem[] {
  const publish = { key: 'publish', label: t(`${K}.publish`), icon: <PublishIcon fontSize="small" />, onClick: () => actions.changeStatus(row, 'PUBLISHED') };
  const toDraft = { key: 'draft', label: t(`${K}.backToDraft`), icon: <EditNoteIcon fontSize="small" />, onClick: () => actions.changeStatus(row, 'DRAFT') };
  if (row.status === 'DRAFT') return [publish];
  if (row.status === 'PUBLISHED') {
    return [{ key: 'close', label: t(`${K}.close`), icon: <StopCircleIcon fontSize="small" />, onClick: () => actions.changeStatus(row, 'CLOSED') }];
  }
  return [{ ...publish, label: t(`${K}.reopen`) }, toDraft];
}

/** Every entry of one row's menu, in reading order. */
export function surveyRowMenu(row: ExternalSurveyRow, actions: SurveyHandlers, t: Translate): RowMenuItem[] {
  return [
    { key: 'edit', label: t('shell.common.edit'), icon: <EditIcon fontSize="small" />, onClick: () => actions.open(row, 'edit') },
    { key: 'responses', label: t(`${K}.responses`), icon: <InboxIcon fontSize="small" />, onClick: () => actions.open(row, 'responses') },
    { key: 'insights', label: t(`${K}.insights`), icon: <InsightsIcon fontSize="small" />, onClick: () => actions.open(row, 'insights') },
    { key: 'share', label: t(`${K}.share`), icon: <ShareIcon fontSize="small" />, onClick: () => actions.openShare(row) },
    { key: 'copy', label: t(`${K}.copyLink`), icon: <LinkIcon fontSize="small" />, onClick: () => actions.copyLink(row) },
    { key: 'duplicate', label: t(`${K}.duplicate`), icon: <ContentCopyIcon fontSize="small" />, onClick: () => actions.duplicateSurvey(row) },
    ...statusItems(row, actions, t),
    { key: 'delete', label: t('shell.common.delete'), icon: <DeleteIcon fontSize="small" />, destructive: true, onClick: () => actions.deleteSurvey(row) },
  ];
}
