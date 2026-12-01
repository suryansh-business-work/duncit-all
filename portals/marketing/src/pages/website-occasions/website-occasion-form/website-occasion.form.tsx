import { useCallback, useMemo, type ReactNode } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Box } from '@mui/material';
import type { WebsiteOccasion, WebsiteOccasionType } from '@duncit/gql-types';
import { EM_DASH } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useOpenStep } from '../../campaigns/wizard/useWizardStep';
import ComponentForm from '../../website-experience/component-form';
import ExperienceEditor from '../../website-experience/editor/ExperienceEditor';
import PagesField from '../../website-experience/editor/fields/PagesField';
import ComponentAccordions from '../../website-experience/editor/steps/ComponentAccordions';
import PlacementStep from '../../website-experience/editor/steps/PlacementStep';
import ReviewStep from '../../website-experience/editor/steps/ReviewStep';
import RulesForm from '../../website-experience/editor/steps/RulesForm';
import SummaryRows from '../../website-experience/editor/steps/SummaryRows';
import { useRecordForm } from '../../website-experience/editor/useRecordForm';
import type { StepKey } from '../../website-experience/errors';
import { chosenSites, pageOptions } from '../../website-experience/registry';
import type { Registry, SiteDef } from '../../website-experience/types';
import { RECURRENCE_LABEL } from '../copy';
import { OCCASION_PAGE_PREFIX, OCCASION_SYSTEM } from '../system';
import BasicsStep from './BasicsStep';
import ScheduleStep from './ScheduleStep';
import { occasionSchema, toOccasionInput, type OccasionFormValues } from './website-occasion.types';

interface Props {
  /** The saved occasion; null for a new one. */
  occasion: WebsiteOccasion | null;
  initial: OccasionFormValues;
  template: string | null;
  types: readonly WebsiteOccasionType[];
  registry: Registry;
  sites: readonly SiteDef[];
  canPublish: boolean;
  onReload: () => unknown;
}

/** The pages the whole occasion is kept to, above its components. */
function OccasionPages({ sites }: Readonly<{ sites: readonly SiteDef[] }>) {
  const { t } = useTranslation();
  const { control } = useFormContext<OccasionFormValues>();
  const picked = useWatch({ control, name: 'sites' });
  const options = pageOptions(chosenSites(sites, picked));
  return (
    <SectionCard title={t('marketing.websiteOccasions.form.pages')} subtitle={t('marketing.websiteOccasions.form.pagesText')}>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <PagesField name="pages" label={t('marketing.websiteExperience.pages')} hint={t('marketing.websiteExperience.pagesHint')} options={options} />
        <PagesField name="exclude_pages" label={t('marketing.websiteExperience.excludePages')} hint={t('marketing.websiteExperience.excludePagesHint')} options={options} />
      </Box>
    </SectionCard>
  );
}

/** Every window it shows in, in words. */
function useWhen() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  return ({ recurrence, starts_at, ends_at, windows }: OccasionFormValues): string => {
    const shown = recurrence === 'CUSTOM' ? windows : [{ starts_at, ends_at }];
    const words = shown.filter((one) => one.starts_at && one.ends_at).map((one) => t('marketing.websiteExperience.range', { vars: { from: formatDateTime(one.starts_at), to: formatDateTime(one.ends_at) } }));
    return words.join(', ') || EM_DASH;
  };
}

/** The occasion editor: its steps, beside the website it would show on. */
export default function WebsiteOccasionForm({ occasion, initial, template, types, registry, sites, canPublish, onReload }: Readonly<Props>) {
  const { t } = useTranslation();
  const openStep = useOpenStep();
  const when = useWhen();
  const schema = useMemo(() => occasionSchema(types), [types]);
  const recordForm = useRecordForm<OccasionFormValues>({ registry, initial, schema });
  const { getValues } = recordForm.form;
  const toInput = useCallback((values: OccasionFormValues) => toOccasionInput(values, registry), [registry]);
  const toDraft = useCallback((values: OccasionFormValues, id: string | undefined) => ({ occasion: toOccasionInput(values, registry), occasion_id: id }), [registry]);
  const values = getValues();

  const steps: Record<StepKey, ReactNode> = {
    basics: <BasicsStep types={types} sites={sites} />,
    placement: (
      <PlacementStep registry={registry} sites={sites}>
        <OccasionPages sites={sites} />
      </PlacementStep>
    ),
    content: <ComponentAccordions registry={registry}>{(index, def) => <ComponentForm index={index} def={def} folder={OCCASION_SYSTEM.folder} />}</ComponentAccordions>,
    rules: <ComponentAccordions registry={registry}>{(index, def) => <RulesForm index={index} def={def} converts={false} />}</ComponentAccordions>,
    schedule: <ScheduleStep types={types} />,
    review: (
      <ReviewStep
        system={OCCASION_SYSTEM}
        recordId={occasion?.id}
        toInput={() => toInput(getValues())}
        onFix={openStep}
        summary={
          <SummaryRows
            rows={[
              { label: t('marketing.websiteOccasions.form.type'), value: types.find(({ key }) => key === values.occasion_type)?.name ?? EM_DASH },
              { label: t('marketing.websiteOccasions.recurrence.label'), value: t(RECURRENCE_LABEL[values.recurrence]) },
              { label: t('marketing.websiteExperience.shows'), value: when(values) },
            ]}
          />
        }
      />
    ),
  };

  return (
    <ExperienceEditor<OccasionFormValues>
      system={OCCASION_SYSTEM}
      title={occasion?.name ?? t('marketing.websiteOccasions.newTitle')}
      subtitle={t('marketing.websiteOccasions.title')}
      backLabel={t('marketing.websiteOccasions.backToList')}
      record={occasion}
      template={template}
      sites={sites}
      recordForm={recordForm}
      toInput={toInput}
      toDraft={toDraft}
      pagePrefix={OCCASION_PAGE_PREFIX}
      steps={steps}
      canPublish={canPublish}
      onReload={onReload}
    />
  );
}
