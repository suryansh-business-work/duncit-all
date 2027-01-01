import { Stack, Typography } from '@mui/material';
import { HelpTip } from '@duncit/ui';
import HostDraftsCard from '../HostDraftsCard';
import HostPodRow from '../host-manage-page/HostPodRow';
import { useDraftRetentionDays } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import HostPodsTabPage from './HostPodsTabPage';

/** The draft rule, as an ⓘ: autosaved drafts go after the admin-set number of days; saved ones stay. */
function DraftRuleHint() {
  const { t } = useTranslation();
  const days = useDraftRetentionDays();
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} data-testid="draft-rule-hint">
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{t('studioMenu.pods.draftRuleLabel')}</Typography>
      <HelpTip title={t('studioMenu.pods.draftRuleInfo', { vars: { days } })} label={t('studioMenu.pods.draftRuleLabel')} />
    </Stack>
  );
}

/**
 * Draft Pods (/host/draft-pods): pods started in Create a Pod (each with the
 * time it has left, Continue and Delete) and pods saved without publishing.
 */
export default function HostDraftPodsPage() {
  return (
    <HostPodsTabPage
      page="drafts"
      createAtEnd
      titleKey="mweb.studioOptions.draftPods"
      testId="host-draft-pods"
      before={
        <>
          <DraftRuleHint />
          <HostDraftsCard />
        </>
      }
      renderRow={(pod, actions) => <HostPodRow key={pod.id} pod={pod} {...actions} />}
    />
  );
}
