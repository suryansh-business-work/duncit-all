import { useState } from 'react';
import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { HelpTip } from '@duncit/ui';
import { draftHoursLeft } from '@duncit/utils';
import { urlConfigs } from '../../config/url-configs';

interface DraftRow {
  id: string;
  pod_title?: string | null;
  expires_at?: string | null;
}

export const PARTNER_POD_DRAFTS = gql`
  query PartnerPodDrafts {
    myPodDrafts {
      id
      pod_title
      expires_at
    }
    publicAppSettings {
      draft_retention_days
    }
  }
`;

export const PARTNER_DELETE_POD_DRAFT = gql`
  mutation PartnerDeletePodDraft($draft_id: ID!) {
    deletePodDraft(draft_id: $draft_id)
  }
`;

/**
 * Pods started in Create a Pod (on the phone or the web) and not published yet,
 * each with the time it has left before the daily sweep deletes it, Continue
 * (opens it where it was started) and Delete — the same list mWeb and native
 * show on Draft Pods.
 */
export default function AutosavedDraftsCard() {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery<{ myPodDrafts: DraftRow[]; publicAppSettings?: { draft_retention_days: number } }>(
    PARTNER_POD_DRAFTS,
    { fetchPolicy: 'cache-and-network' },
  );
  const [remove, removing] = useMutation<{ deletePodDraft: boolean }>(PARTNER_DELETE_POD_DRAFT);
  const [target, setTarget] = useState<DraftRow | null>(null);
  const [failed, setFailed] = useState(false);
  const drafts = data?.myPodDrafts ?? [];
  const days = data?.publicAppSettings?.draft_retention_days;

  const confirmDelete = async () => {
    if (!target) return;
    try {
      const res = await remove({ variables: { draft_id: target.id } });
      if (res.data?.deletePodDraft !== true) throw new Error('deletePodDraft did not confirm the delete');
      setTarget(null);
      setFailed(false);
      await refetch();
    } catch (deleteError) {
      logs.portal['partners-app'].warn('AutosavedDraftsCard', 'deleteDraft', { error: deleteError });
      setFailed(true);
    }
  };

  return (
    <Stack spacing={1} data-testid="autosaved-drafts">
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <Typography variant="overline" component="h2" sx={{ color: 'text.secondary' }}>
          {t('studioMenu.pods.autosaved')}
        </Typography>
        {typeof days === 'number' ? (
          <HelpTip title={t('studioMenu.pods.draftRuleInfo', { vars: { days } })} label={t('studioMenu.pods.draftRuleLabel')} />
        ) : null}
      </Stack>
      {error ? <Alert severity="error">{t('studioMenu.pods.loadFailed')}</Alert> : null}
      {failed ? <Alert severity="error">{t('studioMenu.pods.deleteDraftFailed')}</Alert> : null}
      <Card variant="outlined">
        {drafts.length === 0 ? (
          <Typography sx={{ p: 2, color: 'text.secondary' }} data-testid="autosaved-drafts-empty">
            {t('studioMenu.pods.emptySaved')}
          </Typography>
        ) : (
          <List disablePadding>
            {drafts.map((draft, index) => (
              <ListItem key={draft.id} divider={index < drafts.length - 1} data-testid={`autosaved-draft-${draft.id}`}>
                <ListItemText primary={draft.pod_title || t('studioMenu.pods.untitled')} />
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Chip size="small" color="warning" variant="outlined" label={t('studioMenu.pods.hoursLeft', { vars: { hours: draftHoursLeft(draft) } })} />
                  <DuncitButton size="small" variant="outlined" href={`${urlConfigs.mwebUrl}/create-pod/${encodeURIComponent(draft.id)}`} target="_blank" rel="noopener noreferrer">
                    {t('studioMenu.pods.continueDraft')}
                  </DuncitButton>
                  <DuncitButton size="small" color="error" onClick={() => setTarget(draft)} data-testid={`autosaved-draft-delete-${draft.id}`}>
                    {t('studioMenu.pods.deleteDraft')}
                  </DuncitButton>
                </Stack>
              </ListItem>
            ))}
          </List>
        )}
      </Card>
      <ConfirmDialog
        open={target !== null}
        title={t('studioMenu.pods.deleteDraftTitle')}
        message={target?.pod_title || t('studioMenu.pods.untitled')}
        destructive
        busy={removing.loading}
        onConfirm={() => {
          confirmDelete().catch((confirmError: unknown) =>
            logs.portal['partners-app'].error('AutosavedDraftsCard', 'confirmDelete', { error: confirmError }),
          );
        }}
        onCancel={() => setTarget(null)}
      />
    </Stack>
  );
}
