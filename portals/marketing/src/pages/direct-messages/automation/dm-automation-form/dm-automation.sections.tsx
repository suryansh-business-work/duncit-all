import { useWatch } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import TimeOfDayField from '../../../../forms/TimeOfDayField';
import { ReplyOptionFields } from '../../reply-options-form';
import { NUMBER_COPY, SCHEDULE_LABEL, SWITCH_COPY, TONE_LABEL } from './dm-automation.copy';
import { AUTOMATION_LIMITS, type AutomationNumber, type AutomationSwitch, type SectionProps } from './dm-automation.types';

const HALF = { xs: 12, md: 6 } as const;

function SwitchField({ control, disabled, name }: Readonly<SectionProps & { name: AutomationSwitch }>) {
  const { t } = useTranslation();
  return <RhfSwitch control={control} name={name} label={t(SWITCH_COPY[name].label)} hint={t(SWITCH_COPY[name].hint)} disabled={disabled} />;
}

function NumberField({ control, disabled, name }: Readonly<SectionProps & { name: AutomationNumber }>) {
  const { t } = useTranslation();
  const { min, max } = AUTOMATION_LIMITS[name];
  return (
    <Grid size={HALF}>
      <RhfTextField
        control={control}
        name={name}
        type="number"
        required
        disabled={disabled}
        label={t(NUMBER_COPY[name].label)}
        hint={t(NUMBER_COPY[name].hint)}
        slotProps={{ htmlInput: { min, max, step: 1 } }}
      />
    </Grid>
  );
}

function TimeField(props: Readonly<SectionProps & { name: 'ai_reply_from' | 'ai_reply_to'; label: string }>) {
  return (
    <Grid size={HALF}>
      <TimeOfDayField {...props} />
    </Grid>
  );
}

/** Whether the AI answers, which chats, how soon and how often. */
export function ReplySection(props: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.dmAutomation.replySection')} subtitle={t('marketing.dmAutomation.replySectionBody')}>
      <Stack spacing={2}>
        <SwitchField {...props} name="ai_reply_enabled" />
        <SwitchField {...props} name="ai_reply_all_chats" />
        <SwitchField {...props} name="ai_reply_new_chats" />
        <SwitchField {...props} name="ai_reply_approval" />
        <Grid container spacing={2}>
          <NumberField {...props} name="ai_reply_delay_seconds" />
          <NumberField {...props} name="ai_reply_chat_cap" />
          <NumberField {...props} name="ai_reply_account_cap" />
        </Grid>
      </Stack>
    </SectionCard>
  );
}

/** At which hours the AI answers; a chat that waits outside them is answered when they open. */
export function ScheduleSection(props: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const schedule = useWatch({ control: props.control, name: 'ai_reply_schedule' });
  const options = (['ALWAYS', 'BETWEEN', 'OUTSIDE'] as const).map((value) => ({ value, label: t(SCHEDULE_LABEL[value]) }));
  return (
    <SectionCard title={t('marketing.dmAutomation.scheduleSection')} subtitle={t('marketing.dmAutomation.scheduleSectionBody')}>
      <Grid container spacing={2}>
        <Grid size={12}>
          <RhfSelect control={props.control} name="ai_reply_schedule" label={t('marketing.dmAutomation.schedule')} hint={t('marketing.dmAutomation.scheduleHint')} options={options} disabled={props.disabled} />
        </Grid>
        {schedule !== 'ALWAYS' && (
          <>
            <TimeField {...props} name="ai_reply_from" label={t('marketing.dmAutomation.from')} />
            <TimeField {...props} name="ai_reply_to" label={t('marketing.dmAutomation.to')} />
          </>
        )}
      </Grid>
    </SectionCard>
  );
}

/** How the AI sounds, what it goes by, and the facts the team lets it tell anyone. */
export function VoiceSection({ control, disabled }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const tones = (['FRIENDLY', 'PROFESSIONAL', 'PLAYFUL', 'CONCISE'] as const).map((value) => ({ value, label: t(TONE_LABEL[value]) }));
  return (
    <SectionCard title={t('marketing.dmAutomation.voiceSection')} subtitle={t('marketing.dmAutomation.voiceSectionBody')}>
      <Stack spacing={2}>
        <RhfSelect control={control} name="ai_reply_tone" label={t('marketing.dmAutomation.tone')} hint={t('marketing.dmAutomation.toneHint')} options={tones} disabled={disabled} />
        <ReplyOptionFields
          control={control}
          names={{ basis: 'ai_reply_basis', prompt: 'ai_reply_prompt', language: 'ai_reply_language' }}
          promptHint="marketing.replyOptions.autoPromptHint"
          detected={null}
          disabled={disabled}
        />
        <RhfTextField
          control={control}
          name="ai_reply_knowledge"
          label={t('marketing.dmAutomation.knowledge')}
          hint={t('marketing.dmAutomation.knowledgeHint', { vars: { max: AUTOMATION_LIMITS.knowledge } })}
          multiline
          minRows={4}
          disabled={disabled}
        />
        <RhfTextField control={control} name="ai_reply_disclosure" label={t('marketing.dmAutomation.disclosure')} hint={t('marketing.dmAutomation.disclosureHint')} disabled={disabled} />
      </Stack>
    </SectionCard>
  );
}

/** When a chat goes to a person, and what the one who wrote is told then. */
export function HandoffSection({ control, disabled }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.dmAutomation.handoffSection')} subtitle={t('marketing.dmAutomation.handoffSectionBody')}>
      <Stack spacing={2}>
        <RhfTextField control={control} name="ai_reply_handoff_keywords" label={t('marketing.dmAutomation.handoffKeywords')} hint={t('marketing.dmAutomation.handoffKeywordsHint')} disabled={disabled} />
        <RhfTextField
          control={control}
          name="ai_reply_handoff_message"
          label={t('marketing.dmAutomation.handoffMessage')}
          hint={t('marketing.dmAutomation.handoffMessageHint')}
          multiline
          minRows={2}
          disabled={disabled}
        />
      </Stack>
    </SectionCard>
  );
}

/** One follow-up to somebody who went quiet, inside Meta's window. */
export function FollowUpSection(props: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.dmAutomation.followUpSection')} subtitle={t('marketing.dmAutomation.followUpSectionBody')}>
      <Stack spacing={2}>
        <SwitchField {...props} name="follow_up_enabled" />
        <Grid container spacing={2}>
          <NumberField {...props} name="follow_up_hours" />
        </Grid>
      </Stack>
    </SectionCard>
  );
}

/** What is done to chats without anyone pressing a button. */
export function CareSection(props: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.dmAutomation.careSection')} subtitle={t('marketing.dmAutomation.careSectionBody')}>
      <Stack spacing={2}>
        <SwitchField {...props} name="auto_sentiment" />
        <SwitchField {...props} name="auto_map_leads" />
        <SwitchField {...props} name="auto_lead_from_hot" />
        <Grid container spacing={2}>
          <NumberField {...props} name="auto_close_days" />
        </Grid>
      </Stack>
    </SectionCard>
  );
}
