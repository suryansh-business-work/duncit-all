import { useCallback, type ReactNode } from 'react';
import { Stack } from '@mui/material';
import type { WebsiteCampaign } from '@duncit/gql-types';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useOpenStep } from '../../campaigns/wizard/useWizardStep';
import ComponentForm from '../../website-experience/component-form';
import ExperienceEditor from '../../website-experience/editor/ExperienceEditor';
import ComponentAccordions from '../../website-experience/editor/steps/ComponentAccordions';
import PlacementStep from '../../website-experience/editor/steps/PlacementStep';
import ReviewStep from '../../website-experience/editor/steps/ReviewStep';
import RulesForm from '../../website-experience/editor/steps/RulesForm';
import SummaryRows from '../../website-experience/editor/steps/SummaryRows';
import { useRecordForm } from '../../website-experience/editor/useRecordForm';
import type { StepKey } from '../../website-experience/errors';
import type { Registry, SiteDef } from '../../website-experience/types';
import { GOAL_LABEL, OBJECTIVE_LABEL } from '../copy';
import { CAMPAIGN_PAGE_PREFIX, CAMPAIGN_SYSTEM } from '../system';
import BasicsStep from './BasicsStep';
import GoalNotice from './GoalNotice';
import ScheduleStep from './ScheduleStep';
import VariantsSection from './VariantsSection';
import { campaignSchema, toCampaignInput, type CampaignFormValues } from './website-campaign.types';

interface Props {
  /** The saved campaign; null for a new one. */
  campaign: WebsiteCampaign | null;
  initial: CampaignFormValues;
  template: string | null;
  registry: Registry;
  sites: readonly SiteDef[];
  canPublish: boolean;
  onReload: () => unknown;
}

/** When it runs, in words. */
function useWhen() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  return ({ starts_at, ends_at }: Pick<CampaignFormValues, 'starts_at' | 'ends_at'>) => ({
    starts: starts_at ? formatDateTime(starts_at) : t('marketing.websiteCampaigns.form.startsOnPublish'),
    ends: ends_at ? formatDateTime(ends_at) : t('marketing.websiteCampaigns.form.runsOn'),
  });
}

/** The campaign editor: its steps, beside the website it would be on. */
export default function WebsiteCampaignForm({ campaign, initial, template, registry, sites, canPublish, onReload }: Readonly<Props>) {
  const { t } = useTranslation();
  const openStep = useOpenStep();
  const when = useWhen();
  const recordForm = useRecordForm<CampaignFormValues>({ registry, initial, schema: campaignSchema });
  const { getValues } = recordForm.form;
  const toInput = useCallback((values: CampaignFormValues) => toCampaignInput(values, registry), [registry]);
  const toDraft = useCallback((values: CampaignFormValues, id: string | undefined) => ({ campaign: toCampaignInput(values, registry), campaign_id: id }), [registry]);

  const values = getValues();
  const { starts, ends } = when(values);

  const steps: Record<StepKey, ReactNode> = {
    basics: <BasicsStep sites={sites} />,
    placement: <PlacementStep registry={registry} sites={sites} />,
    content: (
      <Stack spacing={2}>
        <GoalNotice />
        <ComponentAccordions registry={registry}>{(index, def) => <ComponentForm index={index} def={def} folder={CAMPAIGN_SYSTEM.folder} />}</ComponentAccordions>
        <VariantsSection registry={registry} />
      </Stack>
    ),
    rules: <ComponentAccordions registry={registry}>{(index, def) => <RulesForm index={index} def={def} converts />}</ComponentAccordions>,
    schedule: <ScheduleStep />,
    review: (
      <ReviewStep
        system={CAMPAIGN_SYSTEM}
        recordId={campaign?.id}
        toInput={() => toInput(getValues())}
        onFix={openStep}
        summary={
          <SummaryRows
            rows={[
              { label: t('marketing.websiteCampaigns.form.objective'), value: t(OBJECTIVE_LABEL[values.objective]) },
              { label: t('marketing.websiteCampaigns.form.goal'), value: t(GOAL_LABEL[values.goal]) },
              { label: t('marketing.websiteExperience.startsAt'), value: starts },
              { label: t('marketing.websiteExperience.endsAt'), value: ends },
            ]}
          />
        }
      />
    ),
  };

  return (
    <ExperienceEditor<CampaignFormValues>
      system={CAMPAIGN_SYSTEM}
      title={campaign?.name ?? t('marketing.websiteCampaigns.newTitle')}
      subtitle={t('marketing.websiteCampaigns.title')}
      backLabel={t('marketing.websiteCampaigns.backToList')}
      record={campaign}
      template={template}
      sites={sites}
      recordForm={recordForm}
      toInput={toInput}
      toDraft={toDraft}
      pagePrefix={CAMPAIGN_PAGE_PREFIX}
      steps={steps}
      canPublish={canPublish}
      onReload={onReload}
    />
  );
}
