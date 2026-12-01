import { useCallback, useState, type ReactNode } from 'react';
import { FormProvider } from 'react-hook-form';
import { Alert, Box, Stack } from '@mui/material';
import PublishIcon from '@mui/icons-material/Publish';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import CampaignWizard from '../../campaigns/wizard/CampaignWizard';
import { useOpenStep } from '../../campaigns/wizard/useWizardStep';
import { STEP_LABEL } from '../copy/steps';
import { STEP_KEYS, type StepKey } from '../errors';
import PreviewPanel, { type DraftPart } from '../preview/PreviewPanel';
import type { PreviewPage } from '../preview/usePreviewControls';
import { chosenSites } from '../registry';
import type { ExperienceRecord, ExperienceSystem } from '../system';
import type { ComponentValues, ExperienceFormValues, SiteDef } from '../types';
import { componentNames } from './component-names';
import { useLocalDraft } from './useLocalDraft';
import type { RecordForm } from './useRecordForm';
import { useSaveRecord } from './useSaveRecord';

interface Props<V extends ExperienceFormValues> {
  system: ExperienceSystem;
  title: string;
  subtitle: string;
  backLabel: string;
  /** The saved record; null while it was never saved. */
  record: ExperienceRecord | null;
  template: string | null;
  sites: readonly SiteDef[];
  recordForm: RecordForm<V>;
  /** The record as the API takes it. */
  toInput: (values: V) => unknown;
  /** The same, as the preview asks for it. */
  toDraft: (values: V, id: string | undefined) => DraftPart;
  /** Where the record's own page is, under the website's address. */
  pagePrefix: string;
  steps: Readonly<Record<StepKey, ReactNode>>;
  canPublish: boolean;
  /** Start again from what is saved now. */
  onReload: () => unknown;
}

/** The address of the page the record makes, once it has one. */
function ownPageOf(components: readonly ComponentValues[], prefix: string, label: string): PreviewPage | null {
  const slug = components.find(({ placement, enabled }) => enabled && placement === 'PAGE')?.values.page_slug;
  return typeof slug === 'string' && slug.trim() ? { path: `${prefix}${slug.trim()}`, label } : null;
}

/** Work that an earlier visit left behind, and what can be done with it. */
function FoundDraft({ savedAt, older, onTake, onForget }: Readonly<{ savedAt: string; older: boolean; onTake: () => void; onForget: () => void }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  return (
    <Alert
      severity="info"
      data-testid="found-draft"
      action={
        <Stack direction="row" spacing={1}>
          <DuncitButton size="small" color="inherit" onClick={onTake}>
            {t('marketing.websiteExperience.autosave.restore')}
          </DuncitButton>
          <DuncitButton size="small" color="inherit" onClick={onForget}>
            {t('marketing.websiteExperience.autosave.discard')}
          </DuncitButton>
        </Stack>
      }
    >
      {t(older ? 'marketing.websiteExperience.autosave.foundOlder' : 'marketing.websiteExperience.autosave.found', { vars: { time: formatDateTime(savedAt) } })}
    </Alert>
  );
}

/** The split screen both editors stand in: the steps on the left, the real website with the unsaved work on it on the right. */
export default function ExperienceEditor<V extends ExperienceFormValues>(props: Readonly<Props<V>>) {
  const { system, title, subtitle, backLabel, record, template, sites, recordForm, toInput, toDraft, pagePrefix, steps, canPublish, onReload } = props;
  const { t } = useTranslation();
  const openStep = useOpenStep();
  const { form, checkStep, wrongInDraft, showIssues } = recordForm;
  const { getValues, reset, formState, watch } = form;
  const [saved, setSaved] = useState(record);
  const { isDirty } = formState;
  const values = watch();
  const version = saved?.version ?? 0;
  const local = useLocalDraft<V>({ id: `${system.id}.${record?.id ?? 'new'}`, version, values, dirty: isDirty });
  const { found, take, forget } = local;

  const onSaved = useCallback(
    (now: ExperienceRecord) => {
      setSaved(now);
      reset(getValues());
      forget();
    },
    [forget, getValues, reset],
  );
  const currentInput = useCallback(() => toInput(getValues()), [getValues, toInput]);
  const { busy, error, saveDraft, publish } = useSaveRecord({ system, record: saved, template, toInput: currentInput, showIssues, openStep, onSaved, onReload });

  const keep = async () => {
    const wrong = wrongInDraft();
    if (wrong) openStep(wrong);
    else await saveDraft();
  };
  const wizardSteps = STEP_KEYS.map((key) => ({ key, label: t(STEP_LABEL[key]), content: steps[key], check: () => key === 'review' || checkStep(key) }));
  const restore = () => {
    if (found) reset(found.values, { keepDefaultValues: true });
    take();
  };
  const onSites = chosenSites(sites, values.sites);

  return (
    <FormProvider {...form}>
      <Stack spacing={2} sx={{ p: 2 }} data-testid={`${system.id}-editor`}>
        {found && <FoundDraft savedAt={found.saved_at} older={found.version !== version} onTake={restore} onForget={forget} />}
        <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
          <CampaignWizard
            title={title}
            subtitle={subtitle}
            backTo={system.path}
            backLabel={backLabel}
            steps={wizardSteps}
            openAll
            dirty={isDirty}
            busy={busy}
            errorMessage={error}
            submitLabel={t(canPublish ? 'marketing.websiteExperience.saveAndPublish' : 'marketing.websiteExperience.saveDraft')}
            submitIcon={canPublish ? <PublishIcon /> : <SaveIcon />}
            onSubmit={canPublish ? publish : keep}
            renderSecondary={(step) =>
              (canPublish || step !== 'review') && (
                <DuncitButton startIcon={<SaveIcon />} disabled={busy} onClick={keep}>
                  {t('marketing.websiteExperience.saveDraft')}
                </DuncitButton>
              )
            }
          />
          <Box sx={{ position: { lg: 'sticky' }, top: (th) => th.spacing(2), minWidth: 0 }}>
            <PreviewPanel
              kind={system.kind}
              sites={onSites.length > 0 ? onSites : sites}
              recordId={saved?.id}
              draft={toDraft(values, saved?.id)}
              ownPage={ownPageOf(values.components, pagePrefix, t('marketing.websiteExperience.ownPage'))}
              names={componentNames(values.components, t)}
            />
          </Box>
        </Box>
      </Stack>
    </FormProvider>
  );
}
