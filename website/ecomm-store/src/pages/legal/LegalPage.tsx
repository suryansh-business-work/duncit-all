import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { POLICY_LINKS } from '../../components/footer/policyLinks';
import { STORE_LEGAL_INFO, type StoreLegalInfo } from '../../graphql/legal';
import { useStoreT } from '../../i18n';
import { paths } from '../../lib/paths';
import { usePageSeo } from '../../lib/usePageSeo';
import { AuditCertificate } from './AuditCertificate';
import { DetailList } from './DetailList';
import { HelplineNote } from './HelplineNote';
import { LegalSection } from './LegalSection';
import { OfficerSection } from './OfficerSection';

function BusinessSection({ info }: Readonly<{ info: StoreLegalInfo }>) {
  const { t } = useStoreT();
  return (
    <LegalSection title={t('ecommStore.legal.businessTitle')} testId="legal-business">
      <DetailList
        empty={t('ecommStore.legal.businessMissing')}
        details={[
          { label: t('ecommStore.legal.legalName'), value: info.legal_name },
          { label: t('ecommStore.legal.entityType'), value: info.entity_type },
          { label: t('ecommStore.legal.registrationNo'), value: info.registration_no },
          { label: t('ecommStore.legal.gstin'), value: info.gstin },
          { label: t('ecommStore.legal.registeredAddress'), value: info.registered_address },
          { label: t('ecommStore.legal.businessAddress'), value: info.business_address },
          { label: t('ecommStore.legal.email'), value: info.support_email, href: `mailto:${info.support_email}` },
          { label: t('ecommStore.legal.phone'), value: info.support_phone, href: `tel:${info.support_phone}` },
        ]}
      />
    </LegalSection>
  );
}

/** /legal: who runs the pet store, who answers complaints about it, and its policies. */
export function LegalPage() {
  const { t } = useStoreT();
  const { store_name: name } = useStoreSettings();
  const { data, loading, error } = useQuery(STORE_LEGAL_INFO);
  usePageSeo(t('ecommStore.legal.title'));
  const info = data?.storeLegalInfo;
  return (
    <Stack spacing={2} sx={{ maxWidth: 820, mx: 'auto' }}>
      <Typography variant="h1">{t('ecommStore.legal.title')}</Typography>
      <Typography color="text.secondary">{t('ecommStore.legal.intro', { vars: { name } })}</Typography>
      {loading && !info ? <Loader label={t('ecommStore.common.loading')} /> : null}
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      {info ? <BusinessSection info={info} /> : null}
      {info ? <OfficerSection officer={info.officer} /> : null}
      {info ? <AuditCertificate audit={info.dark_pattern_audit} name={name} /> : null}
      <LegalSection title={t('ecommStore.legal.complainTitle')} body={t('ecommStore.legal.complainBody')} testId="legal-complain">
        <DuncitButton component={RouterLink} to={paths.grievance} variant="contained" sx={{ alignSelf: 'flex-start' }}>
          {t('ecommStore.legal.complainAction')}
        </DuncitButton>
        <HelplineNote />
      </LegalSection>
      <LegalSection title={t('ecommStore.footer.policies')} testId="legal-policies">
        <Stack component="ul" spacing={1} sx={{ m: 0, pl: 2.5 }}>
          {POLICY_LINKS.filter((policy) => policy.slug !== 'about').map((policy) => (
            <li key={policy.slug}>
              <Link component={RouterLink} to={paths.page(policy.slug)}>
                {t(policy.labelKey)}
              </Link>
            </li>
          ))}
        </Stack>
      </LegalSection>
    </Stack>
  );
}
