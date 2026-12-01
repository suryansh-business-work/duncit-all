import { useFormContext } from 'react-hook-form';
import { Box, Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../website-experience/copy/words';
import { NameFields, SitesAndPriority } from '../../website-experience/editor/steps/SharedBasics';
import type { SiteDef } from '../../website-experience/types';
import { GOALS, GOAL_LABEL, OBJECTIVES, OBJECTIVE_LABEL } from '../copy';
import type { CampaignFormValues } from './website-campaign.types';

/** What the campaign is, where it runs and what counts as a conversion. */
export default function BasicsStep({ sites }: Readonly<{ sites: readonly SiteDef[] }>) {
  const { t } = useTranslation();
  const { control } = useFormContext<CampaignFormValues>();
  return (
    <Stack spacing={2}>
      <NameFields />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <RhfSelect control={control} name="objective" label={t('marketing.websiteCampaigns.form.objective')} options={optionsOf(OBJECTIVES, OBJECTIVE_LABEL, t)} />
        <RhfSelect control={control} name="goal" label={t('marketing.websiteCampaigns.form.goal')} hint={t('marketing.websiteCampaigns.form.goalHint')} options={optionsOf(GOALS, GOAL_LABEL, t)} />
      </Box>
      <SitesAndPriority sites={sites} />
      <RhfTextField control={control} name="utm_campaign" label={t('marketing.websiteCampaigns.form.utm')} hint={t('marketing.websiteCampaigns.form.utmHint')} />
    </Stack>
  );
}
