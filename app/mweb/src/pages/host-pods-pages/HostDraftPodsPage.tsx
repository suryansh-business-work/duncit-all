import { Typography } from '@mui/material';
import HostDraftsCard from '../HostDraftsCard';
import HostPodRow from '../host-manage-page/HostPodRow';
import { useDraftRetentionDays } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import HostPodsTabPage from './HostPodsTabPage';

/** The draft rule: autosaved drafts go after the admin-set number of days; saved ones stay. */
function DraftRuleHint() {
  const { t } = useTranslation();
  const days = useDraftRetentionDays();
  return (
    <Typography data-testid="draft-rule-hint" sx={{ fontSize: 13, color: 'text.secondary', px: 0.5 }}>
      {t('studioMenu.pods.draftRuleInfo', { vars: { days } })}
    </Typography>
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
          <HostDraftsCard />
          <DraftRuleHint />
        </>
      }
      renderRow={(pod, actions) => <HostPodRow key={pod.id} pod={pod} {...actions} />}
    />
  );
}
