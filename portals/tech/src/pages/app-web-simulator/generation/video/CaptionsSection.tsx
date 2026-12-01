import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import TranslateIcon from '@mui/icons-material/Translate';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { preciseClock } from '../../shared/format';
import { labelOf, optionsOf } from '../../shared/labels';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { LANGUAGE_KEY } from '../../studio/options';
import { TRANSLATE, type GenerationProject } from '../queries';
import { captionsOf } from './captions';

interface Props {
  project: GenerationProject;
  canTranslate: boolean;
  reload: () => Promise<void>;
}

/** The captions of the video, and the other languages they can be put in. The voice is not changed. */
export default function CaptionsSection({ project, canTranslate, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { busy, run } = useSimulatorAction('SimulatorCaptions');
  const [translate] = useMutation(TRANSLATE);
  const { cues, language } = useMemo(() => captionsOf(project.timeline_json), [project.timeline_json]);
  const others = optionsOf(LANGUAGE_KEY, t).filter((option) => option.value !== language);

  const translateTo = async (target: { value: string; label: string }) => {
    const agreed = await confirm({
      title: t('simulatorStudio.generation.translateTitle', { vars: { language: target.label } }),
      message: t('simulatorStudio.generation.translateMessage', { vars: { count: cues.length } }),
      confirmLabel: t('simulatorStudio.generation.translate', { vars: { language: target.label } }),
    });
    if (!agreed) return;
    const result = await run('translate', () => translate({ variables: { id: project.id, language: target.value } }), t('simulatorStudio.generation.translated'));
    if (result) await reload();
  };

  return (
    <SectionCard
      title={t('simulatorStudio.generation.captions')}
      subtitle={cues.length > 0 ? t('simulatorStudio.generation.captionsIn', { vars: { language: labelOf(LANGUAGE_KEY, language, t) } }) : undefined}
    >
      {cues.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('simulatorStudio.generation.noCaptions')}
        </Typography>
      ) : (
        <Stack spacing={1}>
          {canTranslate && (
            <Stack direction="row" spacing={1}>
              {others.map((option) => (
                <DuncitButton key={option.value} size="small" variant="outlined" startIcon={<TranslateIcon />} disabled={busy} onClick={() => translateTo(option)}>
                  {t('simulatorStudio.generation.translate', { vars: { language: option.label } })}
                </DuncitButton>
              ))}
            </Stack>
          )}
          <List dense aria-label={t('simulatorStudio.generation.captions')}>
            {cues.map((cue) => (
              <ListItem key={`${cue.start_ms}-${cue.text}`} disableGutters>
                <ListItemText primary={cue.text} secondary={`${preciseClock(cue.start_ms)} – ${preciseClock(cue.end_ms)}`} />
              </ListItem>
            ))}
          </List>
        </Stack>
      )}
    </SectionCard>
  );
}
