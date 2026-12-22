import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { SaveStatus } from './SaveStatus';
import type { SaveState } from './useSaveCase';

interface Props {
  state: SaveState;
  /** The section has edits not saved yet: Save stays off until it does. */
  dirty: boolean;
  onCancel: () => void;
}

/** The status line, Cancel and Save under a section being edited; Save submits the surrounding form. */
export function SectionActions({ state, dirty, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const saving = state === 'saving';
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
      <SaveStatus state={state} dirty={dirty} />
      <DuncitButton onClick={onCancel} disabled={saving}>
        {t('shell.common.cancel')}
      </DuncitButton>
      <DuncitButton type="submit" variant="contained" loading={saving} disabled={!dirty}>
        {t('shell.common.save')}
      </DuncitButton>
    </Stack>
  );
}
