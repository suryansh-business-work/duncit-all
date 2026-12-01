import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { NARRATE, type Estimate, type GenerationProject } from '../queries';

interface Props {
  project: GenerationProject;
  estimate: Estimate;
  /** The script on screen is not the saved one, and the saved one is what is spoken. */
  unsaved: boolean;
  reload: () => Promise<void>;
}

/** Speaks the saved script. It costs something, so it says what before it starts. */
export default function NarrationSection({ project, estimate, unsaved, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { busy, run } = useSimulatorAction('SimulatorNarration');
  const [narrate] = useMutation(NARRATE);
  const empty = project.script.lines.length === 0;
  const vars = { characters: estimate.speech_characters, provider: estimate.speech_provider };

  const speak = async () => {
    const agreed = await confirm({
      title: t('simulatorStudio.generation.narrateTitle'),
      message: t('simulatorStudio.generation.narrateMessage', { vars }),
      confirmLabel: t('simulatorStudio.generation.narrate'),
    });
    if (!agreed) return;
    const result = await run('narrate', () => narrate({ variables: { id: project.id } }), t('simulatorStudio.generation.narrated'));
    if (result) await reload();
  };

  return (
    <SectionCard title={t('simulatorStudio.generation.narration')} subtitle={t('simulatorStudio.generation.narrationHint', { vars })}>
      <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
        {empty && <Typography variant="body2">{t('simulatorStudio.generation.scriptFirst')}</Typography>}
        {unsaved && <Typography variant="body2">{t('simulatorStudio.generation.saveFirst')}</Typography>}
        <DuncitButton variant="contained" startIcon={<RecordVoiceOverIcon />} loading={busy} disabled={empty || unsaved} onClick={speak}>
          {t('simulatorStudio.generation.narrate')}
        </DuncitButton>
      </Stack>
    </SectionCard>
  );
}
