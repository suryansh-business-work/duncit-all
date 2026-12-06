import type { useTranslation } from '@duncit/shell';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';

import type { LeadTab } from '../LeadTabs';
import { LeadDetailCard } from '../LeadDetailCard';
import LeadVerificationList, { type LeadVerificationEntity } from './LeadVerificationList';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The "Verification" tab every lead detail page shows — the CRM app shows the same tab. */
export function leadVerificationTab(entity: LeadVerificationEntity, leadId: string, t: Translate): LeadTab {
  return {
    value: 'verification',
    label: t('crm.verification.tabLabel'),
    icon: <VerifiedUserIcon fontSize="small" />,
    render: () => (
      <LeadDetailCard title={t('crm.verification.tabLabel')} subtitle={t('crm.verification.subtitle')} icon={<VerifiedUserIcon color="primary" />}>
        <LeadVerificationList entity={entity} leadId={leadId} />
      </LeadDetailCard>
    ),
  };
}
