import type { Control } from 'react-hook-form';
import { FormControlLabel, FormHelperText, Switch } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { SocialCampaignValues } from '../social-campaign-form/social-campaign.types';

interface Props {
  control: Control<SocialCampaignValues>;
  /** Whoever is writing it may not publish alone. */
  always: boolean;
}

/** Whether a reviewer must say yes first. Somebody who may not publish alone is told so, and cannot turn it off. */
export default function ApprovalCard({ control, always }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.campaigns.social.approval.title')}>
      {always ? (
        <>
          <FormControlLabel control={<Switch checked disabled />} label={t('marketing.social.needsApproval')} />
          <FormHelperText>{t('marketing.campaigns.social.approval.always')}</FormHelperText>
        </>
      ) : (
        <RhfSwitch control={control} name="needs_approval" label={t('marketing.social.needsApproval')} hint={t('marketing.campaigns.social.approval.hint')} />
      )}
    </SectionCard>
  );
}
