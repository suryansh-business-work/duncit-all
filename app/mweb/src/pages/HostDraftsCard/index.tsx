import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack, Typography, alpha } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { splitDraftsByExpiry } from '@duncit/utils';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useDraftRetentionDays } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import GroupLabel from '../host-manage-page/GroupLabel';
import RowGroup from '../host-manage-page/RowGroup';
import DraftRow from './DraftRow';
import ExpiringDraftsPanel from './ExpiringDraftsPanel';
import { DELETE_POD_DRAFT, MY_POD_DRAFTS, type DraftRowData } from './drafts';
import { fireAndForget, logs } from '@duncit/logs';
import { notifyError } from '../../components/notify';

/**
 * Resumable Create Pod drafts for the signed-in host. Drafts the retention
 * sweep deletes within the next 24 hours are lifted out of the list into the
 * warning panel at the top; the rest follow in their normal order.
 */
export default function HostDraftsCard() {
  const { t } = useTranslation();
  const { data, loading, refetch } = useQuery<any>(MY_POD_DRAFTS, { fetchPolicy: 'cache-and-network' });
  const [deleteMut, { loading: deleting }] = useMutation<any>(DELETE_POD_DRAFT);
  const [target, setTarget] = useState<string | null>(null);
  const retentionDays = useDraftRetentionDays();
  const drafts: DraftRowData[] = data?.myPodDrafts ?? [];

  const confirmDelete = async () => {
    if (!target) return;
    try {
      const res = await deleteMut({ variables: { draft_id: target } });
      if (res.data?.deletePodDraft !== true) throw new Error('deletePodDraft did not confirm the delete');
      setTarget(null);
      await refetch();
    } catch (error) {
      // The dialog stays open to retry — unless the fresh list shows the draft is already gone.
      logs.mWeb.warn('HostDraftsCard', 'deleteDraft', { error });
      notifyError(t('mweb.hostManage.draftDeleteFailed'));
      const fresh = await refetch();
      if (!fresh.data?.myPodDrafts?.some((d: DraftRowData) => d.id === target)) setTarget(null);
    }
  };

  if (loading && !data) return null;
  if (drafts.length === 0) return null;

  const { expiring, rest } = splitDraftsByExpiry(drafts);

  return (
    <Stack spacing={1.5} data-testid="host-drafts-card">
      <Stack
        direction="row"
        spacing={1.5}
        sx={(theme) => ({ alignItems: 'flex-start', p: 2, borderRadius: 2, bgcolor: alpha(theme.palette.warning.main, 0.12) })}
        data-testid="draft-retention-note"
      >
        <InfoOutlinedIcon sx={{ fontSize: 20, color: 'warning.main' }} />
        <Typography sx={{ fontSize: 13 }}>
          {t('mweb.hostManage.draftRetentionNote', { vars: { days: retentionDays } })}
        </Typography>
      </Stack>
      {expiring.length > 0 ? (
        <ExpiringDraftsPanel drafts={expiring} onDelete={setTarget} />
      ) : null}
      {rest.length > 0 ? (
        <GroupLabel
          text={`${t(expiring.length > 0 ? 'mweb.hostManage.otherDrafts' : 'mweb.hostManage.draftPods')} (${rest.length})`}
        />
      ) : null}
      {rest.length > 0 ? (
        <RowGroup testId="host-drafts-rest">
          {rest.map((draft) => (
            <DraftRow key={draft.id} draft={draft} expiring={false} onDelete={setTarget} />
          ))}
        </RowGroup>
      ) : null}
      <ConfirmDialog
        testId="draft-delete"
        open={!!target}
        title={t('mweb.common.deleteDraft')}
        message={t('mweb.common.thisInProgressPodWillBe')}
        confirmLabel={t('mweb.common.delete')}
        destructive
        busy={deleting}
        onConfirm={() => fireAndForget(confirmDelete(), logs.mWeb, 'HostDraftsCard', 'confirmDelete')}
        onClose={() => setTarget(null)}
      />
    </Stack>
  );
}
