import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import EditorDialog from '../../EditorDialog';

const schema = z.object({ remove_idle: z.boolean(), zoom_on_actions: z.boolean(), chapters: z.boolean() });

type Values = z.infer<typeof schema>;

interface Props {
  busy: boolean;
  onRun: (values: Values) => Promise<boolean>;
  onClose: () => void;
}

/** What the automatic edit should do. It works from what was recorded, not from the picture. */
export default function AutoEditDialog({ busy, onRun, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema) as Resolver<Values>,
    defaultValues: { remove_idle: true, zoom_on_actions: true, chapters: true },
  });
  const submit = handleSubmit(async (values) => {
    if (await onRun(values)) onClose();
  });
  return (
    <EditorDialog title={t('simulatorEditor.autoEdit.title')} onClose={onClose}>
      <Stack component="form" noValidate spacing={2} onSubmit={submit}>
        <Alert severity="info">{t('simulatorEditor.autoEdit.hint')}</Alert>
        <RhfSwitch control={control} name="remove_idle" label={t('simulatorEditor.autoEdit.removeIdle')} hint={t('simulatorEditor.autoEdit.removeIdleHint')} />
        <RhfSwitch control={control} name="zoom_on_actions" label={t('simulatorEditor.autoEdit.zoom')} hint={t('simulatorEditor.autoEdit.zoomHint')} />
        <RhfSwitch control={control} name="chapters" label={t('simulatorEditor.autoEdit.chapters')} hint={t('simulatorEditor.autoEdit.chaptersHint')} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onClose} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy} data-testid="simulator-auto-edit-run">
            {t('simulatorEditor.autoEdit.run')}
          </DuncitButton>
        </Stack>
      </Stack>
    </EditorDialog>
  );
}
