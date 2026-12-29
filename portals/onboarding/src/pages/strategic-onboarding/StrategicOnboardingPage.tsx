import { useCallback, useState } from 'react';
import { Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import UpdateIcon from '@mui/icons-material/Update';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { NearbyMapping, ReadinessScale, useStrategicTranslation } from '@duncit/strategic-network';
import { PageHeader } from '@duncit/ui';
import NearbyAnchorsTable from './NearbyAnchorsTable';
import NearbySettingsDrawer from './NearbySettingsDrawer';
import { isStrategicTab, STRATEGIC_TAB_TYPE } from './tabs';
import TypeTabs from './TypeTabs';

const HOME = '/strategic-onboarding';

/**
 * Onboarding › Strategic Onboarding: who Duncit already has near a partner,
 * from the CRM, onboarded partners and Google Maps only. The tab is the URL's
 * last segment and the open partner is `?anchor=`, so a CRM lead and a shared
 * link land on the same list.
 */
export default function StrategicOnboardingPage() {
  const { t } = useStrategicTranslation();
  const navigate = useNavigate();
  const { tab = 'hosts' } = useParams<{ tab: string }>();
  const [params] = useSearchParams();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const anchorId = params.get('anchor');
  const open = useCallback((id: string) => navigate({ pathname: `${HOME}/${tab}`, search: `?anchor=${encodeURIComponent(id)}` }), [navigate, tab]);

  if (!isStrategicTab(tab)) return <Navigate to={HOME} replace />;

  const type = STRATEGIC_TAB_TYPE[tab];
  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('strategic.title')}
        subtitle={t('strategic.nearby.pageSubtitle')}
        actions={
          <DuncitButton size="small" startIcon={<UpdateIcon />} onClick={() => setSettingsOpen(true)} data-testid="nearby-settings-open">
            {t('strategic.nearby.settings.title')}
          </DuncitButton>
        }
      />
      {anchorId ? (
        <NearbyMapping
          key={anchorId}
          anchorId={anchorId}
          tableId="onboarding.strategic-nearby"
          toolbar={
            <DuncitButton size="small" startIcon={<ArrowBackIcon />} onClick={() => navigate(`${HOME}/${tab}`)} data-testid="strategic-back">
              {t('strategic.back')}
            </DuncitButton>
          }
        />
      ) : (
        <>
          <ReadinessScale />
          <TypeTabs home={HOME} tab={tab}>
            <NearbyAnchorsTable key={type} type={type} onOpen={open} />
          </TypeTabs>
        </>
      )}
      {settingsOpen ? <NearbySettingsDrawer onClose={() => setSettingsOpen(false)} /> : null}
    </Stack>
  );
}
