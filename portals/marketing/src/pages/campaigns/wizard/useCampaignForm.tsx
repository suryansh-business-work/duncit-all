import { useRef, useState, type ReactNode } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { Controller, useForm, type Control, type DefaultValues, type Path, type Resolver } from 'react-hook-form';
import SaveIcon from '@mui/icons-material/Save';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { CHANNEL_PATH, type CampaignChannel } from '../channels';
import type { T } from '../labels';
import type { CampaignDevice, CampaignRow } from '../queries';
import AudienceStep from './audience/AudienceStep';
import type { AudienceValue, ReadyMade } from './audience/audience';
import type { DevicesFieldProps } from './audience/DevicesField';
import type { UnnamedFieldProps } from './audience/UnnamedField';
import { useAudienceGate } from './audience/useAudienceGate';
import type { WizardStep } from './CampaignWizard';
import DetailsStep from './DetailsStep';
import type { FieldPlaces } from './field-place';
import { nowLabel } from './launch-copy';
import ReviewStep, { type ReviewRow } from './ReviewStep';
import ScheduleFields from './ScheduleFields';
import type { DetailsValues, ScheduleValues, When } from './schema';
import { useCampaignLaunch } from './useCampaignLaunch';
import { useServerRefusal } from './useServerRefusal';

/** What every message's form holds, whatever else its channel adds. */
export interface CampaignFormValues extends DetailsValues, ScheduleValues {
  audience: AudienceValue;
}

interface Args<V extends CampaignFormValues> {
  channel: CampaignChannel;
  initialValues: V;
  resolver: Resolver<V>;
  /** The stored campaign this changes; none writes a new one. */
  campaignId?: string;
  /** Writes the campaign down, and answers it under this name. */
  save: { mutation: DocumentNode; field: string };
  /** The form as that mutation takes it, kept as a draft. */
  toInput: (values: V, id: string | undefined) => unknown;
  /** The step half a message can be kept from, and what it is then held to beside its audience and its name. */
  draft: { step: string; fields: (values: V) => readonly Path<V>[] };
  /** What the audience check asks about beside the audience. */
  asks?: (values: V) => { devices?: readonly CampaignDevice[]; templateParams?: readonly string[]; includeUnnamed?: boolean };
  /** Where the server's word on a value belongs, for what it calls otherwise than the form does and what is not on the draft's step. */
  places?: (values: V) => FieldPlaces;
}

interface ReviewOptions {
  rows: readonly ReviewRow[];
  estimates: readonly ReviewRow[];
  /** Off for what does not wait for quiet hours. */
  quiet?: boolean;
  /** The channel's own last look at it. */
  preview?: ReactNode;
}

/** The last button, as what it will do. */
const submitOf = (t: T, channel: CampaignChannel, when: When): { label: string; icon: ReactNode } =>
  ({
    NOW: { label: nowLabel(t, channel), icon: <SendIcon /> },
    LATER: { label: t('marketing.campaigns.schedule.later'), icon: <ScheduleIcon /> },
    DRAFT: { label: t('marketing.campaigns.schedule.draft'), icon: <SaveIcon /> },
  })[when];

/**
 * A message's form, apart from what it says: its audience and the check of it,
 * its name, when it goes, keeping it as a draft and sending it. The channel adds
 * its own content between the steps made here, and spreads `wizard` into the
 * frame.
 */
export function useCampaignForm<V extends CampaignFormValues>({ channel, initialValues, resolver, campaignId, save, toInput, draft, asks, places }: Readonly<Args<V>>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const savedId = useRef(campaignId);
  const [draftError, setDraftError] = useState<string | null>(null);
  const { control, trigger, getValues, setValue, setError, watch, formState } = useForm<V>({ defaultValues: initialValues as DefaultValues<V>, resolver, mode: 'onTouched' });
  const values = watch();
  const gate = useAudienceGate({ channel, audience: values.audience, campaignId, ...asks?.(values) });
  const refused = useServerRefusal<V>({ getValues, setError, contentStep: draft.step, places });
  const { launch, busy, error } = useCampaignLaunch(channel, refused);
  const submit = submitOf(t, channel, values.when);

  const saveDraft = async () => {
    const { data } = await client.mutate<Record<string, CampaignRow>>({ mutation: save.mutation, variables: { input: toInput(getValues(), savedId.current) } });
    const saved = data?.[save.field];
    if (!saved) throw new Error(t('marketing.campaigns.launch.failed'));
    savedId.current = saved.id;
    return saved;
  };
  const finish = (when: When, note?: string) => {
    const { name, at } = getValues();
    return launch({ name, reachable: gate.check?.reachable ?? 0, schedule: { when, at }, note, saveDraft });
  };

  const complete = (...fields: Path<V>[]) => trigger(fields, { shouldFocus: true });
  // Half a message can be kept, as long as it is called something and is for somebody.
  const keepDraft = async () => {
    const keepable = await complete(...(['audience', 'name', 'description'] as Path<V>[]), ...draft.fields(getValues()));
    setDraftError(keepable ? null : t('marketing.campaigns.launch.draftNeeds'));
    if (keepable) await finish('DRAFT');
  };
  const checkAudience = async () => {
    const picked = await complete('audience' as Path<V>);
    return gate.verify() && picked;
  };

  return {
    control: control as Control<V>,
    values,
    getValues,
    setValue,
    gate,
    /** Whether these fields are right; what is not is said on them. */
    complete,
    /** Asks, saves and starts. `note` is said after the question: what it costs, for a channel that costs something. */
    finish,
    audienceStep: (props: { readyMade?: readonly ReadyMade[]; devices?: DevicesFieldProps; unnamed?: UnnamedFieldProps }): WizardStep => ({
      key: 'audience',
      label: t('marketing.common.audience'),
      check: checkAudience,
      content: (
        <Controller
          control={control}
          name={'audience' as Path<V>}
          render={({ field, fieldState }) => (
            <AudienceStep {...props} channel={channel} value={field.value as AudienceValue} onChange={field.onChange} error={fieldState.error?.message} gate={gate} />
          )}
        />
      ),
    }),
    detailsStep: (): WizardStep => ({
      key: 'details',
      label: t('marketing.campaigns.step.details'),
      check: () => complete(...(['name', 'description'] as Path<V>[])),
      content: <DetailsStep control={control} />,
    }),
    reviewStep: ({ quiet, preview, ...review }: ReviewOptions): WizardStep => ({
      key: 'review',
      label: t('marketing.campaigns.step.review'),
      check: () => complete('at' as Path<V>),
      content: (
        <ReviewStep {...review} schedule={<ScheduleFields control={control} channel={channel} quiet={quiet} />}>
          {preview}
        </ReviewStep>
      ),
    }),
    /** Everything the frame needs but the steps. A channel with a note of its own gives `onSubmit` again. */
    wizard: {
      backTo: CHANNEL_PATH[channel],
      openAll: Boolean(campaignId),
      dirty: formState.isDirty,
      busy,
      errorMessage: error ?? draftError,
      submitLabel: submit.label,
      submitIcon: submit.icon,
      onSubmit: () => finish(getValues().when),
      renderSecondary: (step: string) =>
        step === draft.step && (
          <DuncitButton startIcon={<SaveIcon />} disabled={busy} onClick={keepDraft}>
            {t('marketing.campaigns.schedule.draft')}
          </DuncitButton>
        ),
    },
  };
}
