import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { Cell } from '../../forms/FormGrid';
import { NumberField, Section, type SectionProps } from './Section';
import { FRAME_RATES } from './settings.types';

export function RecordingSection({ control }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const rates = FRAME_RATES.map((rate) => ({ value: rate, label: t('simulatorAdmin.settings.fps', { vars: { rate } }) }));
  return (
    <Section title={t('simulatorAdmin.settings.recordingTitle')}>
      <Cell>
        <RhfSelect control={control} name="recording.default_fps" hint={t('simulatorAdmin.settings.fpsAbout')} label={t('simulatorAdmin.settings.frameRate')} options={rates} />
      </Cell>
      <NumberField control={control} name="recording.raw_retention_days" bound="raw_retention_days" label={t('simulatorAdmin.settings.rawDays')} hint={t('simulatorAdmin.settings.rawDaysHint')} />
      <Cell wide>
        <RhfSwitch control={control} name="recording.mask_personal_text" label={t('simulatorAdmin.settings.maskText')} hint={t('simulatorAdmin.settings.maskTextHint')} />
      </Cell>
      <Cell wide>
        <RhfTextField
          control={control}
          name="recording.privacy_selectors"
          label={t('simulatorAdmin.settings.privacySelectors')}
          hint={t('simulatorAdmin.settings.privacySelectorsHint')}
          multiline
          minRows={2}
        />
      </Cell>
    </Section>
  );
}

export function AutomationSection({ control }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <Section title={t('simulatorAdmin.settings.automationTitle')}>
      <Cell>
        <RhfSwitch control={control} name="automation.ai_enabled" label={t('simulatorAdmin.settings.aiEnabled')} hint={t('simulatorAdmin.settings.aiEnabledHint')} />
      </Cell>
      <NumberField control={control} name="automation.max_ai_steps_per_session" hint={t('simulatorAdmin.settings.aiStepsAbout')} bound="max_ai_steps_per_session" label={t('simulatorAdmin.settings.aiSteps')} />
    </Section>
  );
}

export function PublishingSection({ control }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <Section title={t('simulatorAdmin.settings.publishingTitle')}>
      <Cell>
        <RhfSwitch control={control} name="publishing.learnings_enabled" hint={t('simulatorAdmin.settings.learningsAbout')} label={t('simulatorAdmin.settings.learnings')} />
      </Cell>
      <Cell>
        <RhfSwitch control={control} name="publishing.social_enabled" hint={t('simulatorAdmin.settings.socialAbout')} label={t('simulatorAdmin.settings.social')} />
      </Cell>
      <Cell wide>
        <RhfSwitch control={control} name="publishing.separate_approver" label={t('simulatorAdmin.settings.approver')} hint={t('simulatorAdmin.settings.approverHint')} />
      </Cell>
    </Section>
  );
}

export function VideoSection({ control }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <Section title={t('simulatorAdmin.settings.videoTitle')}>
      <Cell>
        <RhfSwitch control={control} name="video.generation_enabled" label={t('simulatorAdmin.settings.generation')} hint={t('simulatorAdmin.settings.generationHint')} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="video.brand_color" label={t('simulatorAdmin.settings.brandColor')} hint={t('simulatorAdmin.settings.brandColorHint')} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="video.intro_title" hint={t('simulatorAdmin.settings.introAbout')} label={t('simulatorAdmin.settings.introTitle')} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="video.outro_title" hint={t('simulatorAdmin.settings.outroAbout')} label={t('simulatorAdmin.settings.outroTitle')} />
      </Cell>
    </Section>
  );
}
