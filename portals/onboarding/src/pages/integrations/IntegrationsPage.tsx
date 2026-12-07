import { OnboardingIntegrationsWorkspace, useOnboardingIntegrationsTranslation } from '@duncit/onboarding-integrations';

/** Onboarding › Settings › APIs & Integrations: the whole workspace, event channels included. */
export default function IntegrationsPage() {
  const { t } = useOnboardingIntegrationsTranslation();
  return <OnboardingIntegrationsWorkspace title={t('onboardingIntegrations.title')} subtitle={t('onboardingIntegrations.subtitle')} />;
}
