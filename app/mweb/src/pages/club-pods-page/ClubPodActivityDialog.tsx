import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { CLUB_ADMIN_POD_AUDIT_LOGS } from '@duncit/pod-form';
import AuditChangesList from '../../components/club-admin/AuditChangesList';
import AuditEntryCard from '../../components/club-admin/AuditEntryCard';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import type { AuditEntry } from '../../components/club-admin/audit-entry';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  pod: { id: string; pod_title: string } | null;
  onClose: () => void;
}

interface BodyProps {
  entries: AuditEntry[];
  loading: boolean;
  error?: { message: string };
}

/** Spinner, error, nothing yet, or the trail — hoisted so it is not redefined. */
function ActivityBody({ entries, loading, error }: Readonly<BodyProps>) {
  const { t } = useTranslation();
  if (error) return <Alert data-testid="club-pod-activity-dialog-error" severity="error">{error.message}</Alert>;
  if (loading && entries.length === 0) return <CircularProgress aria-label={t('mweb.a11y.loading')} data-testid="club-pod-activity-dialog-loading" size={22} />;
  if (entries.length === 0) {
    return (
      <Typography data-testid="club-pod-activity-dialog-empty" variant="body2" sx={{ color: 'text.secondary' }}>
        {t('clubAdmin.pods.noActivity')}
      </Typography>
    );
  }
  return (
    <Stack divider={<Divider />}>
      {entries.map((entry) => (
        <AuditEntryCard key={entry.id} entry={entry}>
          <AuditChangesList changes={entry.changes} note={entry.note} />
        </AuditEntryCard>
      ))}
    </Stack>
  );
}

/**
 * The AI-monitored action trail of one pod — every edit, status change and
 * critical action with the verdict the monitor gave it. Same cards as the Pod
 * Monitoring page, so the two cannot drift.
 */
export default function ClubPodActivityDialog({ pod, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<any>(CLUB_ADMIN_POD_AUDIT_LOGS, {
    variables: { pod_doc_id: pod?.id },
    skip: !pod,
    fetchPolicy: 'cache-and-network',
  });
  const entries: AuditEntry[] = data?.clubAdminPodAuditLogs ?? [];

  return (
    <ResponsiveDialog
      testId="club-pod-activity-dialog"
      open={!!pod}
      onClose={onClose}
      title={pod ? t('clubAdmin.pods.activity', { vars: { title: pod.pod_title } }) : undefined}
      actions={
        <DuncitButton data-testid="club-pod-activity-dialog-dismiss" variant="outlined" color="inherit" fullWidth onClick={onClose}>
          {t('mweb.common.close')}
        </DuncitButton>
      }
    >
      {pod && <ActivityBody entries={entries} loading={loading} error={error} />}
    </ResponsiveDialog>
  );
}
