import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle, Link } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useTranslation } from '@duncit/shell';
import { CRM_CALL_PROVIDER_FIELD_KEYS, CRM_CALL_PROVIDER_LABEL_KEYS, crmProviderSetup, crmProviderTechSection, type CrmCallProvider } from '@duncit/utils';
import { CRM_CALL_SETUP, type CallSetup } from '../../api/call.gql';
import { urlConfigs } from '../../config/url-configs';

/** The Tech portal's Environment page, opened on one carrier's entry. */
export const providerConfigUrl = (provider: CrmCallProvider): string => `${urlConfigs.techUrl}/?section=${crmProviderTechSection(provider)}`;

/**
 * "<Carrier> is not set up", with what is missing and — for someone allowed
 * to change it — a Configure link straight to that carrier's section of the
 * Tech portal, where its credentials are added, updated and tested.
 * Everyone else is told to ask an administrator.
 */
export default function ProviderSetupNotice({ provider }: Readonly<{ provider: CrmCallProvider }>) {
  const { t } = useTranslation();
  const { data } = useQuery<{ crmCallSetup: CallSetup }>(CRM_CALL_SETUP, { fetchPolicy: 'cache-first' });
  const setup = data?.crmCallSetup;
  const name = t(CRM_CALL_PROVIDER_LABEL_KEYS[provider]);
  const fieldKeys = CRM_CALL_PROVIDER_FIELD_KEYS[provider];
  // A server older than carriers only answers the top-level list (Twilio's).
  const missingFields = crmProviderSetup(setup, provider)?.missing ?? setup?.missing ?? [];
  const missing = missingFields.map((field) => (fieldKeys[field] ? t(fieldKeys[field]) : field));

  return (
    <Alert severity="warning" data-testid={`${provider.toLowerCase()}-setup-notice`}>
      <AlertTitle>{t('crm.call.notConfiguredTitleProvider', { vars: { provider: name } })}</AlertTitle>
      {t('crm.call.notConfiguredBodyProvider', { vars: { provider: name } })}
      {missing.length > 0 && <div>{t('crm.call.missingFields', { vars: { fields: missing.join(', ') } })}</div>}
      <div>
        {setup?.can_configure ? (
          <Link
            href={providerConfigUrl(provider)}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontWeight: 700 }}
          >
            {t('crm.call.configureProvider', { vars: { provider: name } })}
            <OpenInNewIcon fontSize="inherit" aria-hidden />
          </Link>
        ) : (
          t('crm.call.notConfiguredAskAdminProvider', { vars: { provider: name } })
        )}
      </div>
    </Alert>
  );
}
