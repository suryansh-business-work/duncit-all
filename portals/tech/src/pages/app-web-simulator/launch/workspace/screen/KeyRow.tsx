import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { labelOf, type KeyMap } from '../../../shared/labels';

/** Keys a person may want to press without the picture. Tab is here because the picture never takes it. */
const KEY_NAME: KeyMap = {
  Tab: 'simulator.type.keyTab',
  Enter: 'simulator.type.keyEnter',
  Escape: 'simulator.type.keyEscape',
  Backspace: 'simulator.type.keyBackspace',
  ArrowUp: 'simulator.type.keyUp',
  ArrowDown: 'simulator.type.keyDown',
};

interface Props {
  disabled: boolean;
  onPress: (key: string) => void;
}

export default function KeyRow({ disabled, onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={0.5} useFlexGap role="group" aria-label={t('simulator.type.keys')} sx={{ flexWrap: 'wrap' }}>
      {Object.keys(KEY_NAME).map((key) => (
        <DuncitButton key={key} size="small" disabled={disabled} onClick={() => onPress(key)}>
          {labelOf(KEY_NAME, key, t)}
        </DuncitButton>
      ))}
    </Stack>
  );
}
