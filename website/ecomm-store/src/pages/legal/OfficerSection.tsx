import type { StoreOfficer } from '../../graphql/legal';
import { useStoreT } from '../../i18n';
import { DetailList } from './DetailList';
import { LegalSection } from './LegalSection';

/** The pet store's own Grievance Officer, not Duncit's. */
export function OfficerSection({ officer }: Readonly<{ officer: StoreOfficer }>) {
  const { t } = useStoreT();
  return (
    <LegalSection title={t('ecommStore.legal.officerTitle')} testId="legal-officer">
      <DetailList
        empty={t('ecommStore.legal.officerMissing')}
        details={[
          { label: t('ecommStore.legal.officerName'), value: officer.name },
          { label: t('ecommStore.legal.designation'), value: officer.designation },
          { label: t('ecommStore.legal.email'), value: officer.email, href: `mailto:${officer.email}` },
          { label: t('ecommStore.legal.phone'), value: officer.phone, href: `tel:${officer.phone}` },
          { label: t('ecommStore.legal.address'), value: officer.address },
        ]}
      />
    </LegalSection>
  );
}
