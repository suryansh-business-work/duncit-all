import { Stack } from '@mui/material';
import DraftRow from './DraftRow';
import GroupLabel from '../host-manage-page/GroupLabel';
import RowGroup from '../host-manage-page/RowGroup';
import { useTranslation } from '../../i18n/useTranslation';
import type { DraftRowData } from './drafts';

interface ExpiringDraftsPanelProps {
  drafts: DraftRowData[];
  onDelete: (id: string) => void;
}

/**
 * The card that leads the drafts list: every draft the retention
 * sweep deletes within the next 24 hours, soonest first, so the host sees what
 * they are about to lose before anything else.
 */
export default function ExpiringDraftsPanel({
  drafts,
  onDelete,
}: Readonly<ExpiringDraftsPanelProps>) {
  const { t } = useTranslation();

  return (
    <Stack spacing={1}>
      <GroupLabel text={`${t('mweb.hostManage.draftsExpiringSoon')} (${drafts.length})`} />
      <RowGroup testId="drafts-expiring-panel">
        {drafts.map((draft) => (
          <DraftRow key={draft.id} draft={draft} expiring onDelete={onDelete} />
        ))}
      </RowGroup>
    </Stack>
  );
}
