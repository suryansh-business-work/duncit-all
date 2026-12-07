import { OnboardingIntegrationsWorkspace, useOnboardingIntegrationsTranslation, type WorkspaceTab } from '@duncit/onboarding-integrations';

/** Event-to-channel mapping is an onboarding team setting, so it stays in the Onboarding portal. */
const DEVELOPER_TABS: readonly WorkspaceTab[] = ['api', 'integrations', 'hooks', 'health'];

/** Developers › Onboarding API: documentation, Test API, partner credentials, callback hooks and health. */
export default function OnboardingApiPage() {
  const { t } = useOnboardingIntegrationsTranslation();
  return (
    <OnboardingIntegrationsWorkspace
      tabs={DEVELOPER_TABS}
      idPrefix="developers-onboarding"
      title={t('onboardingIntegrations.developersTitle')}
      subtitle={t('onboardingIntegrations.developersSubtitle')}
    />
  );
}
